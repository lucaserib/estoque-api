import type { Prisma, SinalLoja } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ehTipoSinal, VALIDADE_SINAL_MS, type SinalDaLoja, type TipoSinal } from "./catalogo";
import { rotearSinal } from "./roteador";

export interface NovoSinal {
  tipo: TipoSinal;
  origem: string;
  chave: string;
  dados: Record<string, unknown>;
  validoAte?: Date;
}

export function sinalDaLoja(linha: SinalLoja): SinalDaLoja {
  if (!ehTipoSinal(linha.tipo)) throw new Error(`Sinal desconhecido: ${linha.tipo}`);
  return { id: linha.id, contaId: linha.contaId, tipo: linha.tipo, origem: linha.origem, chave: linha.chave, dados: (linha.dados as Record<string, unknown>) ?? {} };
}

export async function publicarSinal(contaId: string, novo: NovoSinal, agora: Date = new Date()): Promise<SinalDaLoja> {
  if (!ehTipoSinal(novo.tipo)) throw new Error(`Sinal desconhecido: ${novo.tipo}`);
  const validoAte = novo.validoAte ?? new Date(agora.getTime() + VALIDADE_SINAL_MS);
  const dados = novo.dados as Prisma.InputJsonValue;
  const linha = await prisma.sinalLoja.upsert({
    where: { contaId_chave: { contaId, chave: novo.chave } },
    create: { contaId, tipo: novo.tipo, origem: novo.origem.slice(0, 40), chave: novo.chave.slice(0, 200), dados, validoAte },
    update: { tipo: novo.tipo, origem: novo.origem.slice(0, 40), dados, validoAte },
  });
  const sinal = sinalDaLoja(linha);
  if (validoAte.getTime() > agora.getTime()) await rotearSinal(sinal);
  return sinal;
}

export async function sinaisValidos(contaId: string, tipo: TipoSinal, agora: Date = new Date()): Promise<SinalDaLoja[]> {
  const linhas = await prisma.sinalLoja.findMany({ where: { contaId, tipo, validoAte: { gt: agora } }, orderBy: { createdAt: "desc" }, take: 200 });
  return linhas.map(sinalDaLoja);
}
