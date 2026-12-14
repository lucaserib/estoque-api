import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("disjuntor da plataforma no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let orcamento: typeof import("../orcamento");
  const sufixo = Date.now();
  const contaId = `teste-disjuntor-${sufixo}`;
  const admin = `admin-disjuntor-${sufixo}@teste.local`;
  const ciclo = { chave: `disjuntor:${sufixo}`, inicio: new Date(Date.now() - 86_400_000), fim: new Date(Date.now() + 86_400_000) };
  const pedido = (chave: string, extra: Record<string, unknown> = {}) => ({
    contaId,
    chave: `${chave}-${sufixo}`,
    ciclo,
    tetoMicro: 1_000_000_000,
    nivel: "RAPIDO" as const,
    maxMicro: 100,
    temCreditoPago: false,
    ...extra,
  });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA_TETO_DIARIO_CENTAVOS: "10000000",
      EQUIPE_IA_TETO_MENSAL_CENTAVOS: "10000000",
      PLATFORM_ADMIN_EMAILS: admin,
      EMAIL_PROVEDOR: "console",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    orcamento = await import("../orcamento");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
  });

  afterAll(async () => {
    await prisma.emailEnviado.deleteMany({ where: { para: admin } });
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("abaixo do teto da plataforma a loja reserva normalmente", async () => {
    orcamento.invalidarDisjuntor();
    expect((await orcamento.reservarOrcamento(pedido("abaixo"))).ok).toBe(true);
  });

  it("no teto diário da plataforma toda loja cai para só código, avisa o admin uma vez e a chave própria segue", async () => {
    const usadoHoje = await (await import("@/modules/ia/precos")).somarCustoMicroCentavos({
      agente: { not: null },
      origemChave: "PLATAFORMA",
      createdAt: { gte: orcamento.inicioDoDiaSp(new Date()) },
    });
    process.env.EQUIPE_IA_TETO_DIARIO_CENTAVOS = String(Math.ceil(usadoHoje / 1_000_000) + 1);
    await prisma.usoIa.create({
      data: { userId: contaId, recurso: "EQUIPE_RESPOSTA", modelo: "claude-haiku-5-5", duracaoMs: 10, sucesso: true, agente: "nina", custoMicroCentavos: BigInt(2_000_000) },
    });
    orcamento.invalidarDisjuntor();
    const estado = await orcamento.estadoDoDisjuntor(new Date(), false);
    expect(estado.desligado).toBe(true);
    expect(estado.dia.nivel).toBe(100);
    const recusada = await orcamento.reservarOrcamento(pedido("acima"));
    expect(recusada).toMatchObject({ ok: false, motivo: "DISJUNTOR", degrau: "SO_CODIGO" });
    await orcamento.estadoDoDisjuntor(new Date(), false);
    const avisos = await prisma.emailEnviado.findMany({ where: { para: admin, chaveIdempotencia: { contains: ":dia:" } } });
    expect(avisos.filter((a) => a.chaveIdempotencia.includes(":100:"))).toHaveLength(1);
    expect((await orcamento.reservarOrcamento(pedido("chave-propria", { origemChave: "CLIENTE" }))).ok).toBe(true);
  });
});
