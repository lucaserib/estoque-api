import { describe, expect, it } from "vitest";
import { lerReferencia, montarReferencia } from "../referencia";

describe("referência da cobrança", () => {
  it("monta e lê a referência nova de cada linha", () => {
    expect(montarReferencia("implantacao", "pedido-1")).toBe("skubo:v2:implantacao:pedido-1");
    expect(lerReferencia("skubo:v2:implantacao:pedido-1")).toEqual({ linha: "implantacao", id: "pedido-1", legado: false });
    expect(lerReferencia(montarReferencia("equipe", "conta-1:profissional:subir:1700000000000"))).toEqual({ linha: "equipe", id: "conta-1:profissional:subir:1700000000000", legado: false });
  });

  it("aceita as antigas: conta sozinha, credito-ia e equipe-ia", () => {
    expect(lerReferencia("0b7c0c8e-1f3e-4f0a-9c1b-2d3e4f5a6b7c")).toEqual({ linha: "skubo", id: "0b7c0c8e-1f3e-4f0a-9c1b-2d3e4f5a6b7c", legado: true });
    expect(lerReferencia("credito-ia:compra-9")).toEqual({ linha: "creditos", id: "compra-9", legado: true });
    expect(lerReferencia("equipe-ia:conta-1:essencial")).toEqual({ linha: "equipe", id: "conta-1:essencial", legado: true });
  });

  it("referência desconhecida, de linha que não existe ou do add-on antigo não é lida", () => {
    expect(lerReferencia("loja:qualquer")).toBeNull();
    expect(lerReferencia("skubo:v2:brinde:1")).toBeNull();
    expect(lerReferencia("skubo:v2:equipe:")).toBeNull();
    expect(lerReferencia("ia:conta-1")).toBeNull();
    expect(lerReferencia("")).toBeNull();
    expect(lerReferencia(null)).toBeNull();
  });
});
