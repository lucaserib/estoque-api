import { describe, expect, it } from "vitest";
import { avisoDeCreditosAcabando, corpoDoAvisoDeCreditos, faixaDeAviso } from "../avisoDeCreditos";

describe("aviso de crédito acabando", () => {
  it("a faixa muda em 80% e em 100% do ciclo", () => {
    expect(faixaDeAviso(0, 0)).toBe(0);
    expect(faixaDeAviso(23, 30)).toBe(0);
    expect(faixaDeAviso(24, 30)).toBe(80);
    expect(faixaDeAviso(30, 30)).toBe(100);
  });

  it("abaixo de 80% e com tudo gasto não aparece: o de tudo gasto é outro aviso", () => {
    expect(avisoDeCreditosAcabando(23, 7)).toBeNull();
    expect(avisoDeCreditosAcabando(30, 0)).toBeNull();
    expect(avisoDeCreditosAcabando(0, 0)).toBeNull();
  });

  it("a partir de 80% diz quanto resta e leva para Planos", () => {
    expect(avisoDeCreditosAcabando(24, 6)).toEqual({ texto: "Restam 6 créditos neste ciclo.", rotulo: "Ver planos", href: "/equipe-ia/planos" });
    expect(avisoDeCreditosAcabando(29, 1)?.texto).toBe("Resta 1 crédito neste ciclo.");
    expect(avisoDeCreditosAcabando(1600, 400)?.texto).toBe("Restam 400 créditos neste ciclo.");
  });

  it("o corpo da notificação aponta o caminho de Planos nas duas faixas", () => {
    expect(corpoDoAvisoDeCreditos(80, 24, 30)).toBe("Foram 24 de 30 créditos neste ciclo. Quando acabam, a equipe avisa e para: nada é cobrado a mais. Em Planos dá para aumentar a equipe ou comprar um pacote.");
    expect(corpoDoAvisoDeCreditos(100, 30, 30)).toContain("Em Planos");
    expect(corpoDoAvisoDeCreditos(100, 30, 30)).toContain("Nada é cobrado a mais");
  });
});
