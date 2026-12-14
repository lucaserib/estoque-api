import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import type { LinhaReceita } from "@/modules/comercial/linhas";
import { RECURSOS_DO_AGENTE } from "@/modules/ia/uso";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";

export const TIPOS_DE_LANCAMENTO = ["RECEITA", "ESTORNO", "TAXA_MP", "IMPOSTO", "CUSTO_IA", "DESCONTO_INDICACAO"] as const;
export type TipoLancamento = (typeof TIPOS_DE_LANCAMENTO)[number];

export const TIPOS_QUE_ENTRAM_NA_MARGEM: TipoLancamento[] = ["RECEITA", "ESTORNO", "TAXA_MP", "IMPOSTO", "CUSTO_IA"];

export function competenciaDe(data: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" }).format(data).slice(0, 7);
}

async function lancar(lancamento: { origem: string; linha: LinhaReceita; contaId: string | null; tipo: TipoLancamento; valorCentavos: number; competencia: string }): Promise<void> {
  await prisma.lancamentoPlataforma.upsert({
    where: { origem: lancamento.origem },
    create: lancamento,
    update: { valorCentavos: lancamento.valorCentavos, competencia: lancamento.competencia, linha: lancamento.linha, contaId: lancamento.contaId },
  });
}

export function taxaDoMercadoPago(pagamento: PagamentoMercadoPago): number | null {
  const taxas = (pagamento.fee_details ?? []).filter((taxa) => (taxa.fee_payer ?? "collector") === "collector");
  if (taxas.length === 0) return null;
  return Math.round(taxas.reduce((total, taxa) => total + (taxa.amount ?? 0), 0) * 100);
}

export async function lancarPagamento(pagamento: PagamentoMercadoPago, contaId: string | null, linha: LinhaReceita, agora: Date = new Date()): Promise<void> {
  const id = String(pagamento.id);
  const valorCentavos = Math.round((pagamento.transaction_amount ?? 0) * 100);
  if (valorCentavos <= 0) return;
  if (pagamento.status === "approved" || pagamento.status === "refunded" || pagamento.status === "charged_back") {
    const competencia = competenciaDe(pagamento.date_approved ? new Date(pagamento.date_approved) : agora);
    const percentual = (await obterConfiguracaoComercial()).equipeIa.custos.impostoPercentual;
    await lancar({ origem: `pagamento:${id}:RECEITA`, linha, contaId, tipo: "RECEITA", valorCentavos, competencia });
    await lancar({ origem: `pagamento:${id}:IMPOSTO`, linha, contaId, tipo: "IMPOSTO", valorCentavos: -Math.round((valorCentavos * percentual) / 100), competencia });
    const taxa = taxaDoMercadoPago(pagamento);
    if (taxa !== null) await lancar({ origem: `pagamento:${id}:TAXA_MP`, linha, contaId, tipo: "TAXA_MP", valorCentavos: -taxa, competencia });
  }
  if (pagamento.status === "refunded" || pagamento.status === "charged_back") {
    await lancar({ origem: `pagamento:${id}:ESTORNO`, linha, contaId, tipo: "ESTORNO", valorCentavos: -valorCentavos, competencia: competenciaDe(agora) });
  }
}

export async function lancarDescontoDeIndicacao(mpPaymentId: string, contaId: string, descontoCentavos: number, agora: Date = new Date()): Promise<void> {
  if (descontoCentavos <= 0) return;
  await lancar({ origem: `pagamento:${mpPaymentId}:DESCONTO_INDICACAO`, linha: "skubo", contaId, tipo: "DESCONTO_INDICACAO", valorCentavos: -descontoCentavos, competencia: competenciaDe(agora) });
}

function inicioDaCompetencia(competencia: string): Date {
  const [ano, mes] = competencia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, 1, 3, 0, 0));
}

export async function lancarCustoDeIa(competencia: string): Promise<void> {
  const inicio = inicioDaCompetencia(competencia);
  const [ano, mes] = competencia.split("-").map(Number);
  const fim = inicioDaCompetencia(`${mes === 12 ? ano + 1 : ano}-${String(mes === 12 ? 1 : mes + 1).padStart(2, "0")}`);
  const somar = async (where: Prisma.UsoIaWhereInput) =>
    Math.round(Number((await prisma.usoIa.aggregate({ where: { ...where, createdAt: { gte: inicio, lt: fim }, origemChave: "PLATAFORMA" }, _sum: { custoMicroCentavos: true } }))._sum.custoMicroCentavos ?? 0) / MICRO_POR_CENTAVO);
  const [equipe, agenteDaConfiguracao, assistente] = await Promise.all([
    somar({ agente: { not: null } }),
    somar({ agente: null, recurso: { in: RECURSOS_DO_AGENTE } }),
    somar({ agente: null, recurso: { notIn: [...RECURSOS_DO_AGENTE, "MARKETING_ADMIN"] } }),
  ]);
  await lancar({ origem: `custo-ia:equipe:${competencia}`, linha: "equipe", contaId: null, tipo: "CUSTO_IA", valorCentavos: -equipe, competencia });
  await lancar({ origem: `custo-ia:skubo:${competencia}`, linha: "skubo", contaId: null, tipo: "CUSTO_IA", valorCentavos: -agenteDaConfiguracao, competencia });
  await lancar({ origem: `custo-ia:creditos:${competencia}`, linha: "creditos", contaId: null, tipo: "CUSTO_IA", valorCentavos: -assistente, competencia });
}
