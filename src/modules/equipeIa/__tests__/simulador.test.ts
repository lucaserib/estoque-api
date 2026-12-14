import { describe, expect, it } from "vitest";
import { OFERTA_PADRAO, ofertaEquipeIaSchema, type OfertaEquipeIa } from "../oferta";
import { simularPacote, simularPlano } from "../simulador";

const oferta: Pick<OfertaEquipeIa, "fatorTetoCentavosPorCredito" | "custos"> = {
  fatorTetoCentavosPorCredito: 4.5,
  custos: { taxaPagamentoPercentual: 5, impostoPercentual: 6, infraCentavosPorLoja: 200, usoTipicoPercentual: 40, custoTipicoPorCreditoCentavos: 1 },
};

describe("simulador de margem dos planos", () => {
  it("Essencial: taxa, imposto, infraestrutura e IA saem do preço em três cenários", () => {
    const sim = simularPlano({ precoCentavos: 5900, creditosMes: 500 }, oferta);
    expect(sim.taxaCentavos).toBe(295);
    expect(sim.impostoCentavos).toBe(354);
    expect(sim.tetoIaCentavos).toBe(2250);
    expect(sim.tipico.custoIaCentavos).toBe(200);
    expect(sim.tipico.sobraCentavos).toBe(5900 - 295 - 354 - 200 - 200);
    expect(sim.usoTotal.custoIaCentavos).toBe(500);
    expect(sim.piorCaso.custoIaCentavos).toBe(2250);
    expect(sim.piorCaso.sobraCentavos).toBe(5900 - 295 - 354 - 200 - 2250);
    expect(sim.piorCaso.sobraPercentual).toBeCloseTo((2801 / 5900) * 100, 5);
  });

  it("o custo com 100% de uso nunca passa do teto", () => {
    const caro = { ...oferta, custos: { ...oferta.custos, custoTipicoPorCreditoCentavos: 9 } };
    const sim = simularPlano({ precoCentavos: 5900, creditosMes: 500 }, caro);
    expect(sim.usoTotal.custoIaCentavos).toBe(2250);
  });

  it("plano de preço zero não tem percentual", () => {
    expect(simularPlano({ precoCentavos: 0, creditosMes: 30 }, oferta).piorCaso.sobraPercentual).toBeNull();
  });

  it("pacote avulso não paga infraestrutura por loja", () => {
    const sim = simularPacote({ precoCentavos: 2970, creditos: 250 }, oferta);
    expect(sim.infraCentavos).toBe(0);
    expect(sim.piorCaso.custoIaCentavos).toBe(1125);
  });
});

describe("a oferta recusa plano no prejuízo", () => {
  const comPrecoBaixo = (aceita: boolean, motivo: string | null) => ({
    ...OFERTA_PADRAO,
    planos: OFERTA_PADRAO.planos.map((p) => (p.id === "essencial" ? { ...p, precoCentavos: 1500, aceitaPrejuizo: aceita, motivoPrejuizo: motivo } : p)),
  });

  it("a oferta padrão passa", () => {
    expect(ofertaEquipeIaSchema.safeParse(OFERTA_PADRAO).success).toBe(true);
  });

  it("pior caso negativo sem aceitar prejuízo é recusado", () => {
    const lido = ofertaEquipeIaSchema.safeParse(comPrecoBaixo(false, null));
    expect(lido.success).toBe(false);
    expect(lido.error?.issues[0]?.message).toMatch(/Essencial.*prejuízo/);
  });

  it("aceitar prejuízo exige motivo", () => {
    expect(ofertaEquipeIaSchema.safeParse(comPrecoBaixo(true, null)).success).toBe(false);
    expect(ofertaEquipeIaSchema.safeParse(comPrecoBaixo(true, "Promoção de lançamento para 10 lojas")).success).toBe(true);
  });

  it("o plano incluído no Skubo não passa pela regra, porque o custo sai da mensalidade", () => {
    expect(OFERTA_PADRAO.planos.find((p) => p.incluido)?.precoCentavos).toBe(0);
    expect(ofertaEquipeIaSchema.safeParse(OFERTA_PADRAO).success).toBe(true);
  });

  it("oferta gravada antes dos custos ganha os custos padrão ao ser lida", () => {
    const { custos: _custos, ...semCustos } = OFERTA_PADRAO;
    void _custos;
    const lido = ofertaEquipeIaSchema.safeParse(semCustos);
    expect(lido.success).toBe(true);
    expect(lido.data?.custos).toEqual(OFERTA_PADRAO.custos);
  });
});

describe("o pior caso usa os agentes do plano e o custo de cada tipo de trabalho", () => {
  const caroNoDossie = {
    ...OFERTA_PADRAO,
    fatorTetoCentavosPorCredito: 10,
    custos: { ...OFERTA_PADRAO.custos, custoPorTrabalhoCentavos: { resposta: 1, explicacao: 1, ordem: 5, dossie: 50, revisao: 5, analise: 5, resumo: 0 } },
  };

  it("o simulador recusa o Escala no prejuízo com os 7 agentes", () => {
    const lido = ofertaEquipeIaSchema.safeParse(caroNoDossie);
    expect(lido.success).toBe(false);
    expect(lido.error?.issues.map((i) => i.message).join(" ")).toMatch(/Escala.*prejuízo/);
  });

  it("o mesmo Escala só com Kubo e Nina passa, porque o trabalho mais caro deles custa 1 centavo por crédito", () => {
    const soNina = { ...caroNoDossie, planos: caroNoDossie.planos.map((p) => (p.id === "escala" || p.id === "profissional" ? { ...p, agentes: ["kubo" as const, "nina" as const] } : p)) };
    expect(ofertaEquipeIaSchema.safeParse(soNina).success).toBe(true);
    const sim = simularPlano({ precoCentavos: 29700, creditosMes: 4000 }, soNina, { agentes: ["kubo", "nina"] });
    expect(sim.piorCaso.custoIaCentavos).toBe(4000);
  });

  it("o pior caso nunca passa do teto, mesmo com trabalho mais caro que o teto por crédito", () => {
    const sim = simularPlano({ precoCentavos: 29700, creditosMes: 4000 }, { ...caroNoDossie, fatorTetoCentavosPorCredito: 4.5 }, { agentes: ["caio"] });
    expect(sim.piorCaso.custoIaCentavos).toBe(18000);
  });
});

