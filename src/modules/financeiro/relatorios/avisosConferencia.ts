import { prisma } from "@/lib/prisma";
import { inicioDoMes, fimDoMes, type Competencia } from "../dominio/periodo";

export const LIMITE_DIFERENCA_FRETE_CENTAVOS = 50;

export interface CobrancaNovaConferencia {
  nome: string;
  vendas: number;
  total: number;
}

export interface FreteDivergenteConferencia {
  pedidoExternoId: string;
  freteVendedor: number | null;
  diferencaPagamento: number;
}

export interface AvisoAdsConferencia {
  dia: string;
  erro: string;
}

export interface AvisosConferencia {
  cobrancasNovas: CobrancaNovaConferencia[];
  fretesDivergentes: FreteDivergenteConferencia[];
  adsComErro: AvisoAdsConferencia[];
}

export async function obterAvisosConferencia(userId: string, competencia: Competencia): Promise<AvisosConferencia> {
  const instante = new Date(Date.UTC(competencia.ano, competencia.mes - 1, 15, 12, 0, 0));
  const desde = inicioDoMes(instante);
  const ate = fimDoMes(instante);

  const [cobrancas, divergentes, falhasAds] = await Promise.all([
    prisma.cobrancaPagamento.findMany({
      where: { classe: "OUTRA_TARIFA", venda: { userId, dataVenda: { gte: desde, lte: ate } } },
      select: { nome: true, valor: true, estornado: true, vendaId: true },
    }),
    prisma.vendaCanal.findMany({
      where: {
        userId,
        dataVenda: { gte: desde, lte: ate },
        OR: [
          { freteDiferencaPagamento: { gt: LIMITE_DIFERENCA_FRETE_CENTAVOS } },
          { freteDiferencaPagamento: { lt: -LIMITE_DIFERENCA_FRETE_CENTAVOS } },
        ],
      },
      select: { pedidoExternoId: true, freteVendedor: true, freteDiferencaPagamento: true },
      orderBy: { dataVenda: "desc" },
      take: 100,
    }),
    prisma.tarefaSincronizacaoFinanceira.findMany({
      where: { userId, tipo: "ADS", erro: { not: null }, atualizadaEm: { gte: desde } },
      select: { erro: true, atualizadaEm: true },
      orderBy: { atualizadaEm: "desc" },
      take: 10,
    }),
  ]);

  const porNome = new Map<string, { vendas: Set<string>; total: number }>();
  for (const c of cobrancas) {
    const atual = porNome.get(c.nome) ?? { vendas: new Set<string>(), total: 0 };
    atual.vendas.add(c.vendaId);
    atual.total += c.valor - c.estornado;
    porNome.set(c.nome, atual);
  }

  return {
    cobrancasNovas: [...porNome.entries()]
      .map(([nome, v]) => ({ nome, vendas: v.vendas.size, total: v.total }))
      .sort((a, b) => b.total - a.total),
    fretesDivergentes: divergentes.map((v) => ({
      pedidoExternoId: v.pedidoExternoId,
      freteVendedor: v.freteVendedor,
      diferencaPagamento: v.freteDiferencaPagamento ?? 0,
    })),
    adsComErro: falhasAds.map((f) => ({ dia: f.atualizadaEm.toISOString(), erro: f.erro ?? "" })),
  };
}
