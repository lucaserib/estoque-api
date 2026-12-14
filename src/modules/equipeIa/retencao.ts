import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { apagarEventosAntigos } from "./eventos";
import { emUtc } from "./sql";

const NOVENTA_DIAS_MS = 90 * 24 * 60 * 60 * 1000;

export async function limparDadosDaEquipe(agora: Date = new Date()): Promise<{ perguntas: number; conversas: number; reclamacoes: number; propostas: number; eventos: number }> {
  const [perguntas, conversas, reclamacoes] = await Promise.all([
    prisma.perguntaMl.updateMany({ where: { textoApagarEm: { lt: agora }, OR: [{ texto: { not: null } }, { resposta: { not: null } }] }, data: { texto: null, resposta: null } }),
    prisma.conversaMl.updateMany({ where: { textoApagarEm: { lt: agora }, ultimaMensagem: { not: null } }, data: { ultimaMensagem: null } }),
    prisma.reclamacaoMl.updateMany({ where: { textoApagarEm: { lt: agora }, NOT: { dados: { equals: Prisma.DbNull } } }, data: { dados: Prisma.DbNull } }),
  ]);
  const antigas = await prisma.propostaEquipeIa.findMany({
    where: { createdAt: { lt: new Date(agora.getTime() - NOVENTA_DIAS_MS) }, referenciaTipo: { in: ["PERGUNTA_ML", "CONVERSA_ML"] }, titulo: { not: "Texto do comprador apagado" } },
    select: { id: true, depois: true },
    take: 2000,
  });
  for (const proposta of antigas) {
    const depois = { ...((proposta.depois ?? {}) as Record<string, unknown>) };
    delete depois.pergunta;
    await prisma.propostaEquipeIa.update({ where: { id: proposta.id }, data: { titulo: "Texto do comprador apagado", depois: depois as Prisma.InputJsonValue } });
  }
  const eventos = await apagarEventosAntigos(agora);
  return { perguntas: perguntas.count, conversas: conversas.count, reclamacoes: reclamacoes.count, propostas: antigas.length, eventos };
}

const TRINTA_DIAS_MS = 30 * 24 * 60 * 60 * 1000;
const QUATROCENTOS_DIAS_MS = 400 * 24 * 60 * 60 * 1000;

async function apagarEmLotes(tabela: "passos_rastro" | "usos_ia", antesDe: Date, tamanhoLote: number, maxLotes: number): Promise<number> {
  let total = 0;
  for (let lote = 0; lote < maxLotes; lote++) {
    const apagadas =
      tabela === "passos_rastro"
        ? await prisma.$executeRaw`DELETE FROM "passos_rastro" WHERE "id" IN (SELECT "id" FROM "passos_rastro" WHERE "createdAt" < ${emUtc(antesDe)} LIMIT ${tamanhoLote})`
        : await prisma.$executeRaw`DELETE FROM "usos_ia" WHERE "id" IN (SELECT "id" FROM "usos_ia" WHERE "createdAt" < ${emUtc(antesDe)} LIMIT ${tamanhoLote})`;
    total += apagadas;
    if (apagadas < tamanhoLote) break;
  }
  return total;
}

export async function apagarDadosDeVolume(agora: Date = new Date(), tamanhoLote = 5_000, maxLotes = 40): Promise<{ passos: number; uso: number }> {
  const passos = await apagarEmLotes("passos_rastro", new Date(agora.getTime() - TRINTA_DIAS_MS), tamanhoLote, maxLotes);
  const uso = await apagarEmLotes("usos_ia", new Date(agora.getTime() - QUATROCENTOS_DIAS_MS), tamanhoLote, maxLotes);
  return { passos, uso };
}
