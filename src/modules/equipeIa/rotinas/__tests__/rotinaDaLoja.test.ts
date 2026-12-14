import { describe, expect, it } from "vitest";
import { execucoesNoMes, interpretarRotina } from "../rotinaDaLoja";

describe("rotina da loja por texto", () => {
  it("toda segunda me mostra o que está parado há 60 dias", () => {
    expect(interpretarRotina("toda segunda me mostra o que está parado há 60 dias")).toMatchObject({ item: "parados", parametro: 60, dias: [1], horaMin: 8 * 60, agente: "beto" });
  });

  it("todo dia às 9h as perguntas sem resposta", () => {
    expect(interpretarRotina("Todo dia às 9h me fala das perguntas sem resposta")).toMatchObject({ item: "sem_resposta", dias: [0, 1, 2, 3, 4, 5, 6], horaMin: 9 * 60, agente: "nina" });
  });

  it("de segunda a sexta à tarde, os anúncios com margem negativa", () => {
    expect(interpretarRotina("de segunda a sexta à tarde, anúncios com margem negativa")).toMatchObject({ item: "margem_negativa", dias: [1, 2, 3, 4, 5], horaMin: 14 * 60, agente: "duda" });
  });

  it("toda sexta 17:30 o que vai acabar em 10 dias, as reclamações e o Ads sem lucro", () => {
    expect(interpretarRotina("toda sexta 17:30 o que vai acabar em 10 dias")).toMatchObject({ item: "acabando", parametro: 10, dias: [5], horaMin: 17 * 60 + 30, agente: "beto" });
    expect(interpretarRotina("toda quarta as reclamações abertas")).toMatchObject({ item: "reclamacoes", dias: [3], agente: "caio" });
    expect(interpretarRotina("toda segunda o ads que não dá lucro")).toMatchObject({ item: "ads_sem_lucro", agente: "teo" });
  });

  it("o que não entende volta nulo, para abrir o formulário", () => {
    expect(interpretarRotina("me manda uma piada")).toBeNull();
    expect(interpretarRotina("")).toBeNull();
  });

  it("quantas vezes roda no mês, no máximo", () => {
    expect(execucoesNoMes([1])).toBe(5);
    expect(execucoesNoMes([0, 1, 2, 3, 4, 5, 6])).toBe(31);
    expect(execucoesNoMes([1, 2, 3, 4, 5])).toBe(23);
  });
});
