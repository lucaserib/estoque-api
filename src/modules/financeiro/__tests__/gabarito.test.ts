import { describe, expect, it } from "vitest";
import { ModoFaturamento, RegimeTributario } from "@prisma/client";
import type { ConfigRelatorio } from "../relatorios/motor";
import { lerVendasDoGabarito, rodarPipeline } from "./gabarito/pipeline";

const vendas = lerVendasDoGabarito();

function configDoGabarito(aliquota: number): ConfigRelatorio {
  return {
    aliquotaImposto: aliquota,
    modoFaturamento: ModoFaturamento.PRODUTOS,
    regimeTributario: RegimeTributario.SIMPLES,
    usarImpostoEstimado: true,
  };
}

describe.skipIf(vendas.length === 0)("gabarito de vendas reais (npm run diagnostico:ciclo19 -- --gabarito)", () => {
  it.each(vendas.map((v) => [v.chave, v] as const))("%s bate em centavos do pedido ao motor", (_chave, venda) => {
    const r = rodarPipeline(venda, configDoGabarito(venda.contexto.aliquota));
    const e = venda.esperado;
    const extras = Object.values(e.cobrancasExtras).reduce((s, v) => s + v, 0);
    expect(r.faturamento).toBe(e.faturamento);
    if (e.freteComprador != null) expect(r.freteComprador).toBe(e.freteComprador);
    if (e.freteVendedor != null) expect(r.freteVendedor).toBe(e.freteVendedor);
    if (e.subsidioMl != null) expect(r.subsidioMl).toBe(e.subsidioMl);
    expect(r.tarifaTotal).toBe(e.tarifaTotal);
    expect(r.outrasTarifas).toBe(extras);
    expect(r.imposto).toBe(e.imposto.valor);
    if (e.custo != null) expect(r.custo).toBe(e.custo);
    expect(r.ads).toBe(e.ads);
    if (e.margemContribuicao != null) expect(r.margemContribuicao).toBe(e.margemContribuicao);
    expect(r.totalNota).toBe(e.totalNota);
  });
});

describe("gabarito", () => {
  it("registra quantas vendas reais existem", () => {
    expect(vendas.length === 0 || vendas.length >= 12).toBe(true);
  });
});

describe("pipeline do gabarito com uma venda montada no formato da API", () => {
  it("venda abaixo de R$ 79 com frete pago pelo comprador: não fica negativa e o imposto incide sobre a nota", async () => {
    const { anonimizarCustosEnvio, anonimizarPagamento, anonimizarPedido } = await import("../diagnostico/ciclo19/anonimizar");
    const { calcularEsperado } = await import("../diagnostico/ciclo19/gabarito");
    const pedido = anonimizarPedido({
      id: 2000000000000009,
      status: "paid",
      date_created: "2026-11-10T15:00:00.000Z",
      total_amount: 49.9,
      paid_amount: 69.85,
      order_items: [{ item: { id: "MLB1" }, quantity: 1, unit_price: 49.9, sale_fee: 12.24 }],
      payments: [{ id: 9, status: "approved", installments: 1, transaction_amount: 49.9, shipping_cost: 19.95 }],
      shipping: { id: 7 },
    });
    const pagamento = anonimizarPagamento({
      id: 9,
      status: "approved",
      shipping_amount: 19.95,
      charges_details: [
        { name: "ml_sale_fee", type: "fee", accounts: { from: "collector", to: "ml" }, amounts: { original: 5.99 } },
        { name: "ml_fixed_fee", type: "fee", accounts: { from: "collector", to: "ml" }, amounts: { original: 6.25 } },
        { name: "shp_cross_docking", type: "shipping", accounts: { from: "collector", to: "ml" }, amounts: { original: 19.95 } },
      ],
    });
    const custosEnvio = anonimizarCustosEnvio(
      { gross_amount: 19.95, receiver: { cost: 19.95 }, senders: [{ user_id: 111, cost: 0 }] },
      "111"
    );
    const gravada = {
      pedidoExternoId: "2000000000000009",
      pacoteExternoId: null,
      dataVenda: "2026-11-10T15:00:00.000Z",
      status: "PAGA",
      logistica: "cross_docking",
      faturamentoBruto: 4990,
      valorEstornado: 0,
      tarifaVenda: 1224,
      freteVendedor: 1995,
      freteComprador: 1995,
      freteOrigem: "PAGAMENTO_CONFIRMADO",
      cmv: 2500,
      adsAtribuido: 0,
      margemHoje: 0,
      itens: [{ anuncioExternoId: "MLB1", quantidade: 1, precoUnitario: 4990, produtoId: "p", custoUnitario: 2500 }],
      cobrancas: [],
    };
    const esperado = calcularEsperado({ gravada, pedido, pagamento, custos: custosEnvio, erros: [] }, ["DE_19_A_78"], 0.06);
    const r = rodarPipeline(
      { chave: "sintetica", pedido, pagamento, custosEnvio, gravada, contexto: { aliquota: 0.06, pacote: null }, esperado },
      configDoGabarito(0.06)
    );
    expect(r.freteVendedor).toBe(0);
    expect(r.margemContribuicao).toBeGreaterThan(0);
    expect(r.imposto).toBe(esperado.imposto.valor);
    expect(r.margemContribuicao).toBe(esperado.margemContribuicao);
  });
});
