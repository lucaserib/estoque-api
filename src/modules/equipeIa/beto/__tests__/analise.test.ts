import { describe, expect, it } from "vitest";
import type { SugestaoReposicao } from "@/services/reposicaoService";
import { analisarEstoque } from "../analise";

function sugestao(parcial: Partial<SugestaoReposicao> & { produtoId: string }): SugestaoReposicao {
  return {
    nome: `Produto ${parcial.produtoId}`,
    sku: `SKU-${parcial.produtoId}`,
    custoMedio: 1000,
    estoqueLocal: 10,
    estoqueFullDisponivel: 0,
    estoqueFullEmTransito: 0,
    estoqueFullIndisponivel: 0,
    pedidosEmAbertoUnidades: 0,
    estoqueEmKitsUnidades: 0,
    temAnuncioFull: false,
    ehKit: false,
    demandaDiaria: 2,
    leadTimeDias: 10,
    estoqueDisponivel: 10,
    pontoPedido: 20,
    coberturaDias: 5,
    coberturaDiasLocal: 5,
    coberturaDiasFull: null,
    dataRupturaPrevista: null,
    quantidadeSugeridaCompraUnidades: 40,
    quantidadeSugeridaCompraCaixas: 4,
    quantidadeSugeridaEnvioFull: 0,
    custoTotalCompra: 40000,
    custoIndefinido: false,
    fornecedorPrincipalId: "f1",
    fornecedorPrincipalNome: "Aurora Importados",
    status: "atencao",
    ...parcial,
  };
}

describe("o que o Beto encontra no estoque", () => {
  it("junta a compra por fornecedor, com o item mais perto de acabar primeiro", () => {
    const analise = analisarEstoque([
      sugestao({ produtoId: "a", coberturaDias: 12 }),
      sugestao({ produtoId: "b", coberturaDias: 3, status: "critico", custoTotalCompra: 15000 }),
      sugestao({ produtoId: "c", fornecedorPrincipalId: "f2", fornecedorPrincipalNome: "Pinho Norte" }),
      sugestao({ produtoId: "ok", status: "ok" }),
    ]);
    expect(analise.compras.map((c) => c.fornecedorId)).toEqual(["f1", "f2"]);
    expect(analise.compras[0].itens.map((i) => i.produtoId)).toEqual(["b", "a"]);
    expect(analise.compras[0].totalCentavos).toBe(55000);
  });

  it("sem custo em um item, o total do fornecedor fica sem valor em vez de errado", () => {
    const analise = analisarEstoque([sugestao({ produtoId: "a" }), sugestao({ produtoId: "b", custoTotalCompra: null, custoIndefinido: true })]);
    expect(analise.compras[0].totalCentavos).toBeNull();
  });

  it("produto que precisa de compra e não tem fornecedor vira pendência, não rascunho", () => {
    const analise = analisarEstoque([sugestao({ produtoId: "a", fornecedorPrincipalId: null, fornecedorPrincipalNome: null })]);
    expect(analise.compras).toEqual([]);
    expect(analise.semFornecedor).toEqual([{ produtoId: "a", nome: "Produto a" }]);
  });

  it("lista o envio ao Full só de quem tem anúncio Full e quantidade sugerida", () => {
    const analise = analisarEstoque([
      sugestao({ produtoId: "a", temAnuncioFull: true, quantidadeSugeridaEnvioFull: 12, status: "ok" }),
      sugestao({ produtoId: "b", temAnuncioFull: false, quantidadeSugeridaEnvioFull: 8 }),
    ]);
    expect(analise.envioFull).toEqual([{ produtoId: "a", nome: "Produto a", sku: "SKU-a", unidades: 12 }]);
  });

  it("ruptura é cobertura de até 5 dias com venda, a mais curta primeiro", () => {
    const analise = analisarEstoque([
      sugestao({ produtoId: "a", coberturaDias: 5 }),
      sugestao({ produtoId: "b", coberturaDias: 2 }),
      sugestao({ produtoId: "c", coberturaDias: 6 }),
      sugestao({ produtoId: "d", coberturaDias: 1, demandaDiaria: 0 }),
    ]);
    expect(analise.rupturas.map((r) => r.produtoId)).toEqual(["b", "a"]);
  });
});
