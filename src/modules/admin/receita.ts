import { prisma } from "@/lib/prisma";
import { LINHAS, NOME_DA_LINHA, type LinhaReceita } from "@/modules/comercial/linhas";
import { reprocessarDivergencia } from "@/modules/cobranca/conciliacao";
import { TIPOS_QUE_ENTRAM_NA_MARGEM, type TipoLancamento } from "@/modules/cobranca/livro";
import type { RegistroAuditoriaAdmin } from "./auditoria";
import { mrrReal } from "./comercial";

export interface ReceitaDaLinha {
  linha: LinhaReceita;
  nome: string;
  receitaCentavos: number;
  estornoCentavos: number;
  taxaCentavos: number;
  impostoCentavos: number;
  custoIaCentavos: number;
  descontoIndicacaoCentavos: number;
  margemCentavos: number;
}

const CAMPO_DO_TIPO: Record<TipoLancamento, keyof Omit<ReceitaDaLinha, "linha" | "nome" | "margemCentavos">> = {
  RECEITA: "receitaCentavos",
  ESTORNO: "estornoCentavos",
  TAXA_MP: "taxaCentavos",
  IMPOSTO: "impostoCentavos",
  CUSTO_IA: "custoIaCentavos",
  DESCONTO_INDICACAO: "descontoIndicacaoCentavos",
};

type Auditoria = Omit<RegistroAuditoriaAdmin, "adminEmail" | "motivo" | "ip">;

export async function receitaPorLinha(competencia: string): Promise<ReceitaDaLinha[]> {
  const grupos = await prisma.lancamentoPlataforma.groupBy({ by: ["linha", "tipo"], where: { competencia }, _sum: { valorCentavos: true } });
  return LINHAS.map((linha) => {
    const base: ReceitaDaLinha = { linha, nome: NOME_DA_LINHA[linha], receitaCentavos: 0, estornoCentavos: 0, taxaCentavos: 0, impostoCentavos: 0, custoIaCentavos: 0, descontoIndicacaoCentavos: 0, margemCentavos: 0 };
    for (const grupo of grupos.filter((g) => g.linha === linha)) {
      const campo = CAMPO_DO_TIPO[grupo.tipo as TipoLancamento];
      if (!campo) continue;
      base[campo] += grupo._sum.valorCentavos ?? 0;
      if (TIPOS_QUE_ENTRAM_NA_MARGEM.includes(grupo.tipo as TipoLancamento)) base.margemCentavos += grupo._sum.valorCentavos ?? 0;
    }
    return base;
  });
}

export async function assinaturasDaEquipe(agora: Date = new Date()): Promise<{ mrrCentavos: number; ativas: number; canceladasNoMes: number }> {
  const inicioDoMes = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1));
  const [ativas, canceladas] = await Promise.all([
    prisma.assinaturaEquipeIa.findMany({ where: { status: "ATIVA", periodoFim: { gt: agora } }, select: { precoContratadoCentavos: true } }),
    prisma.assinaturaEquipeIa.count({ where: { canceladaEm: { gte: inicioDoMes } } }),
  ]);
  return { mrrCentavos: ativas.reduce((total, a) => total + a.precoContratadoCentavos, 0), ativas: ativas.length, canceladasNoMes: canceladas };
}

export async function mrrDoSkubo(agora: Date = new Date()): Promise<{ mrrCentavos: number; pagantes: number }> {
  const desde = new Date(agora.getTime() - 366 * 86_400_000);
  const [pagamentos, assinaturas] = await Promise.all([
    prisma.pagamentoPlataforma.findMany({ where: { tipo: "ASSINATURA", status: "approved", aprovadoEm: { gte: desde } }, select: { contaId: true, valorCentavos: true, aprovadoEm: true } }),
    prisma.subscription.findMany({ select: { userId: true, plan: true } }),
  ]);
  const plano = new Map(assinaturas.map((a) => [a.userId, a.plan]));
  return mrrReal(
    pagamentos.filter((p): p is typeof p & { aprovadoEm: Date } => Boolean(p.aprovadoEm)).map((p) => ({ ...p, plano: plano.get(p.contaId) ?? null })),
    agora
  );
}

export async function listarDivergencias(situacao: "ABERTA" | "TODAS" = "ABERTA") {
  return prisma.divergenciaPagamento.findMany({ where: situacao === "ABERTA" ? { situacao: "ABERTA" } : {}, orderBy: { createdAt: "desc" }, take: 100 });
}

export async function listarAlertasDeCobranca() {
  return prisma.alertaCobranca.findMany({ where: { resolvidoEm: null }, orderBy: { createdAt: "desc" }, take: 100 });
}

export async function marcarDivergenciaConferida(id: string, adminEmail: string): Promise<{ resultado: { id: string; situacao: string }; auditoria: Auditoria }> {
  const antes = await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { id } });
  const depois = await prisma.divergenciaPagamento.update({ where: { id }, data: { situacao: "CONFERIDA", resolvidaEm: new Date(), resolvidaPor: adminEmail } });
  return {
    resultado: { id, situacao: depois.situacao },
    auditoria: { acao: "DIVERGENCIA_CONFERIDA", alvoTipo: "DIVERGENCIA_PAGAMENTO", alvoId: id, antes: { situacao: antes.situacao }, depois: { situacao: depois.situacao } },
  };
}

export async function reprocessarDivergenciaDoAdmin(id: string, adminEmail: string): Promise<{ resultado: { id: string; situacao: string; processamento: string }; auditoria: Auditoria }> {
  const antes = await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { id } });
  const processamento = await reprocessarDivergencia(id);
  const situacao = processamento === "GRAVACAO_PENDENTE" ? "ABERTA" : "REPROCESSADA";
  await prisma.divergenciaPagamento.update({ where: { id }, data: { situacao, resolvidaEm: situacao === "REPROCESSADA" ? new Date() : null, resolvidaPor: situacao === "REPROCESSADA" ? adminEmail : null } });
  return {
    resultado: { id, situacao, processamento },
    auditoria: { acao: "DIVERGENCIA_REPROCESSADA", alvoTipo: "DIVERGENCIA_PAGAMENTO", alvoId: id, antes: { situacao: antes.situacao }, depois: { situacao, processamento } },
  };
}

export async function resolverAlertaDeCobranca(id: string, adminEmail: string, motivo: string): Promise<{ resultado: { id: string }; auditoria: Auditoria }> {
  await prisma.alertaCobranca.update({ where: { id }, data: { resolvidoEm: new Date(), resolvidoPor: adminEmail, motivo } });
  return { resultado: { id }, auditoria: { acao: "ALERTA_COBRANCA_RESOLVIDO", alvoTipo: "ALERTA_COBRANCA", alvoId: id } };
}
