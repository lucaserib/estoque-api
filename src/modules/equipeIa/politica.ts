import type { NivelAgente } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { IdAgente } from "./agentes";
import type { LimitesDoAgente } from "./agentes/contrato";
import { inicioDoDiaSp } from "./orcamento";

export const ACOES_PROIBIDAS = [
  "REEMBOLSO",
  "DEVOLUCAO",
  "MEDIACAO",
  "PAUSAR_ANUNCIO",
  "ENCERRAR_ANUNCIO",
  "CRIAR_ANUNCIO",
  "PRECO_ABAIXO_DA_MARGEM",
  "AUMENTAR_ORCAMENTO_ADS",
  "CRIAR_CAMPANHA",
  "ENVIAR_PEDIDO_FORNECEDOR",
  "COMPRAR_CREDITOS",
] as const;

export const ACOES_EXECUTAVEIS = ["RESPONDER_PERGUNTA", "RESPONDER_MENSAGEM", "RESPONDER_RECLAMACAO", "ATUALIZAR_DESCRICAO"] as const;

export type AcaoProibida = (typeof ACOES_PROIBIDAS)[number];
export type AcaoExecutavel = (typeof ACOES_EXECUTAVEIS)[number];

const PROIBIDAS: ReadonlySet<string> = new Set(ACOES_PROIBIDAS);

export function acaoProibida(tipoAcao: string): boolean {
  return PROIBIDAS.has(tipoAcao);
}

export function acaoExecutavel(tipoAcao: string): tipoAcao is AcaoExecutavel {
  return (ACOES_EXECUTAVEIS as readonly string[]).includes(tipoAcao) && !acaoProibida(tipoAcao);
}

export type Caminho = "SO_MOSTRAR" | "PESSOA" | "EXECUTAR" | "PESSOA_FORA_DO_SKUBO";

export function decidirCaminho(entrada: { nivel: NivelAgente; tipoAcao: string; dentroDoLimite: boolean }): Caminho {
  if (acaoProibida(entrada.tipoAcao) || !acaoExecutavel(entrada.tipoAcao)) return "PESSOA_FORA_DO_SKUBO";
  if (entrada.nivel === "OBSERVA") return "SO_MOSTRAR";
  if (entrada.nivel === "FAZ_COM_LIMITE" && entrada.dentroDoLimite) return "EXECUTAR";
  return "PESSOA";
}

export interface ContadoresAgente {
  nivel: NivelAgente;
  aprovadosTotal: number;
  aprovadosSemMudanca: number;
  aprovadosSeguidos: number;
  recusadosSeguidos: number;
  correcoesDeFato: Date[];
}

export const MINIMO_APROVADAS_PARA_FAZER = 20;
export const FRACAO_SEM_MUDANCA = 0.9;
export const RECUSAS_PARA_REBAIXAR = 3;
export const CORRECOES_PARA_REBAIXAR = 2;
const JANELA_CORRECOES_MS = 24 * 60 * 60 * 1000;

export function ofereceFazComLimite(contadores: ContadoresAgente): boolean {
  if (contadores.nivel === "FAZ_COM_LIMITE") return false;
  if (contadores.aprovadosTotal < MINIMO_APROVADAS_PARA_FAZER) return false;
  return contadores.aprovadosSemMudanca / contadores.aprovadosTotal >= FRACAO_SEM_MUDANCA;
}

export interface Decisao {
  aprovada: boolean;
  mudou: boolean;
  correcaoDeFato: boolean;
}

export function registrarDecisao(atual: ContadoresAgente, decisao: Decisao, agora: Date): { contadores: ContadoresAgente; rebaixar: boolean } {
  const correcoes = [...atual.correcoesDeFato, ...(decisao.correcaoDeFato ? [agora] : [])].filter(
    (data) => agora.getTime() - data.getTime() < JANELA_CORRECOES_MS
  );
  const contadores: ContadoresAgente = decisao.aprovada
    ? {
        ...atual,
        aprovadosTotal: atual.aprovadosTotal + 1,
        aprovadosSemMudanca: atual.aprovadosSemMudanca + (decisao.mudou ? 0 : 1),
        aprovadosSeguidos: atual.aprovadosSeguidos + 1,
        recusadosSeguidos: 0,
        correcoesDeFato: correcoes,
      }
    : { ...atual, aprovadosSeguidos: 0, recusadosSeguidos: atual.recusadosSeguidos + 1, correcoesDeFato: correcoes };
  const rebaixar =
    atual.nivel === "FAZ_COM_LIMITE" &&
    (contadores.recusadosSeguidos >= RECUSAS_PARA_REBAIXAR || correcoes.length >= CORRECOES_PARA_REBAIXAR);
  return { contadores: rebaixar ? { ...contadores, nivel: "SUGERE", recusadosSeguidos: 0, correcoesDeFato: [] } : contadores, rebaixar };
}

const ORDEM_NIVEL: Record<NivelAgente, number> = { OBSERVA: 0, SUGERE: 1, FAZ_COM_LIMITE: 2 };

export function limitarNivel(pedido: NivelAgente, maximo: NivelAgente): NivelAgente {
  return ORDEM_NIVEL[pedido] <= ORDEM_NIVEL[maximo] ? pedido : maximo;
}

export function nivelAcima(a: NivelAgente, b: NivelAgente): boolean {
  return ORDEM_NIVEL[a] > ORDEM_NIVEL[b];
}

function limiteValido(valor: unknown): number | null | undefined {
  return typeof valor === "number" && Number.isInteger(valor) && valor >= 0 ? valor : undefined;
}

export function lerLimites(padrao: LimitesDoAgente, daLoja: Record<string, unknown>): LimitesDoAgente {
  return {
    porDia: limiteValido(daLoja.porDia) ?? padrao.porDia,
    porAnuncioPorSemana: limiteValido(daLoja.porAnuncioPorSemana) ?? padrao.porAnuncioPorSemana,
  };
}

const FEITAS = ["EXECUTADA", "SIMULADA"] as const;
const SEMANA_MS = 7 * 24 * 60 * 60 * 1000;

export async function dentroDoLimite(entrada: {
  contaId: string;
  agente: IdAgente;
  tipoAcao: string;
  referenciaId: string | null;
  limites: LimitesDoAgente;
  agora?: Date;
}): Promise<boolean> {
  const agora = entrada.agora ?? new Date();
  const { porDia, porAnuncioPorSemana } = entrada.limites;
  const base = { contaId: entrada.contaId, agente: entrada.agente, tipoAcao: entrada.tipoAcao, status: { in: [...FEITAS] } };
  if (porDia !== null) {
    const hoje = await prisma.propostaEquipeIa.count({ where: { ...base, executadaEm: { gte: inicioDoDiaSp(agora) } } });
    if (hoje >= porDia) return false;
  }
  if (porAnuncioPorSemana !== null && entrada.referenciaId) {
    const noAlvo = await prisma.propostaEquipeIa.count({ where: { ...base, referenciaId: entrada.referenciaId, executadaEm: { gte: new Date(agora.getTime() - SEMANA_MS) } } });
    if (noAlvo >= porAnuncioPorSemana) return false;
  }
  return true;
}
