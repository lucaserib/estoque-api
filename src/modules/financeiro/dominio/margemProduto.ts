import type { AliquotaResolvida } from "./imposto";
import { montarMemoria, type MemoriaCalculo, type SeloMemoria } from "./memoria";

export type ConfiancaValor = "CONFIRMADO" | "ESTIMADO" | "FALTANDO";

export interface ParcelaDaMargem {
  valor: number | null;
  origem: string;
  confianca: ConfiancaValor;
}

export interface HistoricoDoAnuncio {
  vendas: number;
  unidades: number;
  tarifaPorUnidade: number;
  freteVendedorPorUnidade: number;
  freteCompradorPorUnidade: number;
  ultimaVendaEm: Date | null;
}

export interface CustoDoProduto {
  unitario: number | null;
  origem: string;
  embalagem: number;
  faltando: string | null;
}

export interface ContextoMargemAnuncio {
  anuncio: {
    mlItemId: string;
    preco: number;
    tarifa: number | null;
    frete: number | null;
    freteGratis: boolean;
    tipo: string | null;
  };
  historico: HistoricoDoAnuncio | null;
  custo: CustoDoProduto;
  imposto: { aliquota: AliquotaResolvida; notaIncluiFrete: boolean };
  adsPorUnidade: number | null;
}

export interface MargemDoAnuncio {
  mlItemId: string;
  tipo: string | null;
  preco: number;
  tarifa: ParcelaDaMargem;
  frete: ParcelaDaMargem;
  imposto: ParcelaDaMargem & { base: number; aliquota: number };
  custo: ParcelaDaMargem;
  ads: ParcelaDaMargem;
  margemAntesAds: number | null;
  margemAntesAdsPercentual: number | null;
  margemDepoisAds: number | null;
  margemDepoisAdsPercentual: number | null;
  roasEquilibrio: number | null;
  completo: boolean;
  faltando: string[];
  memoria: MemoriaCalculo | null;
  memoriaDepoisAds: MemoriaCalculo | null;
}

const SELO: Record<ConfiancaValor, SeloMemoria> = { CONFIRMADO: "confirmado", ESTIMADO: "estimado", FALTANDO: "faltando" };

function rotuloVendas(n: number): string {
  return `média das últimas ${n} ${n === 1 ? "venda" : "vendas"}`;
}

function parcelaTarifa(ctx: ContextoMargemAnuncio): ParcelaDaMargem {
  if (ctx.historico && ctx.historico.unidades > 0) {
    return { valor: ctx.historico.tarifaPorUnidade, origem: rotuloVendas(ctx.historico.vendas), confianca: "CONFIRMADO" };
  }
  if (ctx.anuncio.tarifa != null) return { valor: ctx.anuncio.tarifa, origem: "tarifa do anúncio no Mercado Livre", confianca: "ESTIMADO" };
  return { valor: null, origem: "sem tarifa sincronizada", confianca: "FALTANDO" };
}

function parcelaFrete(ctx: ContextoMargemAnuncio): ParcelaDaMargem {
  if (ctx.historico && ctx.historico.unidades > 0) {
    return { valor: ctx.historico.freteVendedorPorUnidade, origem: rotuloVendas(ctx.historico.vendas), confianca: "CONFIRMADO" };
  }
  if (!ctx.anuncio.freteGratis) return { valor: 0, origem: "pago pelo comprador", confianca: "ESTIMADO" };
  if (ctx.anuncio.frete != null) return { valor: ctx.anuncio.frete, origem: "cotação do frete grátis do anúncio", confianca: "ESTIMADO" };
  return { valor: null, origem: "sem cotação de frete", confianca: "FALTANDO" };
}

function percentual(valor: number | null, preco: number): number | null {
  if (valor == null || preco <= 0) return null;
  return valor / preco;
}

export function calcularMargemDoAnuncio(ctx: ContextoMargemAnuncio): MargemDoAnuncio {
  const preco = ctx.anuncio.preco;
  const tarifa = parcelaTarifa(ctx);
  const frete = parcelaFrete(ctx);
  const freteComprador = ctx.historico && ctx.historico.unidades > 0 ? ctx.historico.freteCompradorPorUnidade : 0;
  const base = preco + (ctx.imposto.notaIncluiFrete ? freteComprador : 0);
  const aliquota = ctx.imposto.aliquota;
  const imposto = {
    valor: Math.round(base * aliquota.aliquota),
    origem:
      aliquota.origem === "CONTADOR"
        ? `${(aliquota.aliquota * 100).toFixed(2)}% informado pelo contador`
        : `${(aliquota.aliquota * 100).toFixed(2)}% estimado`,
    confianca: (aliquota.estimada ? "ESTIMADO" : "CONFIRMADO") as ConfiancaValor,
    base,
    aliquota: aliquota.aliquota,
  };
  const custo: ParcelaDaMargem =
    ctx.custo.unitario == null
      ? { valor: null, origem: ctx.custo.faltando ?? "sem custo", confianca: "FALTANDO" }
      : {
          valor: ctx.custo.unitario,
          origem: ctx.custo.embalagem > 0 ? `${ctx.custo.origem} + embalagem` : ctx.custo.origem,
          confianca: "CONFIRMADO",
        };
  const ads: ParcelaDaMargem =
    ctx.adsPorUnidade == null
      ? { valor: 0, origem: "sem anúncio pago nos últimos 30 dias", confianca: "CONFIRMADO" }
      : { valor: ctx.adsPorUnidade, origem: "gasto com Mercado Ads por unidade, últimos 30 dias", confianca: "CONFIRMADO" };

  const faltando = [
    ...(tarifa.valor == null ? ["tarifa"] : []),
    ...(frete.valor == null ? ["frete"] : []),
    ...(custo.valor == null ? ["custo"] : []),
  ];
  const completo = faltando.length === 0;
  const margemAntesAds = completo
    ? preco - (tarifa.valor as number) - (frete.valor as number) - imposto.valor - (custo.valor as number)
    : null;
  const margemDepoisAds = margemAntesAds == null ? null : margemAntesAds - (ads.valor ?? 0);
  const margemAntesAdsPercentual = percentual(margemAntesAds, preco);
  const parcelasAntes = completo
    ? [
        { rotulo: "preço", valor: preco, sinal: 1 as const, fonte: "preço do anúncio", selo: "confirmado" as SeloMemoria },
        { rotulo: "tarifa", valor: tarifa.valor as number, sinal: -1 as const, fonte: tarifa.origem, selo: SELO[tarifa.confianca] },
        { rotulo: "frete", valor: frete.valor as number, sinal: -1 as const, fonte: frete.origem, selo: SELO[frete.confianca] },
        { rotulo: "imposto", valor: imposto.valor, sinal: -1 as const, fonte: imposto.origem, selo: SELO[imposto.confianca] },
        { rotulo: "custo", valor: custo.valor as number, sinal: -1 as const, fonte: custo.origem, selo: SELO[custo.confianca] },
      ]
    : null;
  const memoria = parcelasAntes ? montarMemoria("Margem por venda antes de ads", parcelasAntes) : null;
  const memoriaDepoisAds =
    parcelasAntes && ads.valor
      ? montarMemoria("Margem por venda depois de ads", [
          ...parcelasAntes,
          { rotulo: "anúncios", valor: ads.valor, sinal: -1, fonte: ads.origem, selo: SELO[ads.confianca] },
        ])
      : null;

  return {
    mlItemId: ctx.anuncio.mlItemId,
    tipo: ctx.anuncio.tipo,
    preco,
    tarifa,
    frete,
    imposto,
    custo,
    ads,
    margemAntesAds,
    margemAntesAdsPercentual,
    margemDepoisAds,
    margemDepoisAdsPercentual: percentual(margemDepoisAds, preco),
    roasEquilibrio: margemAntesAdsPercentual != null && margemAntesAdsPercentual > 0 ? 1 / margemAntesAdsPercentual : null,
    completo,
    faltando,
    memoria,
    memoriaDepoisAds,
  };
}

export interface ComponenteParaCusto {
  quantidade: number;
  custoMedio: number | null;
  nome?: string;
}

export interface ProdutoParaCusto {
  isKit: boolean;
  custoMedio: number | null;
  custoOrigem: string | null;
  custoEmbalagem: number | null;
  componentes: ComponenteParaCusto[];
}

const ROTULO_ORIGEM_CUSTO: Record<string, string> = {
  MANUAL: "custo informado por você",
  PLANILHA: "custo da planilha",
  PEDIDO_COMPRA: "média das compras",
  BLING_FORNECEDOR: "preço do fornecedor no Bling",
  BLING_PRODUTO: "custo do produto no Bling",
};

export function custoDoProduto(produto: ProdutoParaCusto): CustoDoProduto {
  const embalagem = produto.custoEmbalagem ?? 0;
  if (produto.isKit) {
    if (produto.componentes.length === 0) return { unitario: null, origem: "kit", embalagem, faltando: "kit sem componentes" };
    const semCusto = produto.componentes.find((c) => c.custoMedio == null);
    if (semCusto) {
      return { unitario: null, origem: "kit", embalagem, faltando: `componente sem custo${semCusto.nome ? `: ${semCusto.nome}` : ""}` };
    }
    const soma = produto.componentes.reduce((s, c) => s + (c.custoMedio as number) * c.quantidade, 0);
    return { unitario: soma + embalagem, origem: "soma dos componentes × quantidade", embalagem, faltando: null };
  }
  if (produto.custoMedio == null) return { unitario: null, origem: "sem custo", embalagem, faltando: "sem custo" };
  return {
    unitario: produto.custoMedio + embalagem,
    origem: ROTULO_ORIGEM_CUSTO[produto.custoOrigem ?? ""] ?? "custo médio",
    embalagem,
    faltando: null,
  };
}

export function memoriaDoCusto(produto: ProdutoParaCusto): MemoriaCalculo | null {
  const custo = custoDoProduto(produto);
  if (custo.unitario == null) return null;
  const parcelas = produto.isKit
    ? produto.componentes.map((c) => ({
        rotulo: `${c.quantidade}× ${c.nome ?? "componente"}`,
        valor: (c.custoMedio as number) * c.quantidade,
        sinal: 1 as const,
        fonte: "custo médio do componente × quantidade no kit",
        selo: "confirmado" as SeloMemoria,
      }))
    : [{ rotulo: "custo médio", valor: produto.custoMedio as number, sinal: 1 as const, fonte: custo.origem, selo: "confirmado" as SeloMemoria }];
  if (custo.embalagem > 0) {
    parcelas.push({ rotulo: "embalagem", valor: custo.embalagem, sinal: 1, fonte: "custo de embalagem do produto", selo: "confirmado" });
  }
  return montarMemoria("Custo por unidade", parcelas);
}
