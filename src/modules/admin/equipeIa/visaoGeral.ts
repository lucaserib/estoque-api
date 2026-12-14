import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { lerReferenciaDaEquipe } from "@/modules/equipeIa/assinatura";
import { AGENTE_DO_TESTE_ADMIN } from "@/modules/equipeIa/chamada";
import { obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { estadoDoDisjuntor } from "@/modules/equipeIa/orcamento";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { janelaDoPeriodo, type PeriodoAdmin } from "./periodo";
import { alertasAbertos } from "@/modules/equipeIa/alertasDaPlataforma";

export interface LinhaPorPlano {
  plano: string;
  nome: string;
  lojas: number;
  receitaCentavos: number;
  custoIaCentavos: number;
  sobraCentavos: number;
}

export interface GrupoConversao {
  contas: number;
  assinantes: number;
  cancelados: number;
  conversao: number | null;
  cancelamento: number | null;
}

export interface VisaoGeralEquipe {
  periodo: { chave: PeriodoAdmin; rotulo: string; inicio: string; fim: string };
  alertas: Array<{ tipo: string; texto: string; desde: string }>;
  plataforma: { ligada: boolean; liberarTodas: boolean; contasLiberadas: number };
  dinheiro: {
    receitaCentavos: number;
    lojasPagando: number;
    custoIaCentavos: number;
    custoTestesAdminCentavos: number;
    taxasCentavos: number;
    impostoCentavos: number;
    sobraCentavos: number;
  };
  porPlano: LinhaPorPlano[];
  pertoDoTeto: Array<{ contaId: string; loja: string; email: string; percentual: number; gastoCentavos: number; tetoCentavos: number }>;
  falhas: { execucoesFalhas: number; reenviadas: number; devolvidas: number; trabalhosFalhos: number };
  funil: Array<{ etapa: string; contas: number }>;
  conversao: { usam: GrupoConversao; naoUsam: GrupoConversao };
  disjuntor: { diaPercentual: number; mesPercentual: number; desligado: boolean };
}

const STATUS_DECIDIDA_COM_OK = ["APROVADA", "AJUSTADA", "EXECUTADA", "SIMULADA"] as const;

function centavos(micro: number | bigint | null | undefined): number {
  return Number(micro ?? 0) / MICRO_POR_CENTAVO;
}

function grupo(ids: string[], assinaturas: Map<string, string>): GrupoConversao {
  let assinantes = 0;
  let cancelados = 0;
  let inadimplentes = 0;
  for (const id of ids) {
    const status = assinaturas.get(id);
    if (status === "ACTIVE") assinantes += 1;
    else if (status === "CANCELED") cancelados += 1;
    else if (status === "PAST_DUE") inadimplentes += 1;
  }
  const pagantesOuSaidos = assinantes + cancelados + inadimplentes;
  return {
    contas: ids.length,
    assinantes,
    cancelados,
    conversao: ids.length > 0 ? assinantes / ids.length : null,
    cancelamento: pagantesOuSaidos > 0 ? cancelados / pagantesOuSaidos : null,
  };
}

export async function contasQueLigaram(): Promise<string[]> {
  const [porConfig, porAgente] = await Promise.all([
    prisma.configuracaoEquipeIa.findMany({ where: { OR: [{ ligada: true }, { primeiraVisitaEm: { not: null } }] }, select: { contaId: true } }),
    prisma.agenteLoja.findMany({ where: { ligadoEm: { not: null } }, select: { contaId: true }, distinct: ["contaId"] }),
  ]);
  return [...new Set([...porConfig.map((c) => c.contaId), ...porAgente.map((a) => a.contaId)])];
}

async function contasSeteDiasAtivas(): Promise<number> {
  const linhas = await prisma.$queryRaw<Array<{ n: number }>>`
    SELECT count(*)::int AS n FROM (
      SELECT "contaId" FROM trabalhos_equipe_ia
      WHERE status = 'CONCLUIDO' AND "concluidoEm" IS NOT NULL
      GROUP BY "contaId"
      HAVING count(DISTINCT date(("concluidoEm" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')) >= 7
    ) t`;
  return linhas[0]?.n ?? 0;
}

function planoDaReferencia(referencia: string | null): string {
  return lerReferenciaDaEquipe(referencia)?.plano ?? "desconhecido";
}

export async function visaoGeralEquipe(chave: PeriodoAdmin, agora: Date = new Date()): Promise<VisaoGeralEquipe> {
  const janela = janelaDoPeriodo(chave, agora);
  const noPeriodo = { gte: janela.inicio, lt: janela.fim };
  const [configuracao, plataforma, pagamentos, custos, assinaturasEquipe, testesAdmin, orcamentos, execucoes, trabalhosFalhos, disjuntor] = await Promise.all([
    obterConfiguracaoComercial(),
    obterConfiguracaoPlataforma(),
    prisma.pagamentoPlataforma.findMany({ where: { tipo: "EQUIPE_IA", status: "approved", aprovadoEm: noPeriodo }, select: { contaId: true, valorCentavos: true, referencia: true } }),
    prisma.usoIa.groupBy({ by: ["userId"], where: { agente: { not: null }, NOT: { agente: AGENTE_DO_TESTE_ADMIN }, origemChave: "PLATAFORMA", createdAt: noPeriodo }, _sum: { custoMicroCentavos: true } }),
    prisma.assinaturaEquipeIa.findMany({ select: { contaId: true, plano: true, status: true, periodoFim: true } }),
    prisma.usoIa.aggregate({ where: { agente: AGENTE_DO_TESTE_ADMIN, createdAt: noPeriodo }, _sum: { custoMicroCentavos: true } }),
    prisma.orcamentoIaConta.findMany({ where: { fim: { gt: agora }, tetoMicroCentavos: { gt: 0 } } }),
    prisma.execucaoMl.groupBy({ by: ["status"], where: { createdAt: noPeriodo }, _count: { _all: true } }),
    prisma.trabalhoEquipeIa.count({ where: { status: "FALHOU", updatedAt: noPeriodo } }),
    estadoDoDisjuntor(agora),
  ]);
  const oferta = configuracao.equipeIa;
  const nomeDoPlano = (id: string) => oferta.planos.find((p) => p.id === id)?.nome ?? (id === "teste" ? "Teste grátis" : id);

  const receitaCentavos = pagamentos.reduce((total, p) => total + p.valorCentavos, 0);
  const custoPorConta = new Map(custos.map((c) => [c.userId, centavos(c._sum.custoMicroCentavos)]));
  const custoIaCentavos = [...custoPorConta.values()].reduce((a, b) => a + b, 0);
  const taxasCentavos = Math.round((receitaCentavos * oferta.custos.taxaPagamentoPercentual) / 100);
  const impostoCentavos = Math.round((receitaCentavos * oferta.custos.impostoPercentual) / 100);

  const planoAtual = new Map<string, string>();
  for (const a of assinaturasEquipe) if (a.periodoFim && a.periodoFim > janela.inicio) planoAtual.set(a.contaId, a.plano);
  const incluido = oferta.planos.find((p) => p.incluido)?.id ?? "incluido";
  const linhas = new Map<string, LinhaPorPlano>();
  const linha = (plano: string) => {
    if (!linhas.has(plano)) linhas.set(plano, { plano, nome: nomeDoPlano(plano), lojas: 0, receitaCentavos: 0, custoIaCentavos: 0, sobraCentavos: 0 });
    return linhas.get(plano)!;
  };
  const lojasPorPlano = new Map<string, Set<string>>();
  const marcar = (plano: string, contaId: string) => {
    if (!lojasPorPlano.has(plano)) lojasPorPlano.set(plano, new Set());
    lojasPorPlano.get(plano)!.add(contaId);
  };
  for (const p of pagamentos) {
    const plano = planoDaReferencia(p.referencia);
    linha(plano).receitaCentavos += p.valorCentavos;
    marcar(plano, p.contaId);
  }
  for (const [contaId, custo] of custoPorConta) {
    const plano = planoAtual.get(contaId) ?? incluido;
    linha(plano).custoIaCentavos += custo;
    marcar(plano, contaId);
  }
  for (const item of linhas.values()) {
    item.lojas = lojasPorPlano.get(item.plano)?.size ?? 0;
    const taxas = Math.round((item.receitaCentavos * (oferta.custos.taxaPagamentoPercentual + oferta.custos.impostoPercentual)) / 100);
    item.sobraCentavos = item.receitaCentavos - taxas - item.custoIaCentavos;
  }

  const perto = orcamentos
    .map((o) => ({ contaId: o.contaId, gasto: Number(o.gastoMicroCentavos) + Number(o.reservadoMicroCentavos), teto: Number(o.tetoMicroCentavos) }))
    .filter((o) => o.gasto / o.teto >= 0.8)
    .sort((a, b) => b.gasto / b.teto - a.gasto / a.teto)
    .slice(0, 20);
  const donos = await prisma.user.findMany({
    where: { id: { in: perto.map((p) => p.contaId) } },
    select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } },
  });

  const [viu, ligaram, aprovaram, seteDias, pagaram, owners] = await Promise.all([
    prisma.configuracaoEquipeIa.count(),
    contasQueLigaram(),
    prisma.propostaEquipeIa.findMany({ where: { decididaPorId: { not: null }, status: { in: [...STATUS_DECIDIDA_COM_OK] } }, select: { contaId: true }, distinct: ["contaId"] }),
    contasSeteDiasAtivas(),
    prisma.pagamentoPlataforma.findMany({ where: { tipo: "EQUIPE_IA", status: "approved" }, select: { contaId: true }, distinct: ["contaId"] }),
    prisma.user.findMany({ where: { contaId: null }, select: { id: true, subscription: { select: { status: true } } } }),
  ]);
  const assinaturaSkubo = new Map(owners.map((o) => [o.id, o.subscription?.status ?? ""]));
  const usam = new Set(ligaram);

  const porStatus = new Map(execucoes.map((e) => [e.status, e._count._all]));
  return {
    periodo: { chave, rotulo: janela.rotulo, inicio: janela.inicio.toISOString(), fim: janela.fim.toISOString() },
    alertas: await alertasAbertos(),
    plataforma: { ligada: plataforma.ligada, liberarTodas: plataforma.liberarTodas, contasLiberadas: plataforma.contasLiberadas.length },
    dinheiro: {
      receitaCentavos,
      lojasPagando: new Set(pagamentos.map((p) => p.contaId)).size,
      custoIaCentavos,
      custoTestesAdminCentavos: centavos(testesAdmin._sum.custoMicroCentavos),
      taxasCentavos,
      impostoCentavos,
      sobraCentavos: receitaCentavos - custoIaCentavos - taxasCentavos - impostoCentavos,
    },
    porPlano: [...linhas.values()].sort((a, b) => b.receitaCentavos - a.receitaCentavos || b.custoIaCentavos - a.custoIaCentavos),
    pertoDoTeto: perto.map((p) => {
      const dono = donos.find((d) => d.id === p.contaId);
      return {
        contaId: p.contaId,
        loja: dono?.configuracaoGeral?.nomeLoja ?? dono?.email ?? p.contaId,
        email: dono?.email ?? "",
        percentual: Math.round((p.gasto / p.teto) * 100),
        gastoCentavos: centavos(p.gasto),
        tetoCentavos: centavos(p.teto),
      };
    }),
    falhas: {
      execucoesFalhas: (porStatus.get("FALHOU") ?? 0) + (porStatus.get("SUBSTITUIDA") ?? 0) + (porStatus.get("DEVOLVIDA") ?? 0),
      reenviadas: porStatus.get("SUBSTITUIDA") ?? 0,
      devolvidas: porStatus.get("DEVOLVIDA") ?? 0,
      trabalhosFalhos: trabalhosFalhos,
    },
    funil: [
      { etapa: "Abriu a Sala de comando", contas: viu },
      { etapa: "Ligou a equipe", contas: ligaram.length },
      { etapa: "Aprovou a primeira resposta", contas: aprovaram.length },
      { etapa: "Sete dias com trabalho feito", contas: seteDias },
      { etapa: "Pagou um plano", contas: pagaram.length },
    ],
    conversao: {
      usam: grupo([...usam], assinaturaSkubo),
      naoUsam: grupo(owners.map((o) => o.id).filter((id) => !usam.has(id)), assinaturaSkubo),
    },
    disjuntor: {
      diaPercentual: disjuntor.dia.tetoMicro > 0 ? Math.round((disjuntor.dia.usadoMicro / disjuntor.dia.tetoMicro) * 100) : 0,
      mesPercentual: disjuntor.mes.tetoMicro > 0 ? Math.round((disjuntor.mes.usadoMicro / disjuntor.mes.tetoMicro) * 100) : 0,
      desligado: disjuntor.desligado,
    },
  };
}
