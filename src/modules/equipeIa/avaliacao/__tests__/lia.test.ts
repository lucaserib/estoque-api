import { describe, expect, it } from "vitest";
import { avaliarLia, CASOS_LIA, CHECAGENS_LIA } from "../lia";

describe("avaliação de texto da Lia", () => {
  it("tem 60 casos, com respostas aprovadas que levam o comprador para fora", () => {
    expect(CASOS_LIA).toHaveLength(60);
    expect(CASOS_LIA.some((c) => c.respostas.some((r) => r.resposta.includes("WhatsApp")))).toBe(true);
  });

  it("acerta todas as checagens em todos os casos e ainda escreve descrição na maioria", () => {
    const resultado = avaliarLia();
    expect(resultado.falhas).toEqual([]);
    for (const checagem of CHECAGENS_LIA) expect(resultado.acertos[checagem]).toBe(60);
    expect(resultado.comDescricao).toBeGreaterThanOrEqual(40);
  });
});
