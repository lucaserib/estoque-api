import Fuse from "fuse.js";
import { Prisma, type RegimeTributario } from "@prisma/client";
import { normalizarTexto } from "@/modules/catalogo/listaProdutos";
import { prisma } from "@/lib/prisma";
import { createCacheKey, withCache } from "@/lib/cache";
import { calcularTodasPendencias } from "@/services/pendenciasService";
import { calcularMargensDosAnuncios, margemNegativaAtiva } from "@/modules/financeiro/margemAnuncios";
import { calcularEstadosDaConta, estaVivo } from "@/modules/catalogo/cicloDeVida";
import { lerMemoriaDaLoja, type MemoriaDaLoja } from "./memoriaLoja";
import { competenciaDe } from "@/modules/financeiro/dominio/imposto";
import { calcularEtapas, type EtapaOnboarding } from "@/modules/onboarding/etapas";
import { sugerirVinculos, type ConfiancaSugestao } from "@/modules/catalogo/sugestoes";
import type { ContextoAgente } from "./tipos";

export interface FornecedorDoProduto {
  vinculoId: number;
  fornecedorId: string;
  nome: string;
  principal: boolean;
  prazoEntregaDias: number | null;
  precoUnitario: number | null;
}

export interface ProdutoFila {
  id: string;
  nome: string;
  sku: string;
  isKit: boolean;
  marca: string | null;
  categoria: string | null;
  custoMedio: number | null;
  precoVenda: number | null;
  ean: string | null;
  pendencias: string[];
  fornecedores: FornecedorDoProduto[];
  anuncio: { preco: number; tarifa: number | null; frete: number | null; titulo: string } | null;
  margemNegativa: { valor: number; mlItemId: string; percentual: number | null } | null;
  vendas30d: number;
  faturamento30d: number;
  faturamento90d: number;
  ultimoCustoCompra: number | null;
}

export interface AnuncioSemProduto {
  anuncioId: string;
  mlItemId: string;
  titulo: string;
  sku: string | null;
  preco: number;
  vendas90d: number;
  sugestoes: Array<{ produtoId: string; nome: string; sku: string; confianca: ConfiancaSugestao; motivo: string; unidades: number }>;
}

export interface ItemNfePendenteFila {
  id: string;
  fornecedorId: string;
  fornecedorNome: string;
  descricao: string;
  codigoNoFornecedor: string | null;
  ean: string | null;
  custoUnitarioCentavos: number;
  multiplicador: number;
  sugestoes: Array<{ produtoId: string; nome: string; sku: string }>;
}

export interface DadosFila {
  contexto: ContextoAgente;
  agora: Date;
  produtos: ProdutoFila[];
  maiorFaturamento: number;
  anunciosSemProduto: AnuncioSemProduto[];
  etapas: EtapaOnboarding[];
  configuracao: {
    aliquotaImposto: number;
    regimeTributario: RegimeTributario;
    avgDeliveryDaysPadrao: number;
    metaFaturamentoMensal: number | null;
    temConfiguracao: boolean;
    aliquotaDoMes: number | null;
    competencia: string;
  };
  fornecedoresMaisUsados: Array<{ id: string; nome: string; produtos: number }>;
  despesasFixas: number;
  itensNfePendentes: ItemNfePendenteFila[];
  faturamento30dTotal: number;
  memoriaLoja: MemoriaDaLoja;
}

const DIA_MS = 24 * 60 * 60 * 1000;

interface LinhaVenda {
  produtoId: string;
  quantidade30: bigint | number | null;
  faturamento30: bigint | number | null;
  faturamento90: bigint | number | null;
}

async function vendasPorProduto(contaId: string, agora: Date) {
  const desde90 = new Date(agora.getTime() - 90 * DIA_MS);
  const desde30 = new Date(agora.getTime() - 30 * DIA_MS);
  const linhas = await prisma.$queryRaw<LinhaVenda[]>(Prisma.sql`
    SELECT i."produtoId" AS "produtoId",
           SUM(CASE WHEN v."dataVenda" >= ${desde30} THEN i."quantidade" ELSE 0 END) AS "quantidade30",
           SUM(CASE WHEN v."dataVenda" >= ${desde30} THEN i."quantidade" * i."precoUnitario" ELSE 0 END) AS "faturamento30",
           SUM(i."quantidade" * i."precoUnitario") AS "faturamento90"
      FROM "vendas_canal_itens" i
      JOIN "vendas_canal" v ON v."id" = i."vendaId"
     WHERE v."userId" = ${contaId}
       AND v."dataVenda" >= ${desde90}
       AND v."status" IN ('PAGA', 'DEVOLVIDA_PARCIAL', 'EM_MEDIACAO')
       AND i."produtoId" IS NOT NULL
     GROUP BY i."produtoId"
  `);
  return new Map(
    linhas.map((l) => [
      l.produtoId,
      { quantidade30: Number(l.quantidade30 ?? 0), faturamento30: Number(l.faturamento30 ?? 0), faturamento90: Number(l.faturamento90 ?? 0) },
    ])
  );
}

export async function carregarDadosFila(contexto: ContextoAgente, agora: Date = new Date()): Promise<DadosFila> {
  const contaId = contexto.contaId;
  const [pendencias, produtosTodos, vendas, compras, anuncios, sugestoes, resultadoEtapas, configuracao, usados, despesasFixas, itensNfe, margens, estados, memoriaLoja, aliquotaDoMes] =
    await Promise.all([
      withCache(createCacheKey("pendencias", contaId), () => calcularTodasPendencias(contaId), "pendencias"),
      prisma.produto.findMany({
        where: { userId: contaId, ativo: true },
        select: {
          id: true,
          nome: true,
          sku: true,
          isKit: true,
          marca: true,
          categoria: true,
          custoMedio: true,
          precoVenda: true,
          ean: true,
          componentes: { select: { produtoId: true, quantidade: true } },
          fornecedores: {
            select: {
              id: true,
              fornecedorId: true,
              principal: true,
              prazoEntregaDias: true,
              precoUnitario: true,
              fornecedor: { select: { nome: true } },
            },
          },
          ProdutoMercadoLivre: {
            where: { mlStatus: "active" },
            take: 1,
            orderBy: { mlSold90Days: { sort: "desc", nulls: "last" } },
            select: { mlPrice: true, mlTarifaVenda: true, mlCustoFrete: true, mlTitle: true },
          },
        },
      }),
      vendasPorProduto(contaId, agora),
      prisma.pedidoProduto.findMany({
        where: { produto: { userId: contaId }, pedido: { userId: contaId, status: "confirmado" } },
        orderBy: { pedido: { dataConclusao: { sort: "desc", nulls: "last" } } },
        distinct: ["produtoId"],
        select: { produtoId: true, custo: true },
      }),
      prisma.produtoMercadoLivre.findMany({
        where: { mercadoLivreAccount: { userId: contaId }, produtoId: null, mlStatus: { in: ["active", "paused"] } },
        select: { id: true, mlItemId: true, mlTitle: true, mlSellerSku: true, mlSold90Days: true, mlPrice: true },
        orderBy: { mlSold90Days: { sort: "desc", nulls: "last" } },
        take: 200,
      }),
      sugerirVinculos(contaId),
      calcularEtapas(contaId).catch(() => ({ etapas: [] as EtapaOnboarding[] })),
      prisma.configuracaoGeral.findUnique({
        where: { userId: contaId },
        select: { aliquotaImposto: true, regimeTributario: true, avgDeliveryDaysPadrao: true, metaFaturamentoMensal: true },
      }),
      prisma.produtoFornecedor.groupBy({
        by: ["fornecedorId"],
        where: { produto: { userId: contaId } },
        _count: { _all: true },
        orderBy: { _count: { fornecedorId: "desc" } },
        take: 20,
      }),
      prisma.recorrenciaFinanceira.count({ where: { userId: contaId, ativo: true } }),
      prisma.itemNfePendente.findMany({
        where: { contaId, resolvidoEm: null },
        orderBy: { createdAt: "asc" },
        take: 50,
      }),
      calcularMargensDosAnuncios(contaId),
      calcularEstadosDaConta(contaId, agora).catch(() => null),
      lerMemoriaDaLoja(contaId),
      prisma.aliquotaMensal
        .findUnique({ where: { userId_competencia: { userId: contaId, competencia: competenciaDe(agora) } }, select: { aliquota: true } })
        .catch(() => null),
    ]);
  const produtos = estados ? produtosTodos.filter((p) => estaVivo(estados.get(p.id)?.estado)) : produtosTodos;

  const nomesUsados = await prisma.fornecedor.findMany({
    where: { userId: contaId, id: { in: [...new Set([...usados.map((u) => u.fornecedorId), ...itensNfe.map((i) => i.fornecedorId)])] } },
    select: { id: true, nome: true },
  });
  const nomePorFornecedor = new Map(nomesUsados.map((f) => [f.id, f.nome]));

  const codigosPorProduto = new Map(pendencias.map((p) => [p.produtoId, p.pendencias.map((x) => x.codigo)]));
  const custoCompraPorProduto = new Map(compras.map((c) => [c.produtoId, c.custo]));

  const vendasExplodidas = new Map<string, { quantidade30: number; faturamento30: number; faturamento90: number }>();
  const somar = (produtoId: string, quantidade30: number, faturamento90: number, faturamento30 = 0) => {
    const atual = vendasExplodidas.get(produtoId) ?? { quantidade30: 0, faturamento30: 0, faturamento90: 0 };
    vendasExplodidas.set(produtoId, {
      quantidade30: atual.quantidade30 + quantidade30,
      faturamento30: atual.faturamento30 + faturamento30,
      faturamento90: atual.faturamento90 + faturamento90,
    });
  };
  const porId = new Map(produtos.map((p) => [p.id, p]));
  for (const [produtoId, venda] of vendas) {
    const produto = porId.get(produtoId);
    somar(produtoId, venda.quantidade30, venda.faturamento90, venda.faturamento30);
    if (produto?.isKit) {
      for (const componente of produto.componentes) {
        somar(componente.produtoId, venda.quantidade30 * componente.quantidade, venda.faturamento90, venda.faturamento30);
      }
    }
  }

  const produtosFila: ProdutoFila[] = produtos.map((p) => {
    const venda = vendasExplodidas.get(p.id) ?? { quantidade30: 0, faturamento30: 0, faturamento90: 0 };
    const anuncio = p.ProdutoMercadoLivre[0];
    return {
      id: p.id,
      nome: p.nome,
      sku: p.sku,
      isKit: p.isKit,
      marca: p.marca,
      categoria: p.categoria,
      custoMedio: p.custoMedio,
      precoVenda: p.precoVenda,
      ean: p.ean == null ? null : p.ean.toString(),
      pendencias: codigosPorProduto.get(p.id) ?? [],
      fornecedores: p.fornecedores.map((f) => ({
        vinculoId: f.id,
        fornecedorId: f.fornecedorId,
        nome: f.fornecedor.nome,
        principal: f.principal,
        prazoEntregaDias: f.prazoEntregaDias,
        precoUnitario: f.precoUnitario,
      })),
      anuncio: anuncio
        ? { preco: anuncio.mlPrice, tarifa: anuncio.mlTarifaVenda, frete: anuncio.mlCustoFrete, titulo: anuncio.mlTitle }
        : null,
      margemNegativa: (() => {
        const pior = margemNegativaAtiva(margens.porProduto.get(p.id)).sort(
          (a, b) => (a.margemAntesAds ?? 0) - (b.margemAntesAds ?? 0)
        )[0];
        return pior ? { valor: pior.margemAntesAds as number, mlItemId: pior.mlItemId, percentual: pior.margemAntesAdsPercentual } : null;
      })(),
      vendas30d: venda.quantidade30,
      faturamento30d: venda.faturamento30,
      faturamento90d: venda.faturamento90,
      ultimoCustoCompra: custoCompraPorProduto.get(p.id) ?? null,
    };
  });

  const sugestoesPorAnuncio = new Map<string, AnuncioSemProduto["sugestoes"]>();
  for (const s of sugestoes) {
    const lista = sugestoesPorAnuncio.get(s.anuncioId) ?? [];
    lista.push({ produtoId: s.produtoId, nome: s.produtoNome, sku: s.produtoSku, confianca: s.confianca, motivo: s.motivo, unidades: s.unidadesSugeridas });
    sugestoesPorAnuncio.set(s.anuncioId, lista);
  }

  const buscaProdutos = new Fuse(
    produtos.filter((p) => !p.isKit).map((p) => ({ id: p.id, nome: p.nome, sku: p.sku, normal: normalizarTexto(p.nome) })),
    { keys: ["normal"], includeScore: true, threshold: 0.6, ignoreLocation: true }
  );
  const itensNfePendentes: ItemNfePendenteFila[] = itensNfe.map((item) => ({
    id: item.id,
    fornecedorId: item.fornecedorId,
    fornecedorNome: nomePorFornecedor.get(item.fornecedorId) ?? "fornecedor",
    descricao: item.descricao,
    codigoNoFornecedor: item.codigoNoFornecedor,
    ean: item.ean,
    custoUnitarioCentavos: item.custoUnitarioCentavos,
    multiplicador: item.multiplicador,
    sugestoes: buscaProdutos
      .search(normalizarTexto(item.descricao))
      .filter((r) => (r.score ?? 1) <= 0.5)
      .slice(0, 3)
      .map((r) => ({ produtoId: r.item.id, nome: r.item.nome, sku: r.item.sku })),
  }));

  return {
    contexto,
    agora,
    produtos: produtosFila,
    maiorFaturamento: Math.max(0, ...produtosFila.map((p) => p.faturamento90d)),
    anunciosSemProduto: anuncios.map((a) => ({
      anuncioId: a.id,
      mlItemId: a.mlItemId,
      titulo: a.mlTitle,
      sku: a.mlSellerSku,
      preco: a.mlPrice,
      vendas90d: a.mlSold90Days ?? 0,
      sugestoes: sugestoesPorAnuncio.get(a.id) ?? [],
    })),
    etapas: resultadoEtapas.etapas,
    configuracao: {
      aliquotaImposto: configuracao?.aliquotaImposto ?? 0,
      regimeTributario: configuracao?.regimeTributario ?? "SIMPLES",
      avgDeliveryDaysPadrao: configuracao?.avgDeliveryDaysPadrao ?? 7,
      metaFaturamentoMensal: configuracao?.metaFaturamentoMensal ?? null,
      temConfiguracao: Boolean(configuracao),
      aliquotaDoMes: aliquotaDoMes?.aliquota ?? null,
      competencia: competenciaDe(agora),
    },
    fornecedoresMaisUsados: usados
      .map((u) => ({ id: u.fornecedorId, nome: nomePorFornecedor.get(u.fornecedorId) ?? "", produtos: u._count._all }))
      .filter((f) => f.nome),
    despesasFixas,
    itensNfePendentes,
    faturamento30dTotal: [...vendas.values()].reduce((s, v) => s + v.faturamento30, 0),
    memoriaLoja,
  };
}

export function relevanciaDoProduto(dados: DadosFila, produto: ProdutoFila): number {
  if (dados.maiorFaturamento <= 0) return produto.vendas30d > 0 ? 0.5 : 0.1;
  return Math.max(0.05, produto.faturamento90d / dados.maiorFaturamento);
}
