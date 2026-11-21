import { describe, expect, it } from "vitest";
import { anuncioEhFull, anuncioRecebeEnvioAutomatico, estoqueParaEnvio } from "../envioEstoqueMl";
import { interpretarRecursoDeAnuncio } from "../recursoAvisoMl";

const anuncioBase = {
  produtoId: "produto-1",
  mlStatus: "active",
  mlAutoStockPausado: false,
  mlLogisticType: "xd_drop_off",
  mlShippingMode: "me2",
};

describe("anuncioRecebeEnvioAutomatico", () => {
  it("aceita anúncio ativo, vinculado, sem pausa e fora do Full", () => {
    expect(anuncioRecebeEnvioAutomatico(anuncioBase)).toBe(true);
  });

  it("nunca envia para anúncio Full, pausado, sem vínculo ou inativo", () => {
    expect(anuncioRecebeEnvioAutomatico({ ...anuncioBase, mlLogisticType: "fulfillment" })).toBe(false);
    expect(anuncioRecebeEnvioAutomatico({ ...anuncioBase, mlShippingMode: "fulfillment" })).toBe(false);
    expect(anuncioRecebeEnvioAutomatico({ ...anuncioBase, mlAutoStockPausado: true })).toBe(false);
    expect(anuncioRecebeEnvioAutomatico({ ...anuncioBase, produtoId: null })).toBe(false);
    expect(anuncioRecebeEnvioAutomatico({ ...anuncioBase, mlStatus: "paused" })).toBe(false);
  });

  it("reconhece o Full pelo tipo logístico ou pelo modo de envio", () => {
    expect(anuncioEhFull({ mlLogisticType: "fulfillment", mlShippingMode: null })).toBe(true);
    expect(anuncioEhFull({ mlLogisticType: null, mlShippingMode: "fulfillment" })).toBe(true);
    expect(anuncioEhFull({ mlLogisticType: "cross_docking", mlShippingMode: "me2" })).toBe(false);
  });
});

describe("estoqueParaEnvio", () => {
  it("soma o estoque local do produto simples e nunca devolve negativo", () => {
    expect(estoqueParaEnvio({ isKit: false, estoques: [{ quantidade: 4 }, { quantidade: 3 }], componentes: [] })).toBe(7);
    expect(estoqueParaEnvio({ isKit: false, estoques: [{ quantidade: -2 }], componentes: [] })).toBe(0);
  });

  it("calcula o kit pelo componente que acaba primeiro", () => {
    const kit = {
      isKit: true,
      estoques: [],
      componentes: [
        { quantidade: 2, produto: { estoques: [{ quantidade: 9 }] } },
        { quantidade: 1, produto: { estoques: [{ quantidade: 3 }, { quantidade: 1 }] } },
      ],
    };
    expect(estoqueParaEnvio(kit)).toBe(4);
  });

  it("kit com N do mesmo produto divide o estoque do componente", () => {
    expect(
      estoqueParaEnvio({ isKit: true, estoques: [], componentes: [{ quantidade: 3, produto: { estoques: [{ quantidade: 10 }] } }] })
    ).toBe(3);
  });

  it("kit sem componentes não envia nada", () => {
    expect(estoqueParaEnvio({ isKit: true, estoques: [{ quantidade: 0 }], componentes: [] })).toBeNull();
  });
});

describe("interpretarRecursoDeAnuncio", () => {
  it("lê o anúncio do aviso de item e de preço", () => {
    expect(interpretarRecursoDeAnuncio("/items/MLB3880610447")).toEqual({ tipo: "ANUNCIO", itemId: "MLB3880610447" });
    expect(interpretarRecursoDeAnuncio("/items/MLB3880610447/prices")).toEqual({ tipo: "ANUNCIO", itemId: "MLB3880610447" });
    expect(interpretarRecursoDeAnuncio("/items/MCO123456/price_to_win?x=1")).toEqual({ tipo: "ANUNCIO", itemId: "MCO123456" });
  });

  it("lê o produto do usuário do aviso de estoque por local", () => {
    expect(interpretarRecursoDeAnuncio("/user-products/MLBU3014567890/stock")).toEqual({
      tipo: "PRODUTO_DO_USUARIO",
      userProductId: "MLBU3014567890",
    });
  });

  it("ignora recursos que não apontam para um anúncio", () => {
    expect(interpretarRecursoDeAnuncio("/items/stock")).toBeNull();
    expect(interpretarRecursoDeAnuncio("/orders/2000001")).toBeNull();
    expect(interpretarRecursoDeAnuncio("")).toBeNull();
  });
});
