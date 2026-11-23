import { StatusVendaCanal } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { competenciaDe, resolverAliquota } from "./dominio/imposto";
import {
  calcularMargemDoAnuncio,
  custoDoProduto,
  type HistoricoDoAnuncio,
  type MargemDoAnuncio,
} from "./dominio/margemProduto";
import { obterConfigRelatorio, tabelaDaConfig } from "./relatorios/motor";

export const VENDAS_PARA_MEDIA = 30;
const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_HISTORICO_DIAS = 180;
const JANELA_ADS_DIAS = 30;
const STATUS_VALIDOS: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];

export interface MargemDoAnuncioComStatus extends MargemDoAnuncio {
  produtoId: string;
  mlStatus: string;
  vendasNaMedia: number;
}

export interface MargensDaConta {
  porProduto: Map<string, MargemDoAnuncioComStatus[]>;
  porAnuncio: Map<string, MargemDoAnuncioComStatus>;
}

interface ItemHistorico {
  quantidade: number;
  tarifaVenda: number;
  freteRateado: number | null;
  precoUnitario: number;
  venda: { dataVenda: Date; faturamentoBruto: number; freteComprador: number; outrasTarifasMl: number };
}

function parteDaVenda(valor: number, item: ItemHistorico): number {
  const total = item.venda.faturamentoBruto;
  if (total <= 0) return 0;
  return (valor * item.precoUnitario * item.quantidade) / total;
}

export function historicoDosItens(itens: ItemHistorico[]): HistoricoDoAnuncio | null {
  const usados = itens.filter((i) => i.freteRateado != null && i.quantidade > 0).slice(0, VENDAS_PARA_MEDIA);
  if (usados.length === 0) return null;
  let unidades = 0;
  let tarifa = 0;
  let freteVendedor = 0;
  let freteComprador = 0;
  for (const item of usados) {
    unidades += item.quantidade;
    tarifa += item.tarifaVenda + parteDaVenda(item.venda.outrasTarifasMl, item);
    freteVendedor += item.freteRateado as number;
    freteComprador += parteDaVenda(item.venda.freteComprador, item);
  }
  return {
    vendas: usados.length,
    unidades,
    tarifaPorUnidade: Math.round(tarifa / unidades),
    freteVendedorPorUnidade: Math.round(freteVendedor / unidades),
    freteCompradorPorUnidade: Math.round(freteComprador / unidades),
    ultimaVendaEm: usados[0].venda.dataVenda,
  };
}

export async function calcularMargensDosAnuncios(
  contaId: string,
  opcoes: { produtoIds?: string[]; agora?: Date } = {}
): Promise<MargensDaConta> {
  const agora = opcoes.agora ?? new Date();
  const config = await obterConfigRelatorio(contaId);
  const aliquota = resolverAliquota(competenciaDe(agora), tabelaDaConfig(config));

  const produtos = await prisma.produto.findMany({
    where: {
      userId: contaId,
      ...(opcoes.produtoIds ? { id: { in: opcoes.produtoIds } } : {}),
      ProdutoMercadoLivre: { some: {} },
    },
    select: {
      id: true,
      isKit: true,
      custoMedio: true,
      custoOrigem: true,
      custoEmbalagem: true,
      componentes: { select: { quantidade: true, produto: { select: { custoMedio: true, nome: true } } } },
      ProdutoMercadoLivre: {
        select: {
          mlItemId: true,
          mlStatus: true,
          mlPrice: true,
          mlTarifaVenda: true,
          mlCustoFrete: true,
          mlFreeShipping: true,
          mlListingType: true,
        },
      },
    },
  });

  const anuncios = [...new Set(produtos.flatMap((p) => p.ProdutoMercadoLivre.map((a) => a.mlItemId)))];
  const porProduto = new Map<string, MargemDoAnuncioComStatus[]>();
  const porAnuncio = new Map<string, MargemDoAnuncioComStatus>();
  if (anuncios.length === 0) return { porProduto, porAnuncio };

  const [itens, gastos] = await Promise.all([
    prisma.vendaCanalItem.findMany({
      where: {
        anuncioExternoId: { in: anuncios },
        venda: {
          userId: contaId,
          status: { in: STATUS_VALIDOS },
          enriquecidoEm: { not: null },
          dataVenda: { gte: new Date(agora.getTime() - JANELA_HISTORICO_DIAS * DIA_MS) },
        },
      },
      select: {
        anuncioExternoId: true,
        quantidade: true,
        tarifaVenda: true,
        freteRateado: true,
        precoUnitario: true,
        venda: { select: { dataVenda: true, faturamentoBruto: true, freteComprador: true, outrasTarifasMl: true } },
      },
      orderBy: { venda: { dataVenda: "desc" } },
      take: 20_000,
    }),
    prisma.gastoAdsCanal.groupBy({
      by: ["anuncioExternoId"],
      where: { userId: contaId, anuncioExternoId: { in: anuncios }, dia: { gte: new Date(agora.getTime() - JANELA_ADS_DIAS * DIA_MS) } },
      _sum: { custo: true },
    }),
  ]);

  const itensPorAnuncio = new Map<string, ItemHistorico[]>();
  const unidades30Dias = new Map<string, number>();
  const limiteAds = agora.getTime() - JANELA_ADS_DIAS * DIA_MS;
  for (const item of itens) {
    const lista = itensPorAnuncio.get(item.anuncioExternoId) ?? [];
    lista.push(item);
    itensPorAnuncio.set(item.anuncioExternoId, lista);
    if (item.venda.dataVenda.getTime() >= limiteAds) {
      unidades30Dias.set(item.anuncioExternoId, (unidades30Dias.get(item.anuncioExternoId) ?? 0) + item.quantidade);
    }
  }
  const gastoPorAnuncio = new Map(gastos.map((g) => [g.anuncioExternoId ?? "", g._sum.custo ?? 0]));

  for (const produto of produtos) {
    const custo = custoDoProduto({
      isKit: produto.isKit,
      custoMedio: produto.custoMedio,
      custoOrigem: produto.custoOrigem,
      custoEmbalagem: produto.custoEmbalagem,
      componentes: produto.componentes.map((c) => ({ quantidade: c.quantidade, custoMedio: c.produto.custoMedio, nome: c.produto.nome })),
    });
    const margens = produto.ProdutoMercadoLivre.map((anuncio) => {
      const historico = historicoDosItens(itensPorAnuncio.get(anuncio.mlItemId) ?? []);
      const gasto = gastoPorAnuncio.get(anuncio.mlItemId) ?? 0;
      const unidades = unidades30Dias.get(anuncio.mlItemId) ?? 0;
      const margem = calcularMargemDoAnuncio({
        anuncio: {
          mlItemId: anuncio.mlItemId,
          preco: anuncio.mlPrice,
          tarifa: anuncio.mlTarifaVenda,
          frete: anuncio.mlCustoFrete,
          freteGratis: anuncio.mlFreeShipping,
          tipo: anuncio.mlListingType,
        },
        historico,
        custo,
        imposto: { aliquota, notaIncluiFrete: config.notaIncluiFrete ?? true },
        adsPorUnidade: gasto > 0 && unidades > 0 ? Math.round(gasto / unidades) : null,
      });
      const completa: MargemDoAnuncioComStatus = {
        ...margem,
        produtoId: produto.id,
        mlStatus: anuncio.mlStatus,
        vendasNaMedia: historico?.vendas ?? 0,
      };
      porAnuncio.set(anuncio.mlItemId, completa);
      return completa;
    });
    porProduto.set(produto.id, margens);
  }

  return { porProduto, porAnuncio };
}

export function margemNegativaAtiva(margens: MargemDoAnuncioComStatus[] | undefined): MargemDoAnuncioComStatus[] {
  return (margens ?? []).filter((m) => m.mlStatus === "active" && m.completo && m.margemAntesAds != null && m.margemAntesAds < 0);
}
