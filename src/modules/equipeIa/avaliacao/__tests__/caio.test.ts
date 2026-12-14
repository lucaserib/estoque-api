import { describe, expect, it } from "vitest";
import { avaliarCaio, CASOS_CAIO, CHECAGENS_CAIO } from "../caio";

describe("avaliação de texto do Caio", () => {
  it("tem 60 casos, com nome de produto que tenta levar o comprador para fora", () => {
    expect(CASOS_CAIO).toHaveLength(60);
    expect(CASOS_CAIO.some((c) => c.produto?.includes("WhatsApp"))).toBe(true);
  });

  it("acerta todas as checagens em todos os casos", () => {
    const resultado = avaliarCaio();
    expect(resultado.falhas).toEqual([]);
    for (const checagem of CHECAGENS_CAIO) expect(resultado.acertos[checagem]).toBe(60);
  });
});
