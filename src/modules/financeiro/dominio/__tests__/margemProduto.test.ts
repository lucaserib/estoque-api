import { describe, expect, it } from "vitest";
import { ModoFaturamento, RegimeTributario } from "@prisma/client";
import { calcularMargemDoAnuncio, custoDoProduto, type ContextoMargemAnuncio } from "../margemProduto";
import { historicoDosItens } from "../../margemAnuncios";
import { calcularVenda, type VendaParaCalculo } from "../../relatorios/motor";

const ALIQUOTA = { aliquota: 0.06, origem: "CONTADOR" as const, competencia: "2026-11", competenciaFonte: "2026-11", estimada: false };

function contexto(parcial: Partial<ContextoMargemAnuncio> = {}): ContextoMargemAnuncio {
  return {
    anuncio: { mlItemId: "MLB1", preco: 7990, tarifa: 959, frete: 2245, freteGratis: true, tipo: "gold_special" },
    historico: null,
    custo: { unitario: 3000, origem: "média das compras", embalagem: 0, faltando: null },
    imposto: { aliquota: ALIQUOTA, notaIncluiFrete: true },
    adsPorUnidade: null,
    ...parcial,
  };
}

describe("custo do produto", () => {
  it("kit soma componente × quantidade e a embalagem", () => {
    const custo = custoDoProduto({
      isKit: true,
      custoMedio: null,
      custoOrigem: null,
      custoEmbalagem: 150,
      componentes: [
        { quantidade: 3, custoMedio: 1000 },
        { quantidade: 1, custoMedio: 250 },
      ],
    });
    expect(custo.unitario).toBe(3 * 1000 + 250 + 150);
  });

  it("kit com componente sem custo fica sem custo, nunca parcial", () => {
    const custo = custoDoProduto({ isKit: true, custoMedio: null, custoOrigem: null, custoEmbalagem: 0, componentes: [{ quantidade: 2, custoMedio: null, nome: "Tampa" }] });
    expect(custo).toMatchObject({ unitario: null, faltando: "componente sem custo: Tampa" });
  });
});

describe("margem do anúncio", () => {
  it("anúncio sem venda usa tarifa e cotação do anúncio, marcadas como estimadas", () => {
    const m = calcularMargemDoAnuncio(contexto());
    expect(m.tarifa.confianca).toBe("ESTIMADO");
    expect(m.frete).toMatchObject({ valor: 2245, confianca: "ESTIMADO" });
    expect(m.margemAntesAds).toBe(7990 - 959 - 2245 - Math.round(7990 * 0.06) - 3000);
  });

  it("anúncio sem frete grátis: o comprador paga e o frete do vendedor é zero", () => {
    const m = calcularMargemDoAnuncio(contexto({ anuncio: { mlItemId: "MLB2", preco: 4990, tarifa: 600, frete: null, freteGratis: false, tipo: null } }));
    expect(m.frete).toMatchObject({ valor: 0, origem: "pago pelo comprador" });
    expect(m.completo).toBe(true);
  });

  it("com vendas usa as médias reais, imposto sobre preço + frete do comprador e ads separado", () => {
    const m = calcularMargemDoAnuncio(
      contexto({
        anuncio: { mlItemId: "MLB2", preco: 4990, tarifa: 600, frete: 1500, freteGratis: false, tipo: null },
        historico: { vendas: 12, unidades: 12, tarifaPorUnidade: 1224, freteVendedorPorUnidade: 0, freteCompradorPorUnidade: 1995, ultimaVendaEm: null },
        adsPorUnidade: 300,
      })
    );
    expect(m.tarifa).toMatchObject({ valor: 1224, confianca: "CONFIRMADO", origem: "média das últimas 12 vendas" });
    expect(m.imposto).toMatchObject({ base: 4990 + 1995, valor: Math.round(6985 * 0.06) });
    expect(m.margemAntesAds).toBe(4990 - 1224 - 0 - 419 - 3000);
    expect(m.margemDepoisAds).toBe((m.margemAntesAds ?? 0) - 300);
    expect(m.roasEquilibrio).toBeCloseTo(1 / ((m.margemAntesAds ?? 0) / 4990), 6);
  });

  it("sem custo a margem fica faltando, nunca zero", () => {
    const m = calcularMargemDoAnuncio(contexto({ custo: { unitario: null, origem: "sem custo", embalagem: 0, faltando: "sem custo" } }));
    expect(m).toMatchObject({ completo: false, margemAntesAds: null, faltando: ["custo"] });
  });

  it("dois anúncios do mesmo produto têm margens próprias", () => {
    const classico = calcularMargemDoAnuncio(contexto({ anuncio: { mlItemId: "C", preco: 7990, tarifa: 959, frete: 2245, freteGratis: true, tipo: "gold_special" } }));
    const premium = calcularMargemDoAnuncio(contexto({ anuncio: { mlItemId: "P", preco: 8490, tarifa: 1443, frete: 2245, freteGratis: true, tipo: "gold_pro" } }));
    expect(classico.margemAntesAds).not.toBe(premium.margemAntesAds);
  });
});

describe("coerência entre a margem do anúncio e a margem da venda no motor", () => {
  it("com uma venda só no histórico, a margem unitária do anúncio é a margem da venda; com mais vendas a diferença é só a da média", () => {
    const venda: VendaParaCalculo = {
      id: "v1",
      pedidoExternoId: "1",
      dataVenda: new Date("2026-11-10T15:00:00Z"),
      status: "PAGA",
      logistica: "cross_docking",
      faturamentoBruto: 4990,
      valorEstornado: 0,
      descontoVendedor: 0,
      tarifaVenda: 1224,
      outrasTarifasMl: 0,
      freteVendedor: 0,
      freteComprador: 1995,
      freteOrigemComprador: "CUSTOS_ENVIO",
      subsidioFreteMl: 0,
      adsAtribuido: 0,
      cmv: 3000,
      outrosCustos: 0,
      valorLiquidoReceber: null,
      retencaoDividas: 0,
      dataLiberacao: null,
      enriquecidoEm: new Date("2026-11-10T15:00:00Z"),
      freteOrigem: "CUSTO_ENVIO_CANAL",
      faltando: [],
      itens: [{ produtoId: "p", quantidade: 1, precoUnitario: 4990, custoUnitario: 3000, descontoCusteadoMl: 0 }],
    };
    const motor = calcularVenda(venda, {
      aliquotaImposto: 0.06,
      modoFaturamento: ModoFaturamento.PRODUTOS,
      regimeTributario: RegimeTributario.SIMPLES,
      usarImpostoEstimado: true,
      notaIncluiFrete: true,
      aliquotas: { padrao: 0.06, porCompetencia: { "2026-11": { aliquota: 0.06, origem: "CONTADOR" } } },
    });
    const historico = historicoDosItens([
      {
        quantidade: 1,
        tarifaVenda: 1224,
        freteRateado: 0,
        precoUnitario: 4990,
        venda: { dataVenda: venda.dataVenda, faturamentoBruto: 4990, freteComprador: 1995, outrasTarifasMl: 0 },
      },
    ]);
    const anuncio = calcularMargemDoAnuncio(
      contexto({ anuncio: { mlItemId: "MLB2", preco: 4990, tarifa: 600, frete: 1500, freteGratis: false, tipo: null }, historico })
    );
    expect(anuncio.margemAntesAds).toBe(motor.margemContribuicao);
  });
});
