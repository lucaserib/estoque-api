import type { AprendizadoLoja } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { humanizarTexto } from "@/lib/textoHumano";
import { normalizar } from "./nina/classes";

const BURLA: Array<[RegExp, string]> = [
  [/whats|\bzap\b|telefone|celular|instagram|\binsta\b|facebook|telegram|e-?mail|contato direto/, "O Mercado Livre não deixa passar contato por fora da conversa."],
  [/por fora|fora do mercado|fora do ml|\bpix\b|deposito|nosso site|link/, "O Mercado Livre não deixa levar a venda para fora dele."],
  [/avaliacao (positiva|5)|pedir avaliacao em troca|troca de avaliacao/, "O Mercado Livre não deixa trocar benefício por avaliação."],
];

export function instrucaoProibida(texto: string): string | null {
  const normal = normalizar(texto);
  for (const [padrao, explicacao] of BURLA) if (padrao.test(normal)) return explicacao;
  return null;
}

export class AprendizadoRecusadoError extends Error {
  readonly code = "APRENDIZADO_RECUSADO";
}

export async function aprendizadosAtivos(contaId: string, agente: string): Promise<AprendizadoLoja[]> {
  return prisma.aprendizadoLoja.findMany({ where: { contaId, agente, ativa: true }, orderBy: { createdAt: "desc" }, take: 30 });
}

export async function listarAprendizados(contaId: string): Promise<AprendizadoLoja[]> {
  return prisma.aprendizadoLoja.findMany({ where: { contaId }, orderBy: { createdAt: "desc" }, take: 200 });
}

export async function criarAprendizado(entrada: { contaId: string; agente: string; regra: string; autorId: string; origemPropostaId?: string | null }): Promise<AprendizadoLoja> {
  const regra = humanizarTexto(entrada.regra).trim().slice(0, 500);
  if (regra.length < 3) throw new AprendizadoRecusadoError("Escreva a regra com pelo menos uma frase curta.");
  const motivo = instrucaoProibida(regra);
  if (motivo) throw new AprendizadoRecusadoError(`Não dá para guardar essa regra. ${motivo}`);
  return prisma.aprendizadoLoja.create({
    data: { contaId: entrada.contaId, agente: entrada.agente, regra, autorId: entrada.autorId, origemPropostaId: entrada.origemPropostaId ?? null },
  });
}

export async function editarAprendizado(contaId: string, id: string, mudanca: { regra?: string; ativa?: boolean }): Promise<AprendizadoLoja | null> {
  const atual = await prisma.aprendizadoLoja.findFirst({ where: { id, contaId } });
  if (!atual) return null;
  if (mudanca.regra !== undefined) {
    const motivo = instrucaoProibida(mudanca.regra);
    if (motivo) throw new AprendizadoRecusadoError(`Não dá para guardar essa regra. ${motivo}`);
  }
  return prisma.aprendizadoLoja.update({
    where: { id },
    data: {
      ...(mudanca.regra !== undefined ? { regra: humanizarTexto(mudanca.regra).trim().slice(0, 500) } : {}),
      ...(mudanca.ativa !== undefined ? { ativa: mudanca.ativa } : {}),
    },
  });
}
