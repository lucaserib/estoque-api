import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("admin, receita por linha", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let receita: typeof import("../receita");
  const sufixo = Date.now();
  const competencia = "2031-03";

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, PLATFORM_ADMIN_EMAILS: "" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    receita = await import("../receita");
    const l = (origem: string, linha: string, tipo: string, valorCentavos: number) => ({ origem: `${origem}-${sufixo}`, linha, tipo, valorCentavos, competencia, contaId: null });
    await prisma.lancamentoPlataforma.createMany({
      data: [
        l("a", "equipe", "RECEITA", 12900),
        l("b", "equipe", "TAXA_MP", -644),
        l("c", "equipe", "IMPOSTO", -774),
        l("d", "equipe", "CUSTO_IA", -3000),
        l("e", "skubo", "RECEITA", 3790),
        l("f", "skubo", "DESCONTO_INDICACAO", -884),
        l("g", "skubo", "ESTORNO", -3790),
      ],
    });
    await prisma.divergenciaPagamento.create({ data: { chave: `VALOR_DIFERENTE:div-${sufixo}`, tipo: "VALOR_DIFERENTE", mpPaymentId: `div-${sufixo}`, noMp: { status: "approved", valorCentavos: 9000 }, noSkubo: { status: "approved", valorCentavos: 10000 } } });
  });

  afterAll(async () => {
    await prisma.lancamentoPlataforma.deleteMany({ where: { origem: { endsWith: `-${sufixo}` } } });
    await prisma.divergenciaPagamento.deleteMany({ where: { mpPaymentId: `div-${sufixo}` } });
    await prisma.$disconnect();
  });

  it("soma por linha e a margem não desconta a indicação de novo", async () => {
    const linhas = await receita.receitaPorLinha(competencia);
    expect(linhas.find((l) => l.linha === "equipe")).toMatchObject({ receitaCentavos: 12900, taxaCentavos: -644, impostoCentavos: -774, custoIaCentavos: -3000, margemCentavos: 8482 });
    expect(linhas.find((l) => l.linha === "skubo")).toMatchObject({ receitaCentavos: 3790, estornoCentavos: -3790, descontoIndicacaoCentavos: -884, margemCentavos: 0 });
  });

  it("marcar conferida devolve o registro de auditoria e tira da lista aberta", async () => {
    const [aberta] = (await receita.listarDivergencias("ABERTA")).filter((d) => d.mpPaymentId === `div-${sufixo}`);
    const { resultado, auditoria } = await receita.marcarDivergenciaConferida(aberta.id, "admin@skubo.test");
    expect(resultado.situacao).toBe("CONFERIDA");
    expect(auditoria).toMatchObject({ acao: "DIVERGENCIA_CONFERIDA", alvoTipo: "DIVERGENCIA_PAGAMENTO", alvoId: aberta.id });
    expect((await receita.listarDivergencias("ABERTA")).some((d) => d.mpPaymentId === `div-${sufixo}`)).toBe(false);
  });
});
