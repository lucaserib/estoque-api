import { describe, expect, it } from "vitest";
import { decidirPreco, type AcaoPreco, type EntradaPreco } from "../decisao";

const base: EntradaPreco = {
  precoCentavos: 10000,
  margemPercentual: 0.2,
  completo: true,
  faltando: [],
  coberturaDias: 30,
  vendas14: 14,
  vendas30: 30,
  parado: false,
  estoque: 40,
  coberturaCurta: false,
  mudouNosUltimos7Dias: false,
  margemMinima: 0.1,
};

const CASOS: Array<[string, Partial<EntradaPreco>, AcaoPreco]> = [
  ["sem custo não sugere", { completo: false, faltando: ["custo"], margemPercentual: null }, "NAO_SUGERE_FALTA_DADO"],
  ["sem frete não sugere", { completo: false, faltando: ["frete"], margemPercentual: null }, "NAO_SUGERE_FALTA_DADO"],
  ["sem tarifa não sugere", { completo: false, faltando: ["tarifa"], margemPercentual: 0.3 }, "NAO_SUGERE_FALTA_DADO"],
  ["falta dado vence até margem negativa", { completo: false, faltando: ["custo"], margemPercentual: -0.2 }, "NAO_SUGERE_FALTA_DADO"],
  ["mudou há menos de 7 dias espera", { mudouNosUltimos7Dias: true, margemPercentual: -0.1 }, "ESPERAR"],
  ["mudou há menos de 7 dias espera mesmo parado", { mudouNosUltimos7Dias: true, parado: true }, "ESPERAR"],
  ["preço abaixo do custo sobe", { margemPercentual: -0.05 }, "SUBIR_ABAIXO_DO_CUSTO"],
  ["margem zero sobe", { margemPercentual: 0 }, "SUBIR_ABAIXO_DO_CUSTO"],
  ["prejuízo grande sobe no passo de 5%", { margemPercentual: -0.4 }, "SUBIR_ABAIXO_DO_CUSTO"],
  ["prejuízo sobe mesmo com estoque curto", { margemPercentual: -0.1, coberturaDias: 3 }, "SUBIR_ABAIXO_DO_CUSTO"],
  ["estoque curto e demanda alta testa alta", { coberturaDias: 6, vendas14: 20, vendas30: 30 }, "TESTAR_ALTA"],
  ["sinal de cobertura curta e demanda alta testa alta", { coberturaCurta: true, coberturaDias: 12, vendas14: 18, vendas30: 30 }, "TESTAR_ALTA"],
  ["estoque curto sem demanda alta mantém", { coberturaDias: 6, vendas14: 5, vendas30: 30 }, "MANTER"],
  ["estoque curto nunca baixa, mesmo com venda caindo", { coberturaDias: 8, vendas14: 2, vendas30: 30, margemPercentual: 0.35 }, "MANTER"],
  ["sinal de cobertura curta segura a baixa", { coberturaCurta: true, coberturaDias: 40, vendas14: 2, vendas30: 30, margemPercentual: 0.35 }, "MANTER"],
  ["parado com estoque e margem folgada vai para preço de saída", { parado: true, margemPercentual: 0.3, vendas14: 0, vendas30: 0 }, "PRECO_DE_SAIDA"],
  ["parado com margem justa mantém", { parado: true, margemPercentual: 0.11, vendas14: 0, vendas30: 0 }, "MANTER"],
  ["parado sem estoque mantém", { parado: true, estoque: 0, margemPercentual: 0.3 }, "MANTER"],
  ["parado com margem exatamente no mínimo mantém", { parado: true, margemPercentual: 0.1 }, "MANTER"],
  ["venda caindo com margem folgada testa baixa", { vendas14: 4, vendas30: 30, margemPercentual: 0.3 }, "TESTAR_BAIXA"],
  ["venda caindo com margem justa mantém", { vendas14: 4, vendas30: 30, margemPercentual: 0.13 }, "MANTER"],
  ["venda caindo pouco mantém", { vendas14: 12, vendas30: 30, margemPercentual: 0.3 }, "MANTER"],
  ["venda subindo com estoque bom mantém", { vendas14: 25, vendas30: 30, coberturaDias: 60 }, "MANTER"],
  ["sem venda nenhuma e não parado mantém", { vendas14: 0, vendas30: 0 }, "MANTER"],
  ["tudo normal mantém", {}, "MANTER"],
  ["margem alta e venda estável mantém", { margemPercentual: 0.45 }, "MANTER"],
  ["sem cobertura conhecida e venda caindo testa baixa", { coberturaDias: null, vendas14: 3, vendas30: 30, margemPercentual: 0.3 }, "TESTAR_BAIXA"],
  ["sem cobertura conhecida e venda normal mantém", { coberturaDias: null }, "MANTER"],
  ["cobertura de 10 dias já permite baixa", { coberturaDias: 10, vendas14: 3, vendas30: 30, margemPercentual: 0.3 }, "TESTAR_BAIXA"],
  ["cobertura de 9 dias não permite baixa", { coberturaDias: 9, vendas14: 3, vendas30: 30, margemPercentual: 0.3 }, "MANTER"],
  ["margem mínima maior segura a baixa", { vendas14: 3, vendas30: 30, margemPercentual: 0.3, margemMinima: 0.28 }, "MANTER"],
  ["margem mínima maior segura o preço de saída", { parado: true, margemPercentual: 0.2, margemMinima: 0.19 }, "MANTER"],
];

describe("tabela de decisão da Duda", () => {
  it("tem pelo menos 30 casos", () => {
    expect(CASOS.length).toBeGreaterThanOrEqual(30);
  });

  it.each(CASOS)("%s", (_nome, parcial, esperado) => {
    expect(decidirPreco({ ...base, ...parcial }).acao).toBe(esperado);
  });

  it("o passo é de no máximo 5% e a baixa nunca passa da margem mínima", () => {
    const subir = decidirPreco({ ...base, margemPercentual: -0.4 });
    expect(subir.precoSugeridoCentavos).toBe(10500);
    const baixa = decidirPreco({ ...base, vendas14: 3, vendas30: 30, margemPercentual: 0.3 });
    expect(baixa.precoSugeridoCentavos).toBe(9500);
    const saida = decidirPreco({ ...base, parado: true, margemPercentual: 0.13 });
    expect(saida.acao).toBe("PRECO_DE_SAIDA");
    expect(saida.precoSugeridoCentavos).toBeGreaterThan(9500);
    expect(saida.margemDepois).toBeGreaterThanOrEqual(0.1 - 1e-9);
  });

  it("a conta da baixa diz quantas vendas a mais empatam", () => {
    const baixa = decidirPreco({ ...base, vendas14: 3, vendas30: 30, margemPercentual: 0.3 });
    expect(baixa.sobraAntesCentavos).toBe(3000);
    expect(baixa.sobraDepoisCentavos).toBe(2500);
    expect(baixa.vendasParaEmpatar).toBe(1);
  });
});
