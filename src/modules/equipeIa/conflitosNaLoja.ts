import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AGENTES } from "./agentes";
import { decidirConflito, NOME_DO_MOTIVO, type Direcao, type MotivoDaDecisao, type PosicaoDoAgente } from "./conflitos";
import { registrarEvento } from "./eventos";
import { inicioDoDiaSp } from "./orcamento";

export interface NovaPosicao extends PosicaoDoAgente {
  titulo: string;
}

function posicaoGravada(depois: unknown): { direcao: Direcao; motivo: MotivoDaDecisao } | null {
  const posicao = (depois as { posicao?: { direcao?: string; motivo?: string } } | null)?.posicao;
  if (!posicao?.direcao || !posicao.motivo) return null;
  return { direcao: posicao.direcao as Direcao, motivo: posicao.motivo as MotivoDaDecisao };
}

export async function resolverConflitoAoPropor(contaId: string, mlItemId: string, nova: NovaPosicao, agora: Date = new Date()): Promise<{ criar: boolean; nota: string | null }> {
  const outro = nova.agente === "duda" ? "teo" : "duda";
  const existentes = await prisma.propostaEquipeIa.findMany({
    where: { contaId, agente: outro, referenciaId: mlItemId, status: "ABERTA", tipoAcao: { in: ["SUGESTAO_PRECO", "SUGESTAO_ADS"] }, createdAt: { gte: inicioDoDiaSp(agora) } },
    select: { id: true, titulo: true, depois: true, memoria: true },
  });
  for (const existente of existentes) {
    const posicao = posicaoGravada(existente.depois);
    if (!posicao) continue;
    const conflito = decidirConflito({ agente: nova.agente, direcao: nova.direcao, motivo: nova.motivo }, { agente: outro, ...posicao });
    if (!conflito) continue;
    const regra = `${NOME_DO_MOTIVO[conflito.vence.motivo]} vem antes de ${NOME_DO_MOTIVO[conflito.perde.motivo]}`;
    if (conflito.vence.agente === nova.agente) {
      await prisma.propostaEquipeIa.update({
        where: { id: existente.id },
        data: { status: "SUBSTITUIDA", decididaEm: agora, motivoRecusa: `O Kubo juntou com a sugestão de ${AGENTES[nova.agente].nome}: ${regra}.` },
      });
      await registrarEvento({ contaId, agente: "kubo", tipo: "RESUMO", texto: `juntou as sugestões de ${AGENTES.duda.nome} e ${AGENTES.teo.nome} para o anúncio ${mlItemId}: ficou a de ${AGENTES[nova.agente].nome}, porque ${regra}.` });
      return { criar: true, nota: `${AGENTES[outro].nome} sugeria: ${existente.titulo}. Ficou esta, porque ${regra}.` };
    }
    const memoria = Array.isArray(existente.memoria) ? (existente.memoria as Prisma.JsonArray) : [];
    await prisma.propostaEquipeIa.update({
      where: { id: existente.id },
      data: { memoria: [...memoria, { rotulo: "O Kubo juntou", valor: `${AGENTES[nova.agente].nome} também olhou: ${nova.titulo}. Ficou esta, porque ${regra}.` }] as Prisma.InputJsonValue },
    });
    await registrarEvento({ contaId, agente: "kubo", tipo: "RESUMO", texto: `juntou as sugestões de ${AGENTES.duda.nome} e ${AGENTES.teo.nome} para o anúncio ${mlItemId}: ficou a de ${AGENTES[outro].nome}, porque ${regra}.` });
    return { criar: false, nota: null };
  }
  return { criar: true, nota: null };
}
