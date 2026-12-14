import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("orçamento da Equipe IA no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let orcamento: typeof import("../orcamento");
  let precos: typeof import("@/modules/ia/precos");
  const sufixo = Date.now();
  const contaId = `teste-orcamento-${sufixo}`;
  const ciclo = { chave: `teste:${sufixo}`, inicio: new Date("2026-12-01T03:00:00.000Z"), fim: new Date("2027-01-01T03:00:00.000Z") };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.EQUIPE_IA_TETO_DIARIO_CENTAVOS = "100000000";
    process.env.EQUIPE_IA_TETO_MENSAL_CENTAVOS = "100000000";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    orcamento = await import("../orcamento");
    precos = await import("@/modules/ia/precos");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
  });

  afterAll(async () => {
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("mil chamadas de 0,4 centavo somam R$ 4,00 e registro antigo sem micro conta pelo centavo inteiro", async () => {
    await prisma.usoIa.createMany({
      data: Array.from({ length: 1000 }, () => ({
        userId: contaId,
        recurso: "CHAT" as const,
        modelo: "claude-haiku-5-5",
        duracaoMs: 1,
        sucesso: true,
        custoCentavos: 0,
        custoMicroCentavos: BigInt(400_000),
        agente: "nina",
      })),
    });
    expect(await precos.somarCustoMicroCentavos({ userId: contaId })).toBe(400 * precos.MICRO_POR_CENTAVO);
    await prisma.usoIa.create({
      data: { userId: contaId, recurso: "CHAT", modelo: "x", duracaoMs: 1, sucesso: true, custoCentavos: 3, custoMicroCentavos: null },
    });
    expect(precos.microParaCentavos(await precos.somarCustoMicroCentavos({ userId: contaId }))).toBe(403);
  });

  it("duas reservas ao mesmo tempo não passam juntas do teto", async () => {
    const base = { contaId, ciclo, tetoMicro: 1_000, nivel: "RAPIDO" as const, maxMicro: 600, temCreditoPago: false };
    const [a, b] = await Promise.all([
      orcamento.reservarOrcamento({ ...base, chave: `r-a-${sufixo}` }),
      orcamento.reservarOrcamento({ ...base, chave: `r-b-${sufixo}` }),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    const linha = await prisma.orcamentoIaConta.findUniqueOrThrow({ where: { contaId_ciclo: { contaId, ciclo: ciclo.chave } } });
    expect(Number(linha.reservadoMicroCentavos)).toBe(600);
  });

  it("o acerto troca a reserva pelo custo real, uma vez só", async () => {
    const chave = [`r-a-${sufixo}`, `r-b-${sufixo}`];
    const reserva = await prisma.reservaOrcamentoIa.findFirstOrThrow({ where: { chave: { in: chave } } });
    expect(await orcamento.acertarOrcamento(reserva.chave, 250)).toBe(true);
    expect(await orcamento.acertarOrcamento(reserva.chave, 250)).toBe(false);
    const linha = await prisma.orcamentoIaConta.findUniqueOrThrow({ where: { contaId_ciclo: { contaId, ciclo: ciclo.chave } } });
    expect(Number(linha.reservadoMicroCentavos)).toBe(0);
    expect(Number(linha.gastoMicroCentavos)).toBe(250);
  });

  it("modelo principal só até 80%; depois, o rápido; no teto, nada", async () => {
    const base = { contaId, ciclo, tetoMicro: 1_000, temCreditoPago: false };
    const principal = await orcamento.reservarOrcamento({ ...base, chave: `p-${sufixo}`, nivel: "PRINCIPAL", maxMicro: 600 });
    expect(principal).toMatchObject({ ok: false, motivo: "TETO" });
    const rapido = await orcamento.reservarOrcamento({ ...base, chave: `q-${sufixo}`, nivel: "RAPIDO", maxMicro: 700 });
    expect(rapido.ok).toBe(true);
    await orcamento.acertarOrcamento(`q-${sufixo}`, 750);
    const cheio = await orcamento.reservarOrcamento({ ...base, chave: `z-${sufixo}`, nivel: "RAPIDO", maxMicro: 1 });
    expect(cheio).toMatchObject({ ok: false, degrau: "SO_CODIGO" });
  });

  it("reserva esquecida é liberada pelo valor máximo, do lado seguro", async () => {
    const outroCiclo = { ...ciclo, chave: `${ciclo.chave}:2` };
    await orcamento.reservarOrcamento({ contaId, ciclo: outroCiclo, tetoMicro: 10_000, nivel: "RAPIDO", maxMicro: 900, temCreditoPago: false, chave: `v-${sufixo}` });
    await prisma.reservaOrcamentoIa.update({ where: { chave: `v-${sufixo}` }, data: { createdAt: new Date(Date.now() - 60 * 60_000) } });
    expect(await orcamento.liberarReservasVencidas(new Date(), 15)).toBeGreaterThanOrEqual(1);
    const linha = await prisma.orcamentoIaConta.findUniqueOrThrow({ where: { contaId_ciclo: { contaId, ciclo: outroCiclo.chave } } });
    expect(Number(linha.reservadoMicroCentavos)).toBe(0);
    expect(Number(linha.gastoMicroCentavos)).toBe(900);
  });
});
