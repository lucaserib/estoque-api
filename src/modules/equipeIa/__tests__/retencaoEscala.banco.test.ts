import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("retenção dos dados de volume no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let retencao: typeof import("../retencao");
  const contaId = `teste-retencao-escala-${Date.now()}`;
  const agora = new Date();
  const diasAtras = (d: number) => new Date(agora.getTime() - d * 86_400_000);

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    retencao = await import("../retencao");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    const passo = { trabalhoId: "t", contaId, tipo: "CHAMADA" as const, duracaoMs: 1, ok: true, resumo: "x" };
    await prisma.passoRastro.createMany({ data: [{ ...passo, inicio: diasAtras(31), createdAt: diasAtras(31) }, { ...passo, inicio: diasAtras(29), createdAt: diasAtras(29) }] });
    const uso = { userId: contaId, recurso: "EQUIPE_RESPOSTA" as const, modelo: "m", duracaoMs: 1, sucesso: true };
    await prisma.usoIa.createMany({ data: [{ ...uso, createdAt: diasAtras(401) }, { ...uso, createdAt: diasAtras(399) }] });
    await prisma.resumoDiarioEquipe.create({ data: { contaId, dia: "2024-01-01", agente: "nina", perguntasRespondidas: 1 } });
  });

  afterAll(async () => {
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("apaga rastro com mais de 30 dias e uso com mais de 400, em lotes, e guarda o resumo diário", async () => {
    const resultado = await retencao.apagarDadosDeVolume(agora, 1);
    expect(resultado.passos).toBeGreaterThanOrEqual(1);
    expect(await prisma.passoRastro.count({ where: { contaId } })).toBe(1);
    expect(await prisma.usoIa.count({ where: { userId: contaId } })).toBe(1);
    expect(await prisma.resumoDiarioEquipe.count({ where: { contaId } })).toBe(1);
  });
});
