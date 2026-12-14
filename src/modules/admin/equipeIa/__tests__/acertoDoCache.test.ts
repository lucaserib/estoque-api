import { describe, expect, it } from "vitest";
import { acertoDoCache } from "../agentes";

describe("acerto do cache", () => {
  it("é a leitura de cache sobre toda a entrada", () => {
    expect(acertoDoCache({ entrada: 100, leitura: 800, escrita: 100 })).toBe(0.8);
    expect(acertoDoCache({ entrada: 0, leitura: 0, escrita: 0 })).toBeNull();
    expect(acertoDoCache({ entrada: 500, leitura: 0, escrita: 500 })).toBe(0);
  });
});
