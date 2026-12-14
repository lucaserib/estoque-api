import { describe, expect, it } from "vitest";
import { decidirAds, type AcaoAds, type EntradaAds } from "../decisao";

const base: EntradaAds = { tipo: "OK", temAds: true, gasto: 5000, roasAlvoSugerido: 4.2, rupturaPedida: false, coberturaDias: 40 };

const CASOS: Array<[string, Partial<EntradaAds>, AcaoAds]> = [
  ["pedido de ruptura do Beto pausa até repor", { rupturaPedida: true }, "PAUSAR_ATE_REPOR"],
  ["ruptura vence qualquer outra recomendação", { rupturaPedida: true, tipo: "PREJUIZO" }, "PAUSAR_ATE_REPOR"],
  ["ruptura sem Ads ligado não há o que pausar", { rupturaPedida: true, temAds: false, gasto: 0 }, "MANTER"],
  ["recomendação de pausar até repor", { tipo: "PAUSAR_ATE_REPOR" }, "PAUSAR_ATE_REPOR"],
  ["pausar até repor com gasto zero continua valendo", { tipo: "PAUSAR_ATE_REPOR", gasto: 0 }, "PAUSAR_ATE_REPOR"],
  ["sem margem tira da campanha", { tipo: "SEM_MARGEM" }, "TIRAR_DA_CAMPANHA"],
  ["sem margem com gasto alto tira da campanha", { tipo: "SEM_MARGEM", gasto: 90000 }, "TIRAR_DA_CAMPANHA"],
  ["sem margem e sem gasto no mês não faz nada", { tipo: "SEM_MARGEM", gasto: 0 }, "MANTER"],
  ["prejuízo com alvo possível sobe o ROAS alvo", { tipo: "PREJUIZO" }, "SUBIR_ROAS_ALVO"],
  ["prejuízo sem alvo possível tira da campanha", { tipo: "PREJUIZO", roasAlvoSugerido: null }, "TIRAR_DA_CAMPANHA"],
  ["prejuízo sem gasto não faz nada", { tipo: "PREJUIZO", gasto: 0 }, "MANTER"],
  ["alvo que aceita prejuízo sobe o alvo", { tipo: "ALVO_ACEITA_PREJUIZO" }, "SUBIR_ROAS_ALVO"],
  ["alvo que aceita prejuízo sem sugestão sobe para o equilíbrio", { tipo: "ALVO_ACEITA_PREJUIZO", roasAlvoSugerido: null }, "SUBIR_ROAS_ALVO"],
  ["alvo que aceita prejuízo sem gasto ainda sobe o alvo", { tipo: "ALVO_ACEITA_PREJUIZO", gasto: 0 }, "SUBIR_ROAS_ALVO"],
  ["bom candidato sugere anunciar", { tipo: "BOM_CANDIDATO", temAds: false, gasto: 0 }, "ANUNCIAR"],
  ["bom candidato com estoque curto não anuncia", { tipo: "BOM_CANDIDATO", temAds: false, gasto: 0, coberturaDias: 12 }, "MANTER"],
  ["bom candidato sem cobertura conhecida não anuncia", { tipo: "BOM_CANDIDATO", temAds: false, gasto: 0, coberturaDias: null }, "MANTER"],
  ["bom candidato com cobertura de 30 dias anuncia", { tipo: "BOM_CANDIDATO", temAds: false, gasto: 0, coberturaDias: 30 }, "ANUNCIAR"],
  ["sem dados com gasto pede o dado", { tipo: "SEM_DADOS" }, "SEM_DADOS"],
  ["sem dados sem gasto não faz nada", { tipo: "SEM_DADOS", gasto: 0 }, "MANTER"],
  ["sem dados sem Ads não faz nada", { tipo: "SEM_DADOS", temAds: false, gasto: 0 }, "MANTER"],
  ["ok mantém", {}, "MANTER"],
  ["ok sem Ads mantém", { temAds: false, gasto: 0 }, "MANTER"],
  ["ok com gasto alto mantém", { gasto: 200000 }, "MANTER"],
  ["ok com estoque curto mantém", { coberturaDias: 5 }, "MANTER"],
  ["prejuízo com estoque curto e sem pedido de ruptura sobe o alvo", { tipo: "PREJUIZO", coberturaDias: 5 }, "SUBIR_ROAS_ALVO"],
  ["sem margem com pedido de ruptura pausa primeiro", { tipo: "SEM_MARGEM", rupturaPedida: true }, "PAUSAR_ATE_REPOR"],
  ["alvo aceita prejuízo com ruptura pausa primeiro", { tipo: "ALVO_ACEITA_PREJUIZO", rupturaPedida: true }, "PAUSAR_ATE_REPOR"],
  ["bom candidato com pedido de ruptura não anuncia", { tipo: "BOM_CANDIDATO", temAds: false, gasto: 0, rupturaPedida: true }, "MANTER"],
  ["prejuízo com gasto mínimo sobe o alvo", { tipo: "PREJUIZO", gasto: 1 }, "SUBIR_ROAS_ALVO"],
  ["sem margem com gasto mínimo tira da campanha", { tipo: "SEM_MARGEM", gasto: 1 }, "TIRAR_DA_CAMPANHA"],
  ["pausar até repor sem Ads não há o que pausar", { tipo: "PAUSAR_ATE_REPOR", temAds: false, gasto: 0 }, "MANTER"],
];

describe("tabela de decisão do Téo", () => {
  it("tem pelo menos 30 casos", () => {
    expect(CASOS.length).toBeGreaterThanOrEqual(30);
  });

  it.each(CASOS)("%s", (_nome, parcial, esperado) => {
    expect(decidirAds({ ...base, ...parcial }).acao).toBe(esperado);
  });

  it("só sugere reduzir gasto sozinho; aumentar e criar campanha são sempre da pessoa", () => {
    expect(decidirAds({ ...base, tipo: "PREJUIZO" }).reduzGasto).toBe(true);
    expect(decidirAds({ ...base, tipo: "BOM_CANDIDATO", temAds: false, gasto: 0 }).reduzGasto).toBe(false);
  });
});
