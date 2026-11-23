import { describe, expect, it } from "vitest";
import { Confianca, OrigemFreteComprador } from "@prisma/client";
import { ratear } from "../dinheiro";
import { decomporFrete, lerCustosEnvio, ratearFreteDecomposto } from "../frete";

const PEDIDO_SEM_FRETE = { freteComprador: 0, freteCompradorOrigem: OrigemFreteComprador.DESCONHECIDO };

function custos(receiver: number, senders: Array<Record<string, unknown>>, bruto?: number) {
  return { gross_amount: bruto, receiver: { cost: receiver }, senders };
}

describe("lerCustosEnvio", () => {
  it("acha o remetente do vendedor pelo user_id e desconta compensações", () => {
    const lidos = lerCustosEnvio(
      custos(0, [
        { user_id: 999, cost: 3 },
        { user_id: 111, cost: 21.9, compensations: [{ amount: 4.5 }, { amount: 2 }] },
      ], 21.9),
      "111"
    );
    expect(lidos).toEqual({ bruto: 2190, comprador: 0, vendedor: 1540, vendedorIdentificado: true });
  });

  it("aceita compensation como número e um remetente só sem user_id", () => {
    expect(lerCustosEnvio(custos(0, [{ cost: 20, compensation: 5 }]))).toMatchObject({ vendedor: 1500, vendedorIdentificado: false });
  });

  it("com dois remetentes e nenhum do vendedor, não chuta", () => {
    expect(lerCustosEnvio(custos(0, [{ user_id: 1, cost: 5 }, { user_id: 2, cost: 6 }]), "111").vendedor).toBeNull();
  });

  it("resposta vazia não inventa frete", () => {
    expect(lerCustosEnvio(null)).toEqual({ bruto: null, comprador: null, vendedor: null, vendedorIdentificado: false });
  });
});

describe("decomporFrete", () => {
  it("abaixo de R$ 79 com frete pago pelo comprador: vendedor não paga nada", () => {
    const r = decomporFrete(
      lerCustosEnvio(custos(19.95, [{ user_id: 111, cost: 0 }], 19.95), "111"),
      { freteVendedor: 1995, freteCompradorNoPagamento: 1995 },
      PEDIDO_SEM_FRETE
    );
    expect(r).toMatchObject({
      compradorPagou: 1995,
      vendedorPagou: 0,
      subsidioMl: 0,
      origem: "CUSTOS_ENVIO",
      origemComprador: OrigemFreteComprador.CUSTOS_ENVIO,
      confianca: Confianca.CONFIRMADO,
      diferencaPagamento: 1995,
    });
  });

  it("R$ 79 ou mais com frete grátis: vendedor paga a parte dele e o ML subsidia o resto", () => {
    const r = decomporFrete(
      lerCustosEnvio(custos(0, [{ user_id: 111, cost: 22.45 }], 41.9), "111"),
      null,
      PEDIDO_SEM_FRETE
    );
    expect(r).toMatchObject({ compradorPagou: 0, vendedorPagou: 2245, subsidioMl: 1945, diferencaPagamento: null });
  });

  it("subsídio nunca fica negativo", () => {
    const r = decomporFrete(lerCustosEnvio(custos(10, [{ cost: 20 }], 25)), null, PEDIDO_SEM_FRETE);
    expect(r.subsidioMl).toBe(0);
  });

  it("sem custos do envio, usa o pagamento e desconta o frete que o comprador pagou nele", () => {
    const r = decomporFrete(null, { freteVendedor: 3000, freteCompradorNoPagamento: 1995 }, PEDIDO_SEM_FRETE);
    expect(r).toMatchObject({
      compradorPagou: 1995,
      vendedorPagou: 1005,
      origem: "PAGAMENTO",
      origemComprador: OrigemFreteComprador.PAGAMENTO,
      confianca: Confianca.ESTIMADO,
    });
  });

  it("sem custos e sem frete do comprador no pagamento, o frete do vendedor é o do pagamento", () => {
    const r = decomporFrete(null, { freteVendedor: 685, freteCompradorNoPagamento: null }, {
      freteComprador: 0,
      freteCompradorOrigem: OrigemFreteComprador.PEDIDO_DIFERENCA,
    });
    expect(r).toMatchObject({ compradorPagou: 0, vendedorPagou: 685, confianca: Confianca.CONFIRMADO });
  });

  it("sem custos nem pagamento, só o frete do comprador do pedido, como estimativa", () => {
    const r = decomporFrete(null, null, { freteComprador: 1500, freteCompradorOrigem: OrigemFreteComprador.PEDIDO_FRETE });
    expect(r).toMatchObject({ compradorPagou: 1500, vendedorPagou: null, origem: "PEDIDO", confianca: Confianca.ESTIMADO });
  });

  it("Full: custo do envio do vendedor vem dos custos, com o pagamento só de conferência", () => {
    const r = decomporFrete(
      lerCustosEnvio(custos(0, [{ user_id: 111, cost: 6.85 }], 6.85), "111"),
      { freteVendedor: 685, freteCompradorNoPagamento: 0 },
      PEDIDO_SEM_FRETE
    );
    expect(r).toMatchObject({ vendedorPagou: 685, diferencaPagamento: 0 });
  });
});

describe("pacote", () => {
  it("divide comprador, vendedor e subsídio do envio pelo valor dos produtos, uma vez só", () => {
    const partes = ratearFreteDecomposto({ compradorPagou: 0, vendedorPagou: 3001, subsidioMl: 1000 }, [10000, 5000], ratear);
    expect(partes.reduce((s, p) => s + p.vendedorPagou, 0)).toBe(3001);
    expect(partes.reduce((s, p) => s + p.subsidioMl, 0)).toBe(1000);
    expect(partes[0].vendedorPagou).toBeGreaterThan(partes[1].vendedorPagou);
  });
});
