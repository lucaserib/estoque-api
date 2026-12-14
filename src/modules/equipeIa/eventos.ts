import type { Prisma } from "@prisma/client";
import { prisma, type ClienteTransacao } from "@/lib/prisma";
import { removerCustos } from "@/modules/ia/seguranca";
import { humanizarTexto } from "@/lib/textoHumano";
import type { IdAgente } from "./agentes";

export const RETENCAO_EVENTOS_DIAS = 90;

export type TipoEvento =
  | "TRABALHO_CRIADO"
  | "TRABALHANDO"
  | "PROPOSTA"
  | "PRONTO"
  | "ESPERANDO_PESSOA"
  | "EXECUTADO"
  | "SIMULADO"
  | "RECUSADO"
  | "EXPIROU"
  | "FALHOU"
  | "DESFEITO"
  | "NIVEL"
  | "CONFIGURACAO"
  | "SEM_CREDITO"
  | "RESUMO";

export interface NovoEvento {
  contaId: string;
  agente: IdAgente;
  tipo: TipoEvento;
  texto: string;
  custoTexto?: string | null;
  trabalhoId?: string | null;
  propostaId?: string | null;
  dados?: Record<string, unknown> | null;
}

export async function registrarEvento(evento: NovoEvento, cliente: ClienteTransacao | typeof prisma = prisma): Promise<bigint> {
  const dados = { ...(evento.dados ?? {}), ...(evento.custoTexto ? { custoTexto: humanizarTexto(evento.custoTexto) } : {}) };
  const criado = await cliente.eventoEquipeIa.create({
    data: {
      contaId: evento.contaId,
      agente: evento.agente,
      tipo: evento.tipo,
      texto: humanizarTexto(evento.texto).slice(0, 280),
      trabalhoId: evento.trabalhoId ?? null,
      propostaId: evento.propostaId ?? null,
      dados: Object.keys(dados).length > 0 ? (dados as Prisma.InputJsonValue) : undefined,
    },
    select: { id: true },
  });
  return criado.id;
}

export interface EventoPublico {
  seq: string;
  agente: string;
  tipo: string;
  texto: string;
  trabalhoId: string | null;
  propostaId: string | null;
  dados: Record<string, unknown> | null;
  em: string;
}

export function publicarEvento(
  linha: { id: bigint; agente: string; tipo: string; texto: string; trabalhoId: string | null; propostaId: string | null; dados: unknown; createdAt: Date },
  podeVerCusto: boolean
): EventoPublico {
  const bruto = (linha.dados && typeof linha.dados === "object" ? linha.dados : null) as Record<string, unknown> | null;
  const custoTexto = podeVerCusto && typeof bruto?.custoTexto === "string" ? bruto.custoTexto : null;
  const dados = bruto ? (podeVerCusto ? bruto : removerCustos(bruto)) : null;
  return {
    seq: linha.id.toString(),
    agente: linha.agente,
    tipo: linha.tipo,
    texto: custoTexto ?? linha.texto,
    trabalhoId: linha.trabalhoId,
    propostaId: linha.propostaId,
    dados,
    em: linha.createdAt.toISOString(),
  };
}

export async function eventosDesde(contaId: string, desde: bigint | null, podeVerCusto: boolean, limite = 50): Promise<EventoPublico[]> {
  const linhas = desde
    ? await prisma.eventoEquipeIa.findMany({ where: { contaId, id: { gt: desde } }, orderBy: { id: "asc" }, take: limite })
    : (await prisma.eventoEquipeIa.findMany({ where: { contaId }, orderBy: { id: "desc" }, take: limite })).reverse();
  return linhas.map((linha) => publicarEvento(linha, podeVerCusto));
}

export async function apagarEventosAntigos(agora: Date = new Date()): Promise<number> {
  const { count } = await prisma.eventoEquipeIa.deleteMany({
    where: { createdAt: { lt: new Date(agora.getTime() - RETENCAO_EVENTOS_DIAS * 24 * 60 * 60 * 1000) } },
  });
  return count;
}
