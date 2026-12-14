import { prisma } from "@/lib/prisma";
import { AGENTES_DISPONIVEIS, type IdAgente } from "./agentes";
import { mediana } from "./diagnostico/volume";
import { inicioDoDiaSp } from "./orcamento";
import { diaEmSaoPaulo } from "./rotinas/agenda";

const DIA_MS = 24 * 60 * 60 * 1000;
const STATUS_APROVADA = new Set(["APROVADA", "AJUSTADA", "EXECUTADA", "SIMULADA"]);

export function diaDoResumo(agora: Date): string {
  return diaEmSaoPaulo(agora);
}

function percentil(valores: number[], fracao: number): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  return ordenados[Math.min(ordenados.length - 1, Math.ceil(fracao * ordenados.length) - 1)];
}

function segundos(valor: number | null): number | null {
  return valor === null ? null : Math.round(valor / 1000);
}

async function resumoDoAgente(contaId: string, agente: IdAgente, inicio: Date, fim: Date) {
  const noDia = { gte: inicio, lt: fim };
  const [trabalhos, propostas, decididas, respondidas, ordens, perguntas, primeiras, uso] = await Promise.all([
    prisma.trabalhoEquipeIa.count({ where: { contaId, agente, createdAt: noDia } }),
    prisma.propostaEquipeIa.count({ where: { contaId, agente, createdAt: noDia } }),
    prisma.propostaEquipeIa.findMany({ where: { contaId, agente, decididaPorId: { not: null }, decididaEm: noDia }, select: { status: true, valorAjustado: true } }),
    prisma.propostaEquipeIa.groupBy({
      by: ["tipoAcao"],
      where: { contaId, agente, tipoAcao: { in: ["RESPONDER_PERGUNTA", "RESPONDER_MENSAGEM"] }, status: { in: ["EXECUTADA", "SIMULADA"] }, executadaEm: noDia },
      _count: { _all: true },
    }),
    agente === "kubo" ? prisma.ordemEquipeIa.count({ where: { contaId, status: "CONCLUIDA", createdAt: noDia } }) : Promise.resolve(0),
    agente === "nina"
      ? prisma.perguntaMl.findMany({ where: { contaId, respondidaPeloSkubo: true, respondidaEm: noDia }, select: { criadaNoMlEm: true, respondidaEm: true } })
      : Promise.resolve([]),
    prisma.trabalhoEquipeIa.findMany({
      where: { contaId, agente, origem: "AVISO_ML", tipo: { in: ["responder_pergunta", "responder_mensagem"] }, createdAt: noDia },
      select: { createdAt: true, id: true },
    }),
    prisma.usoIa.aggregate({
      where: { userId: contaId, agente, createdAt: noDia },
      _sum: { custoMicroCentavos: true, tokensEntrada: true, tokensCacheLeitura: true, tokensCacheEscrita: true },
    }),
  ]);
  const primeiraProposta = primeiras.length
    ? await prisma.propostaEquipeIa.groupBy({ by: ["trabalhoId"], where: { trabalhoId: { in: primeiras.map((t) => t.id) } }, _min: { createdAt: true } })
    : [];
  const atePropor = primeiraProposta.flatMap((p) => {
    const trabalho = primeiras.find((t) => t.id === p.trabalhoId);
    return trabalho && p._min.createdAt ? [p._min.createdAt.getTime() - trabalho.createdAt.getTime()] : [];
  });
  const ateResponder = perguntas.flatMap((p) => (p.respondidaEm ? [p.respondidaEm.getTime() - p.criadaNoMlEm.getTime()] : []));
  const aprovadas = decididas.filter((d) => STATUS_APROVADA.has(d.status));
  return {
    trabalhos,
    propostas,
    aprovadas: aprovadas.length,
    aprovadasSemEdicao: aprovadas.filter((d) => d.status !== "AJUSTADA" && d.valorAjustado === null).length,
    perguntasRespondidas: respondidas.find((r) => r.tipoAcao === "RESPONDER_PERGUNTA")?._count._all ?? 0,
    mensagensRespondidas: respondidas.find((r) => r.tipoAcao === "RESPONDER_MENSAGEM")?._count._all ?? 0,
    ordens,
    decisoes: decididas.length,
    medianaRespostaSeg: segundos(mediana(ateResponder)),
    medianaPropostaSeg: segundos(mediana(atePropor)),
    p95PropostaSeg: segundos(percentil(atePropor, 0.95)),
    custoMicro: BigInt(Math.round(Number(uso._sum.custoMicroCentavos ?? 0))),
    tokensEntrada: uso._sum.tokensEntrada ?? 0,
    tokensCacheLeitura: uso._sum.tokensCacheLeitura ?? 0,
    tokensCacheEscrita: uso._sum.tokensCacheEscrita ?? 0,
  };
}

export async function atualizarResumoDoDia(contaId: string, agora: Date = new Date()): Promise<void> {
  const inicio = inicioDoDiaSp(agora);
  const fim = new Date(inicio.getTime() + DIA_MS);
  const dia = diaDoResumo(agora);
  for (const agente of AGENTES_DISPONIVEIS) {
    const valores = await resumoDoAgente(contaId, agente, inicio, fim);
    await prisma.resumoDiarioEquipe.upsert({
      where: { contaId_dia_agente: { contaId, dia, agente } },
      create: { contaId, dia, agente, ...valores },
      update: valores,
    });
  }
}


export async function recalcularOntem(agora: Date = new Date()): Promise<number> {
  const ontem = new Date(inicioDoDiaSp(agora).getTime() - 12 * 60 * 60 * 1000);
  const contas = await prisma.configuracaoEquipeIa.findMany({ where: { ligada: true }, select: { contaId: true }, take: 5000 });
  for (const { contaId } of contas) await atualizarResumoDoDia(contaId, ontem);
  return contas.length;
}
