import { prisma } from "@/lib/prisma";
import { ErroAdmin } from "@/helpers/verifyAdminPlataforma";
import { executarAcaoConta } from "@/modules/admin/acoesConta";
import { AGENTES, ehAgente } from "@/modules/equipeIa/agentes";
import { agentesDaLoja } from "@/modules/equipeIa/configuracao";
import { execucaoPodeTentarDeNovo } from "@/modules/equipeIa/executor";
import { consumoDoCiclo } from "@/modules/equipeIa/orcamento";
import { planoDaConta } from "@/modules/equipeIa/plano";
import { TAREFAS_DE_MODELO } from "@/modules/equipeIa/tarefas";
import { saldoCreditos } from "@/modules/ia/creditos";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";

const TIPOS_COM_TEXTO_DO_COMPRADOR = new Set(["responder_pergunta", "responder_mensagem"]);

function centavos(micro: number | bigint | null | undefined): number {
  return Number(micro ?? 0) / MICRO_POR_CENTAVO;
}

function nomeDoAgente(agente: string): string {
  return ehAgente(agente) ? AGENTES[agente].nome : agente;
}

function rotuloDoRecurso(recurso: string): string {
  return TAREFAS_DE_MODELO.find((t) => t.recurso === recurso)?.rotulo ?? recurso;
}

export function tituloVisivelNoAdmin(trabalho: { tipo: string; titulo: string }): { titulo: string; oculto: boolean } {
  if (TIPOS_COM_TEXTO_DO_COMPRADOR.has(trabalho.tipo)) {
    return { titulo: trabalho.tipo === "responder_pergunta" ? "Pergunta do comprador (texto oculto)" : "Mensagem de pós-venda (texto oculto)", oculto: true };
  }
  return { titulo: trabalho.titulo, oculto: false };
}

export interface LinhaContaEquipe {
  contaId: string;
  loja: string;
  email: string;
  ligada: boolean;
  pausada: boolean;
  pausadaPeloAdmin: boolean;
  plano: string;
  saldo: number;
  consumoPercentual: number | null;
  gastoCentavos: number;
  tetoCentavos: number;
  agentes: Array<{ agente: string; ligado: boolean; nivel: string }>;
  esperando: number;
  ultimaAtividade: string | null;
}

export async function listarContasDaEquipe(busca: string | null, agora: Date = new Date()): Promise<LinhaContaEquipe[]> {
  const termo = busca?.trim();
  const configs = await prisma.configuracaoEquipeIa.findMany({
    where: termo
      ? { contaId: { in: (await prisma.user.findMany({ where: { contaId: null, OR: [{ email: { contains: termo, mode: "insensitive" } }, { configuracaoGeral: { nomeLoja: { contains: termo, mode: "insensitive" } } }] }, select: { id: true }, take: 200 })).map((u) => u.id) } }
      : {},
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  const ids = configs.map((c) => c.contaId);
  const [donos, agentes, orcamentos, lotes, assinaturas, esperando, ultimos] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } } }),
    prisma.agenteLoja.findMany({ where: { contaId: { in: ids } }, select: { contaId: true, agente: true, ligado: true, nivel: true } }),
    prisma.orcamentoIaConta.findMany({ where: { contaId: { in: ids }, fim: { gt: agora } }, orderBy: { inicio: "desc" } }),
    prisma.loteCreditoIa.groupBy({ by: ["contaId"], where: { contaId: { in: ids }, validoAte: { gt: agora } }, _sum: { quantidadeRestante: true } }),
    prisma.assinaturaEquipeIa.findMany({ where: { contaId: { in: ids } }, select: { contaId: true, plano: true, status: true, periodoFim: true } }),
    prisma.propostaEquipeIa.groupBy({ by: ["contaId"], where: { contaId: { in: ids }, status: "ABERTA" }, _count: { _all: true } }),
    prisma.eventoEquipeIa.groupBy({ by: ["contaId"], where: { contaId: { in: ids } }, _max: { createdAt: true } }),
  ]);
  return configs.map((config) => {
    const dono = donos.find((d) => d.id === config.contaId);
    const orcamento = orcamentos.find((o) => o.contaId === config.contaId);
    const gasto = Number(orcamento?.gastoMicroCentavos ?? 0) + Number(orcamento?.reservadoMicroCentavos ?? 0);
    const teto = Number(orcamento?.tetoMicroCentavos ?? 0);
    const assinatura = assinaturas.find((a) => a.contaId === config.contaId);
    const vigente = assinatura && assinatura.periodoFim && assinatura.periodoFim > agora && assinatura.status !== "PENDENTE";
    return {
      contaId: config.contaId,
      loja: dono?.configuracaoGeral?.nomeLoja ?? dono?.email ?? config.contaId,
      email: dono?.email ?? "",
      ligada: config.ligada,
      pausada: config.pausada,
      pausadaPeloAdmin: Boolean(config.pausadaPeloAdminEm),
      plano: vigente ? assinatura!.plano : "sem plano pago",
      saldo: lotes.find((l) => l.contaId === config.contaId)?._sum.quantidadeRestante ?? 0,
      consumoPercentual: teto > 0 ? Math.round((gasto / teto) * 100) : null,
      gastoCentavos: centavos(gasto),
      tetoCentavos: centavos(teto),
      agentes: agentes.filter((a) => a.contaId === config.contaId).map((a) => ({ agente: a.agente, ligado: a.ligado, nivel: a.nivel })),
      esperando: esperando.find((e) => e.contaId === config.contaId)?._count._all ?? 0,
      ultimaAtividade: ultimos.find((u) => u.contaId === config.contaId)?._max.createdAt?.toISOString() ?? null,
    };
  });
}

async function exigirContaDaEquipe(contaId: string) {
  const dono = await prisma.user.findFirst({ where: { id: contaId, contaId: null }, select: { id: true, email: true, name: true, configuracaoGeral: { select: { nomeLoja: true } } } });
  if (!dono) throw new ErroAdmin("Conta não encontrada.", 404);
  return dono;
}

export async function detalharContaDaEquipe(contaId: string, agora: Date = new Date()) {
  const dono = await exigirContaDaEquipe(contaId);
  const plano = await planoDaConta(contaId, agora);
  const [config, agentes, saldo, lotes, trabalhos, execucoes, usosPorRecurso] = await Promise.all([
    prisma.configuracaoEquipeIa.findUnique({ where: { contaId } }),
    agentesDaLoja(contaId),
    saldoCreditos(contaId, agora),
    prisma.loteCreditoIa.findMany({ where: { contaId, validoAte: { gt: agora }, quantidadeRestante: { gt: 0 } }, orderBy: { validoAte: "asc" }, select: { id: true, origem: true, quantidadeInicial: true, quantidadeRestante: true, validoAte: true, descricao: true } }),
    prisma.trabalhoEquipeIa.findMany({ where: { contaId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.execucaoMl.findMany({ where: { contaId }, orderBy: { createdAt: "desc" }, take: 50 }),
    prisma.usoIa.groupBy({ by: ["recurso"], where: { userId: contaId, agente: { not: null }, createdAt: { gte: plano.ciclo.inicio } }, _count: { _all: true }, _sum: { custoMicroCentavos: true } }),
  ]);
  const consumo = await consumoDoCiclo(contaId, plano.ciclo, plano.tetoMicro);
  return {
    conta: { contaId, loja: dono.configuracaoGeral?.nomeLoja ?? dono.name ?? dono.email, email: dono.email },
    config: config
      ? {
          ligada: config.ligada,
          pausada: config.pausada,
          pausadaPeloAdminEm: config.pausadaPeloAdminEm?.toISOString() ?? null,
          pausadaPeloAdminMotivo: config.pausadaPeloAdminMotivo,
          tetoManualCentavos: config.tetoMicroManual === null ? null : centavos(config.tetoMicroManual),
          termosAceitosEm: config.termosAceitosEm?.toISOString() ?? null,
          primeiraVisitaEm: config.primeiraVisitaEm?.toISOString() ?? null,
        }
      : null,
    plano: { id: plano.planoId, nome: plano.nome, origem: plano.origem, creditosDoCiclo: plano.creditosDoCiclo, cicloFim: plano.ciclo.fim.toISOString(), testeAte: plano.testeAte?.toISOString() ?? null },
    consumo: { gastoCentavos: centavos(consumo.gastoMicro), reservadoCentavos: centavos(consumo.reservadoMicro), tetoCentavos: centavos(consumo.tetoMicro), percentual: consumo.percentual },
    saldo,
    lotes: lotes.map((l) => ({ ...l, validoAte: l.validoAte.toISOString() })),
    agentes: agentes.map((a) => ({ agente: a.agente, nome: nomeDoAgente(a.agente), ligado: a.ligado, nivel: a.nivel, nivelMaximo: a.nivelMaximo, aprovadosTotal: a.linha?.aprovadosTotal ?? 0, aprovadosSemMudanca: a.linha?.aprovadosSemMudanca ?? 0 })),
    custoPorRecurso: usosPorRecurso.map((u) => ({ recurso: u.recurso, rotulo: rotuloDoRecurso(u.recurso), chamadas: u._count._all, custoCentavos: Number(u._sum.custoMicroCentavos ?? 0) / MICRO_POR_CENTAVO })),
    trabalhos: trabalhos.map((t) => ({
      id: t.id,
      agente: nomeDoAgente(t.agente),
      tipo: t.tipo,
      ...tituloVisivelNoAdmin(t),
      status: t.status,
      origem: t.origem,
      tentativas: t.tentativas,
      creditosGastos: t.creditosGastos,
      erro: t.erro,
      criadoEm: t.createdAt.toISOString(),
      concluidoEm: t.concluidoEm?.toISOString() ?? null,
    })),
    execucoes: execucoes.map((e) => ({
      id: e.id,
      propostaId: e.propostaId,
      status: e.status,
      httpStatus: e.httpStatus,
      erro: e.erro,
      tentativas: e.tentativas,
      tipo: String((e.corpo as Record<string, unknown> | null)?.tipo ?? ""),
      tamanhoTexto: String((e.corpo as Record<string, unknown> | null)?.texto ?? "").length,
      criadoEm: e.createdAt.toISOString(),
      podeTentarDeNovo: execucaoPodeTentarDeNovo(e, agora),
    })),
  };
}

export async function revelarTextosDoTrabalho(contaId: string, trabalhoId: string) {
  const trabalho = await prisma.trabalhoEquipeIa.findFirst({ where: { id: trabalhoId, contaId } });
  if (!trabalho) throw new ErroAdmin("Trabalho não encontrado nesta conta.", 404);
  const propostas = await prisma.propostaEquipeIa.findMany({ where: { trabalhoId, contaId }, orderBy: { createdAt: "asc" }, select: { id: true, status: true, depois: true, valorAjustado: true, motivoRecusa: true } });
  const execucoes = await prisma.execucaoMl.findMany({ where: { propostaId: { in: propostas.map((p) => p.id) } }, select: { id: true, status: true, corpo: true } });
  let textoDoComprador: string | null = trabalho.titulo;
  if (trabalho.referenciaTipo === "PERGUNTA_ML" && trabalho.referenciaId) {
    textoDoComprador = (await prisma.perguntaMl.findFirst({ where: { id: trabalho.referenciaId, contaId }, select: { texto: true } }))?.texto ?? null;
  } else if (trabalho.referenciaTipo === "CONVERSA_ML" && trabalho.referenciaId) {
    textoDoComprador = (await prisma.conversaMl.findFirst({ where: { id: trabalho.referenciaId, contaId }, select: { ultimaMensagem: true } }))?.ultimaMensagem ?? null;
  }
  return {
    textoDoComprador: textoDoComprador ?? "O texto já foi apagado pela retenção.",
    propostas: propostas.map((p) => ({
      id: p.id,
      status: p.status,
      texto: typeof (p.depois as Record<string, unknown> | null)?.texto === "string" ? String((p.depois as Record<string, unknown>).texto) : null,
      textoAjustado: typeof (p.valorAjustado as Record<string, unknown> | null)?.texto === "string" ? String((p.valorAjustado as Record<string, unknown>).texto) : null,
      motivoRecusa: p.motivoRecusa,
    })),
    execucoes: execucoes.map((e) => ({ id: e.id, status: e.status, texto: String((e.corpo as Record<string, unknown> | null)?.texto ?? "") })),
  };
}

export type AcaoContaEquipe =
  | { acao: "pausar" }
  | { acao: "retomar" }
  | { acao: "teto"; tetoCentavos: number | null }
  | { acao: "creditos"; quantidade: number; validadeDias: number };

export async function executarAcaoContaEquipe(contaId: string, acao: AcaoContaEquipe, motivo: string, agora: Date = new Date()) {
  await exigirContaDaEquipe(contaId);
  if (acao.acao === "creditos") {
    const feito = await executarAcaoConta(contaId, { acao: "conceder-creditos", quantidade: acao.quantidade, validadeDias: acao.validadeDias }, { motivo, agora });
    return { resultado: feito.resultado, auditoria: { ...feito.auditoria, acao: "EQUIPE_IA_CREDITOS" } };
  }
  const antes = await prisma.configuracaoEquipeIa.upsert({ where: { contaId }, create: { contaId }, update: {} });
  if (acao.acao === "pausar" || acao.acao === "retomar") {
    const pausar = acao.acao === "pausar";
    const depois = await prisma.configuracaoEquipeIa.update({
      where: { contaId },
      data: { pausadaPeloAdminEm: pausar ? agora : null, pausadaPeloAdminMotivo: pausar ? motivo : null },
    });
    return {
      resultado: { pausadaPeloAdmin: pausar },
      auditoria: { acao: pausar ? "EQUIPE_IA_PAUSAR_LOJA" : "EQUIPE_IA_RETOMAR_LOJA", alvoTipo: "CONTA", alvoId: contaId, antes: { pausadaPeloAdminEm: antes.pausadaPeloAdminEm }, depois: { pausadaPeloAdminEm: depois.pausadaPeloAdminEm } },
    };
  }
  const tetoMicroManual = acao.tetoCentavos === null ? null : BigInt(Math.round(acao.tetoCentavos)) * BigInt(MICRO_POR_CENTAVO);
  await prisma.configuracaoEquipeIa.update({ where: { contaId }, data: { tetoMicroManual } });
  const plano = await planoDaConta(contaId, agora);
  await prisma.orcamentoIaConta.updateMany({ where: { contaId, ciclo: plano.ciclo.chave }, data: { tetoMicroCentavos: BigInt(Math.round(plano.tetoMicro)) } });
  return {
    resultado: { tetoCentavos: centavos(plano.tetoMicro) },
    auditoria: {
      acao: "EQUIPE_IA_TETO",
      alvoTipo: "CONTA",
      alvoId: contaId,
      antes: { tetoManualCentavos: antes.tetoMicroManual === null ? null : centavos(antes.tetoMicroManual) },
      depois: { tetoManualCentavos: acao.tetoCentavos },
    },
  };
}
