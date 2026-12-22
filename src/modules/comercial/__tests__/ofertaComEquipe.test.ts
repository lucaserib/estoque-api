import { describe, expect, it } from "vitest";
import { CONFIGURACAO_PADRAO } from "../configuracao";
import { ofertaComEquipe } from "../ofertaComEquipe";

const semEspacoDuro = (texto: string) => texto.replace(/\u00a0/g, " ");

describe("a oferta com a equipe incluída", () => {
  it("com a flag desligada não existe: o site fica como era", () => {
    expect(ofertaComEquipe(CONFIGURACAO_PADRAO, false)).toBeNull();
  });

  it("ligada, junta a frase, o preço mensal e quem vem, tudo lido da configuração", () => {
    const oferta = ofertaComEquipe(CONFIGURACAO_PADRAO, true)!;
    const incluido = CONFIGURACAO_PADRAO.equipeIa.planos.find((p) => p.incluido)!;
    expect(oferta.frase).toBe("Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre.");
    expect(semEspacoDuro(oferta.preco)).toBe("A partir de R$ 37,90 por mês.");
    expect(oferta.incluida).toBe(`Kubo e Nina incluídos, com ${incluido.creditosMes} créditos por mês`);
    expect(oferta.frentes.map((f) => f.id)).toEqual(["falta", "sobra", "anuncios", "equipe"]);
    expect(oferta.passoSeguinte).toBe("Os outros 5 agentes entram nos planos da Equipe IA.");
  });

  it("acompanha o preço e os créditos que o admin gravar", () => {
    const mudada = {
      ...CONFIGURACAO_PADRAO,
      precoMensalCentavos: 4490,
      equipeIa: { ...CONFIGURACAO_PADRAO.equipeIa, planos: CONFIGURACAO_PADRAO.equipeIa.planos.map((p) => (p.incluido ? { ...p, creditosMes: 50 } : p)) },
    };
    const oferta = ofertaComEquipe(mudada, true)!;
    expect(semEspacoDuro(oferta.preco)).toBe("A partir de R$ 44,90 por mês.");
    expect(oferta.incluida).toBe("Kubo e Nina incluídos, com 50 créditos por mês");
  });

  it("sem plano incluído na oferta, não anuncia a equipe mesmo com a flag ligada", () => {
    const semIncluido = { ...CONFIGURACAO_PADRAO, equipeIa: { ...CONFIGURACAO_PADRAO.equipeIa, planos: CONFIGURACAO_PADRAO.equipeIa.planos.filter((p) => !p.incluido) } };
    expect(ofertaComEquipe(semIncluido, true)).toBeNull();
  });
});
