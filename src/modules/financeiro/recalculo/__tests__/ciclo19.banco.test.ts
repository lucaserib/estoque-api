import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("recálculo do Ciclo 19 no Postgres", () => {
  let recalculo: typeof import("../ciclo19");
  let prisma: typeof import("@/lib/prisma").prisma;
  const userId = `teste-recalculo-${Date.now()}`;
  const AGORA = new Date("2026-11-20T15:00:00.000Z");

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    recalculo = await import("../ciclo19");
    prisma = (await import("@/lib/prisma")).prisma;
    await prisma.user.create({ data: { id: userId, email: `${userId}@teste.local` } });
    await prisma.configuracaoGeral.create({ data: { userId, aliquotaImposto: 0.06, notaIncluiFrete: true, modoFaturamento: "PRODUTOS" } });
    await prisma.vendaCanal.create({
      data: {
        userId,
        canal: "MERCADO_LIVRE",
        contaCanalId: "conta-teste",
        pedidoExternoId: `${userId}-1`,
        dataVenda: new Date("2026-10-15T15:00:00.000Z"),
        status: "PAGA",
        faturamentoBruto: 4990,
        descontoVendedor: 0,
        tarifaVenda: 600,
        freteVendedor: 1995,
        freteComprador: 1995,
        impostoEstimado: 0,
        adsAtribuido: 0,
        cmv: 2000,
        enriquecidoEm: new Date("2026-10-15T15:00:00.000Z"),
        atualizadoNoCanalEm: new Date("2026-10-15T15:00:00.000Z"),
      },
    });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.retratoFinanceiroMensal.deleteMany({ where: { userId } });
    await prisma.vendaCanal.deleteMany({ where: { userId } });
    await prisma.configuracaoGeral.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("o retrato de antes usa as regras antigas: imposto só no produto e o frete do vendedor no faturamento com frete", async () => {
    expect(await recalculo.gravarRetrato(userId, 11, "ANTES", AGORA)).toBe(true);
    expect(await recalculo.gravarRetrato(userId, 11, "ANTES", AGORA)).toBe(false);
    const [outubro] = (await recalculo.compararRetratos(userId, 11)).filter((m) => m.competencia === "2026-10");
    expect(outubro.antes).toMatchObject({ faturamento: 4990, imposto: 299, faturamentoComFrete: 4990 + 1995 + 1995, frete: 1995 });
    expect(outubro.antes.margem).toBe(4990 - 299 - 600 - 1995 - 2000);
  });

  it("enquanto houver tarefa ou venda aguardando detalhes, não fecha", async () => {
    expect(await recalculo.concluirRecalculoSeTerminou(userId, { tarefas: 1, aguardandoDetalhes: 0 }, AGORA)).toBe(false);
    expect(await recalculo.concluirRecalculoSeTerminou(userId, { tarefas: 0, aguardandoDetalhes: 2 }, AGORA)).toBe(false);
  });

  it("depois do reprocesso grava o retrato novo e avisa o dono com o mês que mudou", async () => {
    await prisma.vendaCanal.updateMany({ where: { userId }, data: { freteVendedor: 0, freteOrigemComprador: "CUSTOS_ENVIO" } });
    expect(await recalculo.concluirRecalculoSeTerminou(userId, { tarefas: 0, aguardandoDetalhes: 0 }, AGORA)).toBe(true);
    const [outubro] = (await recalculo.compararRetratos(userId, 11)).filter((m) => m.competencia === "2026-10");
    expect(outubro.depois).toMatchObject({ imposto: Math.round(6985 * 0.06), faturamentoComFrete: 6985, frete: 0 });
    const avisos = await prisma.notification.findMany({ where: { userId, type: "RECALCULO_FINANCEIRO" } });
    expect(avisos).toHaveLength(1);
    expect(avisos[0].body).toContain("outubro de 2026");
    expect(avisos[0].link).toBe("/financeiro/o-que-mudou");
    expect(avisos[0].body).not.toMatch(/[—–]/);
    expect(await recalculo.concluirRecalculoSeTerminou(userId, { tarefas: 0, aguardandoDetalhes: 0 }, AGORA)).toBe(false);
  });
});
