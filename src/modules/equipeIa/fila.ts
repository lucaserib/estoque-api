import { Prisma, type FaixaTrabalhoEquipe, type OrigemTrabalhoEquipe, type TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { IdAgente } from "./agentes";
import { registrarEvento } from "./eventos";
import { emUtc } from "./sql";
import { atualizarResumoDoDia } from "./resumoDiario";
import { LimiteDeVazaoError } from "./vazao";

export const MAX_POR_CONTA = 3;
export const TRAVA_MS = 3 * 60_000;
export const MAX_TENTATIVAS = 3;
export const ATRASO_NORMAL_MS = 5 * 60_000;

export interface NovoTrabalho {
  contaId: string;
  agente: IdAgente;
  tipo: string;
  origem: OrigemTrabalhoEquipe;
  chave: string;
  titulo: string;
  instrucao?: string | null;
  referenciaTipo?: string | null;
  referenciaId?: string | null;
  prioridade?: number;
  prazoEm?: Date | null;
  autorId?: string | null;
  ordemId?: string | null;
  textoEvento?: string | null;
  faixa?: FaixaTrabalhoEquipe;
}

export async function enfileirar(novo: NovoTrabalho): Promise<{ trabalho: TrabalhoEquipeIa; novo: boolean }> {
  const chave = { contaId_chaveIdempotencia: { contaId: novo.contaId, chaveIdempotencia: novo.chave } };
  const existente = await prisma.trabalhoEquipeIa.findUnique({ where: chave });
  if (existente) return { trabalho: existente, novo: false };
  try {
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: {
        contaId: novo.contaId,
        agente: novo.agente,
        tipo: novo.tipo,
        origem: novo.origem,
        chaveIdempotencia: novo.chave,
        titulo: novo.titulo.slice(0, 200),
        instrucao: novo.instrucao?.slice(0, 2000) ?? null,
        referenciaTipo: novo.referenciaTipo ?? null,
        referenciaId: novo.referenciaId ?? null,
        prioridade: novo.prioridade ?? 0,
        faixa: novo.faixa ?? (novo.origem === "AVISO_ML" ? "URGENTE" : "NORMAL"),
        prazoEm: novo.prazoEm ?? null,
        autorId: novo.autorId ?? null,
        ordemId: novo.ordemId ?? null,
      },
    });
    if (novo.textoEvento !== null) {
      await registrarEvento({
        contaId: novo.contaId,
        agente: novo.agente,
        tipo: "TRABALHO_CRIADO",
        texto: novo.textoEvento ?? `recebeu: ${novo.titulo}`,
        trabalhoId: trabalho.id,
      });
    }
    return { trabalho, novo: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { trabalho: await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: chave }), novo: false };
    }
    throw error;
  }
}

interface Candidato {
  id: string;
  contaId: string;
}

export async function reservarTrabalhos(limite: number, agora: Date = new Date(), opcoes: { contas?: string[] } = {}): Promise<TrabalhoEquipeIa[]> {
  if (limite <= 0) return [];
  const contas = opcoes.contas?.length ? opcoes.contas : null;
  const daConta = contas ? Prisma.sql`AND t."contaId" IN (${Prisma.join(contas)})` : Prisma.empty;
  const daContaNaEspera = contas ? Prisma.sql`AND n."contaId" IN (${Prisma.join(contas)})` : Prisma.empty;
  const atrasado = emUtc(new Date(agora.getTime() - ATRASO_NORMAL_MS));
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('equipe-ia-fila'))`;
    const candidatos = await tx.$queryRaw<Candidato[]>`
      SELECT t."id", t."contaId" FROM "trabalhos_equipe_ia" t
      WHERE ((t."status" = 'NA_FILA' AND (t."proximaTentativaEm" IS NULL OR t."proximaTentativaEm" <= ${emUtc(agora)}))
         OR (t."status" = 'EM_ANDAMENTO' AND t."travadoAte" < ${emUtc(agora)}))
        ${daConta}
        AND (t."faixa" <> 'LOTE' OR NOT EXISTS (
          SELECT 1 FROM "trabalhos_equipe_ia" n
          WHERE n."status" = 'NA_FILA'
            AND (n."proximaTentativaEm" IS NULL OR n."proximaTentativaEm" <= ${emUtc(agora)})
            AND (n."faixa" = 'URGENTE' OR (n."faixa" = 'NORMAL' AND n."createdAt" < ${atrasado}))
            ${daContaNaEspera}
        ))
      ORDER BY t."faixa" ASC, t."prioridade" DESC, t."prazoEm" ASC NULLS LAST, t."createdAt" ASC
      LIMIT ${limite * 4}
      FOR UPDATE OF t SKIP LOCKED`;
    if (candidatos.length === 0) return [];
    const contas = [...new Set(candidatos.map((c) => c.contaId))];
    const ativos = await tx.trabalhoEquipeIa.groupBy({
      by: ["contaId"],
      where: { contaId: { in: contas }, status: "EM_ANDAMENTO", travadoAte: { gte: agora } },
      _count: { _all: true },
    });
    const emUso = new Map(ativos.map((a) => [a.contaId, a._count._all]));
    const escolhidos: string[] = [];
    for (const candidato of candidatos) {
      if (escolhidos.length >= limite) break;
      const usados = emUso.get(candidato.contaId) ?? 0;
      if (usados >= MAX_POR_CONTA) continue;
      emUso.set(candidato.contaId, usados + 1);
      escolhidos.push(candidato.id);
    }
    if (escolhidos.length === 0) return [];
    await tx.trabalhoEquipeIa.updateMany({
      where: { id: { in: escolhidos } },
      data: { status: "EM_ANDAMENTO", travadoAte: new Date(agora.getTime() + TRAVA_MS), tentativas: { increment: 1 }, iniciadoEm: agora },
    });
    return tx.trabalhoEquipeIa.findMany({ where: { id: { in: escolhidos } } });
  });
}

export type ResultadoTrabalho =
  | { status: "CONCLUIDO"; creditosGastos?: number }
  | { status: "ESPERANDO_PESSOA"; creditosGastos?: number }
  | { status: "CANCELADO"; motivo: string };

export class ErroDefinitivo extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroDefinitivo";
  }
}

export function esperaDaTentativa(tentativas: number): number {
  return Math.min(60, 2 ** Math.max(0, tentativas)) * 60_000;
}

export async function finalizarTrabalho(trabalho: TrabalhoEquipeIa, resultado: ResultadoTrabalho, agora: Date = new Date()): Promise<void> {
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: trabalho.id, status: "EM_ANDAMENTO" },
    data: {
      status: resultado.status,
      travadoAte: null,
      concluidoEm: resultado.status === "ESPERANDO_PESSOA" ? null : agora,
      creditosGastos: { increment: "creditosGastos" in resultado ? resultado.creditosGastos ?? 0 : 0 },
      erro: resultado.status === "CANCELADO" ? resultado.motivo.slice(0, 500) : null,
    },
  });
}

export async function falharTrabalho(trabalho: TrabalhoEquipeIa, erro: unknown, agora: Date = new Date()): Promise<"NA_FILA" | "FALHOU"> {
  const mensagem = erro instanceof Error ? erro.message : String(erro);
  if (erro instanceof LimiteDeVazaoError) {
    await prisma.trabalhoEquipeIa.updateMany({
      where: { id: trabalho.id, status: "EM_ANDAMENTO" },
      data: { status: "NA_FILA", travadoAte: null, proximaTentativaEm: new Date(agora.getTime() + erro.esperaMs), tentativas: { decrement: 1 }, erro: mensagem.slice(0, 500) },
    });
    return "NA_FILA";
  }
  const definitivo = erro instanceof ErroDefinitivo || trabalho.tentativas >= MAX_TENTATIVAS;
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: trabalho.id, status: "EM_ANDAMENTO" },
    data: definitivo
      ? { status: "FALHOU", travadoAte: null, concluidoEm: agora, erro: mensagem.slice(0, 500) }
      : { status: "NA_FILA", travadoAte: null, proximaTentativaEm: new Date(agora.getTime() + esperaDaTentativa(trabalho.tentativas)), erro: mensagem.slice(0, 500) },
  });
  if (definitivo) {
    await registrarEvento({
      contaId: trabalho.contaId,
      agente: trabalho.agente as IdAgente,
      tipo: "FALHOU",
      texto: `não conseguiu terminar: ${trabalho.titulo}. Ficou para você.`,
      trabalhoId: trabalho.id,
    });
  }
  return definitivo ? "FALHOU" : "NA_FILA";
}

export type Processador = (trabalho: TrabalhoEquipeIa) => Promise<ResultadoTrabalho>;

export interface OpcoesProcessamento {
  orcamentoMs?: number;
  paralelo?: number;
  agora?: () => Date;
  processadores: Record<string, Processador>;
  contas?: string[];
}

export async function processarFila(opcoes: OpcoesProcessamento): Promise<{ processados: number; falhas: number }> {
  const inicio = Date.now();
  const orcamento = opcoes.orcamentoMs ?? 40_000;
  const agora = opcoes.agora ?? (() => new Date());
  let processados = 0;
  let falhas = 0;
  while (Date.now() - inicio < orcamento) {
    const lote = await reservarTrabalhos(opcoes.paralelo ?? 3, agora(), { contas: opcoes.contas });
    if (lote.length === 0) break;
    await Promise.all(
      lote.map(async (trabalho) => {
        const processador = opcoes.processadores[trabalho.tipo];
        try {
          if (!processador) throw new ErroDefinitivo(`Tipo de trabalho sem processador: ${trabalho.tipo}`);
          const resultado = await processador(trabalho);
          await finalizarTrabalho(trabalho, resultado, agora());
          processados++;
        } catch (erro) {
          falhas++;
          await falharTrabalho(trabalho, erro, agora());
        }
        await atualizarResumoDoDia(trabalho.contaId, agora()).catch(() => undefined);
      })
    );
  }
  return { processados, falhas };
}
