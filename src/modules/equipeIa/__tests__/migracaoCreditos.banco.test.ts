import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("perguntas viram créditos no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let migracao: typeof import("../migracaoCreditos");
  let creditos: typeof import("@/modules/ia/creditos");
  const contaId = `teste-migracao-${Date.now()}`;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    migracao = await import("../migracaoCreditos");
    creditos = await import("@/modules/ia/creditos");
    const agora = Date.now();
    await prisma.loteCreditoIa.createMany({
      data: [
        { contaId, origem: "COMPRA", quantidadeInicial: 25, quantidadeRestante: 7, validoAte: new Date(agora + 86_400_000), chaveIdempotencia: `${contaId}:a` },
        { contaId, origem: "TESTE", quantidadeInicial: 5, quantidadeRestante: 2, validoAte: new Date(agora + 86_400_000), chaveIdempotencia: `${contaId}:b` },
        { contaId, origem: "TESTE", quantidadeInicial: 5, quantidadeRestante: 5, validoAte: new Date(agora - 86_400_000), chaveIdempotencia: `${contaId}:vencido` },
      ],
    });
  });

  afterAll(async () => {
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.$disconnect();
  });

  it("multiplica por 5 o saldo dos lotes válidos uma vez só, mesmo rodando duas vezes", async () => {
    expect(await creditos.saldoCreditos(contaId)).toBe(9);
    const corte = new Date();
    const primeira = await migracao.migrarPerguntasParaCreditos(corte, new Date(), { contas: [contaId] });
    expect(primeira.lotes).toBeGreaterThanOrEqual(2);
    expect(await creditos.saldoCreditos(contaId)).toBe(45);
    await migracao.migrarPerguntasParaCreditos(corte, new Date(), { contas: [contaId] });
    expect(await creditos.saldoCreditos(contaId)).toBe(45);
    await new Promise((resolver) => setTimeout(resolver, 5));
    await creditos.concederLote({ contaId, origem: "COMPRA", quantidade: 250, validoAte: new Date(Date.now() + 86_400_000), chaveIdempotencia: `${contaId}:novo`, descricao: "novo" });
    await migracao.migrarPerguntasParaCreditos(corte, new Date(), { contas: [contaId] });
    expect(await creditos.saldoCreditos(contaId)).toBe(295);
    const ajustes = await prisma.movimentoCreditoIa.findMany({ where: { contaId, tipo: "AJUSTE" } });
    expect(ajustes).toHaveLength(2);
    expect(ajustes.reduce((t, m) => t + m.quantidade, 0)).toBe(36);
    const vencido = await prisma.loteCreditoIa.findUniqueOrThrow({ where: { chaveIdempotencia: `${contaId}:vencido` } });
    expect(vencido.quantidadeInicial).toBe(5);
    expect(await prisma.movimentoCreditoIa.count({ where: { loteId: vencido.id, tipo: "AJUSTE" } })).toBe(0);
  });
});
