import { describe, expect, it } from "vitest";
import { lerRegrasAnuncios, recomendar, roasAlvoParaLucro, roasDeEquilibrio } from "../recomendacoes";

const base = { margemAntesAdsPercentual: 0.25, temAds: true, gastoNaJanela: 10000, vendasAdsNaJanela: 50000, roasAlvo: 6, coberturaDias: 40 };

describe("ROAS de equilíbrio e alvo", () => {
  it("equilíbrio = 1 ÷ margem antes de ads; alvo deixa o lucro mínimo", () => {
    expect(roasDeEquilibrio(0.25)).toBe(4);
    expect(roasAlvoParaLucro(0.25, 0.05)).toBe(5);
    expect(roasDeEquilibrio(0)).toBeNull();
    expect(roasAlvoParaLucro(0.04, 0.05)).toBeNull();
  });
});

describe("recomendação com foco em lucro", () => {
  it("estoque curto vence: pause ou baixe o orçamento", () => {
    expect(recomendar({ ...base, coberturaDias: 5 }).tipo).toBe("PAUSAR_ATE_REPOR");
  });

  it("ROAS real abaixo do equilíbrio: prejuízo, com o alvo sugerido", () => {
    const r = recomendar({ ...base, vendasAdsNaJanela: 30000 });
    expect(r).toMatchObject({ tipo: "PREJUIZO", roasReal: 3, roasEquilibrio: 4, roasAlvoSugerido: 5 });
    expect(r.mensagem).toContain("suba o ROAS alvo para 5,00");
  });

  it("alvo da campanha abaixo do equilíbrio aceita prejuízo", () => {
    const r = recomendar({ ...base, roasAlvo: 3 });
    expect(r.tipo).toBe("ALVO_ACEITA_PREJUIZO");
    expect(r.mensagem).toContain("suba para 5,00");
  });

  it("sem margem antes do anúncio: tire da campanha", () => {
    expect(recomendar({ ...base, margemAntesAdsPercentual: -0.02 }).tipo).toBe("SEM_MARGEM");
  });

  it("margem boa, estoque para 30 dias e sem ads: bom candidato", () => {
    expect(recomendar({ ...base, temAds: false, gastoNaJanela: 0, vendasAdsNaJanela: 0, roasAlvo: null }).tipo).toBe("BOM_CANDIDATO");
  });

  it("lucro mínimo configurável muda o alvo sugerido", () => {
    const regras = lerRegrasAnuncios({ lucroMinimoPercentual: 0.1, ignorado: 5 });
    expect(recomendar({ ...base, vendasAdsNaJanela: 30000 }, regras).roasAlvoSugerido).toBe(roasAlvoParaLucro(0.25, 0.1));
  });

  it("sem custo não chuta", () => {
    expect(recomendar({ ...base, margemAntesAdsPercentual: null }).tipo).toBe("SEM_DADOS");
  });
});
