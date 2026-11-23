import { StatusVendaCanal } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularReposicaoConta } from "@/services/reposicaoService";
import { calcularMargensDosAnuncios } from "@/modules/financeiro/margemAnuncios";
import { calcularIndicadores } from "@/modules/financeiro/relatorios/motor";
import { montarMemoria, type MemoriaCalculo } from "@/modules/financeiro/dominio/memoria";
import { lerRegrasAnuncios, recomendar, type Recomendacao, type RegrasAnuncios } from "./recomendacoes";

const DIA_MS = 24 * 60 * 60 * 1000;
const STATUS_VALIDOS: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];

export interface ResumoAnuncios {
  gasto: number;
  vendasPorAds: number;
  faturamento: number;
  roas: number | null;
  acos: number | null;
  tacos: number | null;
  lucroDepoisDeAds: number;
}

export interface LinhaDesempenhoAnuncio {
  mlItemId: string;
  titulo: string;
  produtoId: string | null;
  produtoNome: string | null;
  permalink: string | null;
  gasto: number;
  valorDireto: number;
  valorIndireto: number;
  vendasDiretas: number;
  vendasIndiretas: number;
  faturamento: number;
  roas: number | null;
  acos: number | null;
  tacos: number | null;
  margemAntesAdsPercentual: number | null;
  roasAlvo: number | null;
  lucroPorVendaDepoisDeAds: number | null;
  coberturaDias: number | null;
  recomendacao: Recomendacao;
  memoriaRoasEquilibrio: MemoriaCalculo | null;
}

export interface CampanhaResumo {
  idExterno: string;
  nome: string;
  status: string;
  strategy: string | null;
  roasAlvo: number | null;
  orcamento: number | null;
  orcamentoAutomatico: boolean;
  gasto: number;
  vendasPorAds: number;
  roas: number | null;
}

export interface DesempenhoAnuncios {
  resumo: ResumoAnuncios;
  anuncios: LinhaDesempenhoAnuncio[];
  campanhas: CampanhaResumo[];
  regras: RegrasAnuncios;
  erroLeitura: string | null;
  ultimaLeituraEm: string | null;
}

function divisao(a: number, b: number): number | null {
  return b > 0 ? Math.round((a / b) * 10000) / 10000 : null;
}

export async function calcularDesempenhoAnuncios(contaId: string, desde: Date, ate: Date, agora: Date = new Date()): Promise<DesempenhoAnuncios> {
  const config = await prisma.configuracaoGeral.findUnique({ where: { userId: contaId }, select: { regrasAnuncios: true } });
  const regras = lerRegrasAnuncios(config?.regrasAnuncios);
  const inicioJanela = new Date(agora.getTime() - regras.diasAvaliacao * DIA_MS);

  const [gastos, gastosJanela, itensVendidos, margens, reposicao, indicadores, campanhas, anunciosMl, ultimaTarefa] = await Promise.all([
    prisma.gastoAdsCanal.groupBy({
      by: ["anuncioExternoId", "campanhaExternaId"],
      where: { userId: contaId, dia: { gte: desde, lte: ate } },
      _sum: { custo: true, valorDireto: true, valorIndireto: true, vendasDiretas: true, vendasIndiretas: true, receitaAtribuida: true },
    }),
    prisma.gastoAdsCanal.groupBy({
      by: ["anuncioExternoId"],
      where: { userId: contaId, dia: { gte: inicioJanela, lte: agora } },
      _sum: { custo: true, valorDireto: true, valorIndireto: true, receitaAtribuida: true },
    }),
    prisma.$queryRaw<Array<{ anuncio: string; unidades: bigint | number; faturamento: bigint | number }>>`
      SELECT i."anuncioExternoId" AS anuncio, SUM(i.quantidade) AS unidades, SUM(i.quantidade * i."precoUnitario") AS faturamento
      FROM vendas_canal_itens i
      JOIN vendas_canal v ON v.id = i."vendaId"
      WHERE v."userId" = ${contaId}
        AND v.status::text = ANY(${STATUS_VALIDOS as string[]})
        AND v."dataVenda" >= ${desde} AND v."dataVenda" <= ${ate}
      GROUP BY i."anuncioExternoId"`,
    calcularMargensDosAnuncios(contaId, { agora }),
    calcularReposicaoConta(contaId).catch(() => null),
    calcularIndicadores(contaId, desde, ate),
    prisma.campanhaAds.findMany({ where: { userId: contaId } }),
    prisma.produtoMercadoLivre.findMany({
      where: { mercadoLivreAccount: { userId: contaId } },
      select: { mlItemId: true, mlTitle: true, mlPrice: true, mlPermalink: true, mlStatus: true, produtoId: true, produto: { select: { nome: true } } },
    }),
    prisma.tarefaSincronizacaoFinanceira.findFirst({
      where: { userId: contaId, tipo: "ADS" },
      orderBy: { atualizadaEm: "desc" },
      select: { erro: true, atualizadaEm: true, status: true },
    }),
  ]);

  const faturamentoPorAnuncio = new Map(itensVendidos.map((i) => [i.anuncio, Number(i.faturamento)]));
  const unidadesPorAnuncio = new Map(itensVendidos.map((i) => [i.anuncio, Number(i.unidades)]));
  const anuncioPorId = new Map(anunciosMl.map((a) => [a.mlItemId, a]));

  const coberturaPorProduto = new Map((reposicao?.sugestoes ?? []).map((s) => [s.produtoId, s.coberturaDias]));
  const janelaPorAnuncio = new Map(
    gastosJanela.map((g) => [
      g.anuncioExternoId ?? "",
      { gasto: g._sum.custo ?? 0, vendas: (g._sum.valorDireto ?? g._sum.receitaAtribuida ?? 0) + (g._sum.valorIndireto ?? 0) },
    ])
  );
  const campanhaPorId = new Map(campanhas.map((c) => [c.idExterno, c]));

  const porAnuncio = new Map<string, { gasto: number; valorDireto: number; valorIndireto: number; vendasDiretas: number; vendasIndiretas: number; campanha: string | null }>();
  const porCampanha = new Map<string, { gasto: number; vendas: number }>();
  for (const g of gastos) {
    const id = g.anuncioExternoId ?? "";
    const atual = porAnuncio.get(id) ?? { gasto: 0, valorDireto: 0, valorIndireto: 0, vendasDiretas: 0, vendasIndiretas: 0, campanha: null };
    const valorDireto = g._sum.valorDireto ?? g._sum.receitaAtribuida ?? 0;
    atual.gasto += g._sum.custo ?? 0;
    atual.valorDireto += valorDireto;
    atual.valorIndireto += g._sum.valorIndireto ?? 0;
    atual.vendasDiretas += g._sum.vendasDiretas ?? 0;
    atual.vendasIndiretas += g._sum.vendasIndiretas ?? 0;
    atual.campanha = g.campanhaExternaId ?? atual.campanha;
    porAnuncio.set(id, atual);
    if (g.campanhaExternaId) {
      const c = porCampanha.get(g.campanhaExternaId) ?? { gasto: 0, vendas: 0 };
      c.gasto += g._sum.custo ?? 0;
      c.vendas += valorDireto + (g._sum.valorIndireto ?? 0);
      porCampanha.set(g.campanhaExternaId, c);
    }
  }

  const candidatos = new Set<string>([
    ...porAnuncio.keys(),
    ...anunciosMl.filter((a) => a.mlStatus === "active").map((a) => a.mlItemId),
  ]);
  candidatos.delete("");

  const anuncios: LinhaDesempenhoAnuncio[] = [...candidatos].map((mlItemId) => {
    const ml = anuncioPorId.get(mlItemId);
    const ads = porAnuncio.get(mlItemId) ?? { gasto: 0, valorDireto: 0, valorIndireto: 0, vendasDiretas: 0, vendasIndiretas: 0, campanha: null };
    const margem = margens.porAnuncio.get(mlItemId) ?? null;
    const campanha = ads.campanha ? campanhaPorId.get(ads.campanha) ?? null : null;
    const faturamento = faturamentoPorAnuncio.get(mlItemId) ?? 0;
    const vendasAds = ads.valorDireto + ads.valorIndireto;
    const janela = janelaPorAnuncio.get(mlItemId) ?? { gasto: 0, vendas: 0 };
    const cobertura = ml?.produtoId ? coberturaPorProduto.get(ml.produtoId) ?? null : null;
    const recomendacao = recomendar(
      {
        margemAntesAdsPercentual: margem?.margemAntesAdsPercentual ?? null,
        temAds: ads.gasto > 0,
        gastoNaJanela: janela.gasto,
        vendasAdsNaJanela: janela.vendas,
        roasAlvo: campanha?.roasAlvo ?? null,
        coberturaDias: cobertura,
      },
      regras
    );
    const unidades = unidadesPorAnuncio.get(mlItemId) ?? 0;
    const lucroPorVenda =
      margem?.margemAntesAds == null ? null : margem.margemAntesAds - (unidades > 0 ? Math.round(ads.gasto / unidades) : ads.gasto > 0 ? ads.gasto : 0);
    const memoriaRoasEquilibrio =
      margem?.memoria && recomendacao.roasEquilibrio != null
        ? montarMemoria(
            `ROAS de equilíbrio ${recomendacao.roasEquilibrio.toFixed(2).replace(".", ",")} = preço ÷ margem antes de ads de`,
            margem.memoria.parcelas
          )
        : null;
    return {
      mlItemId,
      titulo: ml?.mlTitle ?? mlItemId,
      produtoId: ml?.produtoId ?? null,
      produtoNome: ml?.produto?.nome ?? null,
      permalink: ml?.mlPermalink ?? null,
      gasto: ads.gasto,
      valorDireto: ads.valorDireto,
      valorIndireto: ads.valorIndireto,
      vendasDiretas: ads.vendasDiretas,
      vendasIndiretas: ads.vendasIndiretas,
      faturamento,
      roas: divisao(vendasAds, ads.gasto),
      acos: divisao(ads.gasto, vendasAds),
      tacos: divisao(ads.gasto, faturamento),
      margemAntesAdsPercentual: margem?.margemAntesAdsPercentual ?? null,
      roasAlvo: campanha?.roasAlvo ?? null,
      lucroPorVendaDepoisDeAds: lucroPorVenda,
      coberturaDias: cobertura,
      recomendacao,
      memoriaRoasEquilibrio,
    };
  });

  const ordemTipo = ["PAUSAR_ATE_REPOR", "SEM_MARGEM", "PREJUIZO", "ALVO_ACEITA_PREJUIZO", "BOM_CANDIDATO", "SEM_DADOS", "OK"];
  anuncios.sort((a, b) => ordemTipo.indexOf(a.recomendacao.tipo) - ordemTipo.indexOf(b.recomendacao.tipo) || b.gasto - a.gasto);

  const gasto = indicadores.custosVariaveis.ads;
  const vendasPorAds = [...porAnuncio.values()].reduce((s, a) => s + a.valorDireto + a.valorIndireto, 0);

  return {
    resumo: {
      gasto,
      vendasPorAds,
      faturamento: indicadores.faturamento,
      roas: divisao(vendasPorAds, gasto),
      acos: divisao(gasto, vendasPorAds),
      tacos: divisao(gasto, indicadores.faturamento),
      lucroDepoisDeAds: indicadores.margemContribuicao,
    },
    anuncios,
    campanhas: campanhas.map((c) => {
      const resultado = porCampanha.get(c.idExterno) ?? { gasto: 0, vendas: 0 };
      return {
        idExterno: c.idExterno,
        nome: c.nome,
        status: c.status,
        strategy: c.strategy,
        roasAlvo: c.roasAlvo,
        orcamento: c.orcamento,
        orcamentoAutomatico: c.orcamentoAutomatico,
        gasto: resultado.gasto,
        vendasPorAds: resultado.vendas,
        roas: divisao(resultado.vendas, resultado.gasto),
      };
    }),
    regras,
    erroLeitura: ultimaTarefa?.erro ?? null,
    ultimaLeituraEm: ultimaTarefa?.atualizadaEm.toISOString() ?? null,
  };
}
