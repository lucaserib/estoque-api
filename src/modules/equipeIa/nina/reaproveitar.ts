import { prisma } from "@/lib/prisma";
import { normalizar } from "./classes";
import { conferirResposta } from "./conferencia";
import type { ContextoResposta } from "./contexto";

const SESSENTA_DIAS_MS = 60 * 24 * 60 * 60 * 1000;
const SEMELHANCA_MINIMA = 0.8;

export function normalizarPergunta(texto: string): string {
  return normalizar(texto)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((palavra) => palavra.length > 0)
    .join(" ");
}

function trigramas(texto: string): Set<string> {
  const comBorda = `  ${texto} `;
  const lista = new Set<string>();
  for (let i = 0; i < comBorda.length - 2; i++) lista.add(comBorda.slice(i, i + 3));
  return lista;
}

export function semelhanca(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const ta = trigramas(a);
  const tb = trigramas(b);
  const comuns = [...ta].filter((t) => tb.has(t)).length;
  return comuns / (ta.size + tb.size - comuns);
}

export async function respostaReaproveitavel(
  contaId: string,
  mlItemId: string,
  contexto: ContextoResposta,
  agora: Date = new Date()
): Promise<{ texto: string; propostaId: string } | null> {
  const alvo = normalizarPergunta(contexto.pergunta);
  if (!alvo) return null;
  const candidatas = await prisma.propostaEquipeIa.findMany({
    where: {
      contaId,
      tipoAcao: "RESPONDER_PERGUNTA",
      status: { in: ["EXECUTADA", "SIMULADA"] },
      executadaEm: { gte: new Date(agora.getTime() - SESSENTA_DIAS_MS) },
      depois: { path: ["itemId"], equals: mlItemId },
    },
    orderBy: { executadaEm: "desc" },
    take: 50,
    select: { id: true, depois: true, valorAjustado: true },
  });
  for (const candidata of candidatas) {
    const depois = (candidata.depois ?? {}) as Record<string, unknown>;
    const ajustado = (candidata.valorAjustado ?? null) as Record<string, unknown> | null;
    const perguntaAntiga = typeof depois.pergunta === "string" ? depois.pergunta : "";
    const texto = String(ajustado?.texto ?? depois.texto ?? "").trim();
    if (!texto || semelhanca(alvo, normalizarPergunta(perguntaAntiga)) < SEMELHANCA_MINIMA) continue;
    if (!conferirResposta(texto, contexto).ok) continue;
    return { texto, propostaId: candidata.id };
  }
  return null;
}
