import { describe, expect, it } from "vitest";
import { estadoDoProduto, estaVivo } from "../cicloDeVida";

const AGORA = new Date("2026-11-20T12:00:00Z");
const DIA = 24 * 60 * 60 * 1000;
const antigo = { foraDeLinha: false, inativoNoBling: false, criadoEm: new Date("2025-01-01T00:00:00Z") };
const comAnuncio = { ativos: 1, componenteDeKitComAnuncioAtivo: false };
const config = { diasParaParado: 90 };

describe("estado do produto", () => {
  it("fora de linha vence tudo, mesmo vendendo", () => {
    const r = estadoDoProduto({ ...antigo, foraDeLinha: true }, { ultimaVendaEm: AGORA }, comAnuncio, config, AGORA);
    expect(r.estado).toBe("FORA_DE_LINHA");
  });

  it("sem anúncio ativo (pausado ou finalizado) e sem kit ativo é sem anúncio", () => {
    expect(estadoDoProduto(antigo, { ultimaVendaEm: AGORA }, { ativos: 0, componenteDeKitComAnuncioAtivo: false }, config, AGORA).estado).toBe(
      "SEM_ANUNCIO"
    );
  });

  it("componente de kit com anúncio ativo não é sem anúncio", () => {
    expect(estadoDoProduto(antigo, { ultimaVendaEm: AGORA }, { ativos: 0, componenteDeKitComAnuncioAtivo: true }, config, AGORA).estado).toBe("ATIVO");
  });

  it("sem venda há mais do que o limite é parado; o limite é da conta", () => {
    const ultima = new Date(AGORA.getTime() - 100 * DIA);
    expect(estadoDoProduto(antigo, { ultimaVendaEm: ultima }, comAnuncio, config, AGORA).estado).toBe("PARADO");
    expect(estadoDoProduto(antigo, { ultimaVendaEm: ultima }, comAnuncio, { diasParaParado: 120 }, AGORA).estado).toBe("ATIVO");
  });

  it("produto novo que ainda não vendeu é novo, não parado, e continua vivo mesmo sem anúncio enquanto é configurado", () => {
    const novo = { ...antigo, criadoEm: new Date(AGORA.getTime() - 10 * DIA) };
    expect(estadoDoProduto(novo, { ultimaVendaEm: null }, comAnuncio, config, AGORA).estado).toBe("NOVO");
    expect(estadoDoProduto(novo, { ultimaVendaEm: null }, { ativos: 0, componenteDeKitComAnuncioAtivo: false }, config, AGORA).estado).toBe("NOVO");
  });

  it("inativo no Bling que ainda vende continua vivo, com aviso", () => {
    const r = estadoDoProduto({ ...antigo, inativoNoBling: true }, { ultimaVendaEm: AGORA }, comAnuncio, config, AGORA);
    expect(r).toMatchObject({ estado: "ATIVO", avisoBlingInativo: true });
    expect(estaVivo(r.estado)).toBe(true);
  });

  it("só novo e ativo são vivos", () => {
    expect(["NOVO", "ATIVO", "PARADO", "SEM_ANUNCIO", "FORA_DE_LINHA"].map((e) => estaVivo(e as never))).toEqual([true, true, false, false, false]);
  });
});
