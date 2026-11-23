import { describe, expect, it } from "vitest";
import { ModoFaturamento, RegimeTributario, type StatusVendaCanal } from "@prisma/client";
import { calcularVenda, type ConfigRelatorio, type VendaParaCalculo } from "../../relatorios/motor";
import { calcularMargemDoAnuncio } from "../margemProduto";
import { somaConfere, textoDaMemoria } from "../memoria";

function venda(parcial: Partial<VendaParaCalculo> = {}): VendaParaCalculo {
  return {
    id: "v",
    pedidoExternoId: "1",
    dataVenda: new Date("2026-11-10T15:00:00Z"),
    status: "PAGA",
    logistica: "cross_docking",
    faturamentoBruto: 7990,
    valorEstornado: 0,
    descontoVendedor: 0,
    tarifaVenda: 1039,
    outrasTarifasMl: 0,
    freteVendedor: 0,
    freteComprador: 1995,
    freteOrigemComprador: "CUSTOS_ENVIO",
    subsidioFreteMl: 0,
    adsAtribuido: 0,
    cmv: 5632,
    outrosCustos: 0,
    valorLiquidoReceber: null,
    retencaoDividas: 0,
    dataLiberacao: null,
    enriquecidoEm: new Date("2026-11-10T15:00:00Z"),
    freteOrigem: "CUSTO_ENVIO_CANAL",
    faltando: [],
    itens: [{ produtoId: "p", quantidade: 1, precoUnitario: 7990, custoUnitario: 5632, descontoCusteadoMl: 0 }],
    ...parcial,
  };
}

function config(parcial: Partial<ConfigRelatorio> = {}): ConfigRelatorio {
  return {
    aliquotaImposto: 0.06,
    modoFaturamento: ModoFaturamento.PRODUTOS,
    regimeTributario: RegimeTributario.SIMPLES,
    usarImpostoEstimado: true,
    notaIncluiFrete: false,
    aliquotas: { padrao: 0.06, porCompetencia: { "2026-11": { aliquota: 0.06, origem: "CONTADOR" } } },
    ...parcial,
  };
}

describe("memória do cálculo da venda", () => {
  it("o exemplo do plano: lucro = venda − tarifa − frete pago pelo comprador − imposto do contador − custo", () => {
    const r = calcularVenda(venda(), config());
    expect(r.memoria.valor).toBe(r.margemContribuicao);
    expect(r.memoria.valor).toBe(7990 - 1039 - 0 - 479 - 5632);
    const texto = textoDaMemoria(r.memoria);
    expect(texto).toContain("79,90 venda");
    expect(texto).toContain("0,00 frete (pago pelo comprador)");
    expect(texto).toContain("4,79 imposto (6,00%, informado pelo contador para 11/2026)");
    expect(r.memoria.selo).toBe("confirmado");
  });

  it.each([
    ["produtos", config()],
    ["produtos + frete do comprador", config({ modoFaturamento: ModoFaturamento.PRODUTOS_E_FRETE_COMPRADOR, notaIncluiFrete: true })],
    ["produtos − frete", config({ modoFaturamento: ModoFaturamento.PRODUTOS_MENOS_FRETE })],
    ["produtos + frete total", config({ modoFaturamento: ModoFaturamento.PRODUTOS_E_FRETE_TOTAL })],
    ["sem alíquota do mês", config({ aliquotas: { padrao: 0.04, porCompetencia: {} } })],
  ])("a soma das parcelas é exatamente o lucro (%s)", (_nome, cfg) => {
    for (const v of [
      venda(),
      venda({ freteVendedor: 2245, freteComprador: 0, adsAtribuido: 300, outrasTarifasMl: 625 }),
      venda({ status: "CANCELADA" as StatusVendaCanal }),
      venda({ status: "DEVOLVIDA_PARCIAL" as StatusVendaCanal, valorEstornado: 2000 }),
      venda({ cmv: null, enriquecidoEm: null, freteVendedor: null }),
    ]) {
      const r = calcularVenda(v, cfg);
      expect(somaConfere(r.memoria)).toBe(true);
      expect(r.memoria.valor).toBe(r.margemContribuicao);
    }
  });

  it("sem custo e sem frete o selo é faltando", () => {
    expect(calcularVenda(venda({ cmv: null, freteVendedor: null }), config()).memoria.selo).toBe("faltando");
  });
});

describe("memória da margem do anúncio", () => {
  it("antes e depois de ads somam exatamente a margem mostrada", () => {
    const m = calcularMargemDoAnuncio({
      anuncio: { mlItemId: "MLB1", preco: 7990, tarifa: 959, frete: 2245, freteGratis: true, tipo: null },
      historico: null,
      custo: { unitario: 3000, origem: "média das compras", embalagem: 0, faltando: null },
      imposto: { aliquota: { aliquota: 0.06, origem: "CONTADOR", competencia: "2026-11", competenciaFonte: "2026-11", estimada: false }, notaIncluiFrete: true },
      adsPorUnidade: 400,
    });
    expect(m.memoria?.valor).toBe(m.margemAntesAds);
    expect(m.memoriaDepoisAds?.valor).toBe(m.margemDepoisAds);
    expect(somaConfere(m.memoria!)).toBe(true);
    expect(m.memoria?.selo).toBe("estimado");
  });
});
