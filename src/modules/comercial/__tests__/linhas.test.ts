import { describe, expect, it } from "vitest";
import { LINHAS, linhaDoPagamento } from "../linhas";

describe("linhas de receita", () => {
  it("são seis, cada uma com cobrança própria", () => {
    expect(LINHAS).toEqual(["skubo", "equipe", "creditos", "chave_propria", "implantacao", "conector"]);
  });

  it("a linha do pagamento sai da coluna gravada e, nos antigos, do tipo e da referência", () => {
    expect(linhaDoPagamento({ linha: "implantacao", tipo: "ASSINATURA", referencia: null })).toBe("implantacao");
    expect(linhaDoPagamento({ linha: null, tipo: "ASSINATURA", referencia: "conta-1" })).toBe("skubo");
    expect(linhaDoPagamento({ linha: null, tipo: "CREDITO_IA", referencia: "credito-ia:c1" })).toBe("creditos");
    expect(linhaDoPagamento({ linha: null, tipo: "EQUIPE_IA", referencia: "equipe-ia:conta-1:essencial" })).toBe("equipe");
    expect(linhaDoPagamento({ linha: null, tipo: "IMPLANTACAO", referencia: "skubo:v2:implantacao:p1" })).toBe("implantacao");
    expect(linhaDoPagamento({ linha: null, tipo: "ASSINATURA", referencia: "skubo:v2:chave_propria:conta-1" })).toBe("chave_propria");
  });
});
