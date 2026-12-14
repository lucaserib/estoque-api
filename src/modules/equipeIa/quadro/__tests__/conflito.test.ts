import { describe, expect, it } from "vitest";
import { categoriaDeConflito, resolverConflito } from "../conflito";

const proposta = (id: string, agente: string, tipoAcao: string, referenciaId: string | null) => ({ id, agente, tipoAcao, referenciaTipo: referenciaId ? "ANUNCIO_ML" : null, referenciaId });

describe("conflito entre agentes", () => {
  it("baixar preço e pausar Ads do mesmo anúncio viram uma decisão só, com o prazo do ML na frente", () => {
    const resultado = resolverConflito([
      proposta("preco", "duda", "MUDAR_PRECO", "MLB1"),
      proposta("ads", "teo", "PAUSAR_ADS", "MLB1"),
      proposta("reclamacao", "caio", "RESPONDER_RECLAMACAO", "MLB1"),
      proposta("outra", "nina", "RESPONDER_PERGUNTA", "MLB2"),
    ]);
    expect(resultado).toEqual({ manter: ["outra"], juntar: [{ grupoId: "ANUNCIO_ML:MLB1", ids: ["reclamacao", "ads", "preco"] }] });
  });

  it("o mesmo agente com várias propostas do mesmo anúncio não vira conflito", () => {
    expect(resolverConflito([proposta("a", "nina", "RESPONDER_PERGUNTA", "MLB1"), proposta("b", "nina", "RESPONDER_PERGUNTA", "MLB1")])).toEqual({ manter: ["a", "b"], juntar: [] });
  });

  it("proposta sem anúncio nunca entra em grupo", () => {
    expect(resolverConflito([proposta("a", "beto", "RASCUNHO_COMPRA", null), proposta("b", "duda", "MUDAR_PRECO", null)])).toEqual({ manter: ["a", "b"], juntar: [] });
  });

  it("a ordem é prazo do ML, ruptura, margem e crescimento", () => {
    expect(["RESPONDER_MENSAGEM", "PAUSAR_ADS", "MUDAR_PRECO", "EDITAR_FICHA", "DESCONHECIDA"].map(categoriaDeConflito)).toEqual(["PRAZO_ML", "RUPTURA", "MARGEM", "CRESCIMENTO", "CRESCIMENTO"]);
  });
});
