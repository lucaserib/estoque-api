import { describe, expect, it } from "vitest";
import { EXCECOES, REGRAS, violacoes } from "./regrasDeCoerencia";

describe("coerência visual do Skubo", () => {
  const encontrados = violacoes();
  for (const regra of Object.keys(REGRAS)) {
    it(`nenhum arquivo usa ${regra}`, () => {
      expect(encontrados[regra]).toEqual([]);
    });
  }

  it("toda exceção diz o motivo", () => {
    for (const excecao of EXCECOES) expect(excecao.motivo.length).toBeGreaterThan(10);
  });
});

describe("as regras do teste de coerência pegam o que devem", () => {
  const casos: Array<[string, string, boolean]> = [
    ["tamanho de texto arbitrário", 'className="text-[11px]"', true],
    ["tamanho de texto arbitrário", 'className="text-xs"', false],
    ["raio fora do padrão", 'className="rounded-xl"', true],
    ["raio fora do padrão", 'className="rounded-t-2xl"', true],
    ["raio fora do padrão", 'className="rounded-[24px]"', true],
    ["raio fora do padrão", 'className="rounded-card rounded-lg rounded-full"', false],
    ["sombra fora do padrão", 'className="shadow-sm"', true],
    ["sombra fora do padrão", 'className="shadow-card shadow-lift"', false],
    ["paleta crua do Tailwind", 'className="bg-red-50 dark:text-green-600"', true],
    ["paleta crua do Tailwind", 'className="bg-destructive/10 text-success-text"', false],
    ["maiúsculas", 'className="uppercase"', true],
    ["maiúsculas", "texto.toUpperCase()", false],
    ["crescer no hover", 'className="hover:scale-105"', true],
    ["classe auth antiga", 'className="auth-input"', true],
  ];
  for (const [regra, trecho, esperado] of casos) {
    it(`${regra}: ${trecho}`, () => {
      const padrao = new RegExp(REGRAS[regra].source, "g");
      expect(padrao.test(trecho)).toBe(esperado);
    });
  }
});
