import { describe, expect, it } from "vitest";
import { lerLimites } from "../politica";

describe("limites por ação", () => {
  it("o limite da loja vale por cima do padrão do agente, e valor inválido é ignorado", () => {
    expect(lerLimites({ porDia: 5, porAnuncioPorSemana: 1 }, {})).toEqual({ porDia: 5, porAnuncioPorSemana: 1 });
    expect(lerLimites({ porDia: 5, porAnuncioPorSemana: 1 }, { porDia: 2 })).toEqual({ porDia: 2, porAnuncioPorSemana: 1 });
    expect(lerLimites({ porDia: null, porAnuncioPorSemana: null }, { porDia: -3, porAnuncioPorSemana: "x" })).toEqual({ porDia: null, porAnuncioPorSemana: null });
    expect(lerLimites({ porDia: null, porAnuncioPorSemana: null }, { porDia: 0 })).toEqual({ porDia: 0, porAnuncioPorSemana: null });
  });
});
