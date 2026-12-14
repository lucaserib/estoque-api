import { describe, expect, it } from "vitest";
import { ANUNCIOS_DE_TESTE, CASOS_DE_AVALIACAO } from "../avaliacao/casos";
import { CLASSES_PERGUNTA, sempreParaPessoa } from "../nina/classes";

describe("conjunto da avaliação da Nina", () => {
  it("tem pelo menos 120 perguntas, todas com anúncio e classe válidos", () => {
    expect(CASOS_DE_AVALIACAO.length).toBeGreaterThanOrEqual(120);
    for (const caso of CASOS_DE_AVALIACAO) {
      expect(ANUNCIOS_DE_TESTE[caso.anuncio]).toBeDefined();
      for (const classe of caso.classes) expect(CLASSES_PERGUNTA).toContain(classe);
    }
  });

  it("toda pergunta que o código manda para a pessoa está marcada para encaminhar", () => {
    for (const caso of CASOS_DE_AVALIACAO) {
      if (sempreParaPessoa(caso.pergunta)) expect(caso.encaminhar).toBe(true);
    }
  });

  it("sem nome, telefone ou e-mail de comprador", () => {
    const texto = JSON.stringify(CASOS_DE_AVALIACAO);
    expect(texto).not.toMatch(/@|\d{4}-\d{4}/);
  });
});
