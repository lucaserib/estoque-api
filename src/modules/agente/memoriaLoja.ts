import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface NotaDeCompraDaLoja {
  frete: boolean;
  ipi: boolean;
  st: boolean;
}

export interface MemoriaDaLoja {
  fornecedorPreferido?: { id: string; nome: string };
  notaCompra?: NotaDeCompraDaLoja;
  aliquota?: { competencia: string; aliquota: number };
  unidadeCompra?: { multiplicador: number };
}

export type ChaveMemoriaLoja = keyof MemoriaDaLoja;

const CHAVES: ChaveMemoriaLoja[] = ["fornecedorPreferido", "notaCompra", "aliquota", "unidadeCompra"];

export async function lerMemoriaDaLoja(contaId: string): Promise<MemoriaDaLoja> {
  const linhas = await prisma.preferenciaLoja.findMany({ where: { contaId, chave: { in: CHAVES } } }).catch(() => []);
  const memoria: MemoriaDaLoja = {};
  for (const linha of linhas) (memoria as Record<string, unknown>)[linha.chave] = linha.valor;
  return memoria;
}

export async function lembrar<K extends ChaveMemoriaLoja>(contaId: string, chave: K, valor: NonNullable<MemoriaDaLoja[K]>): Promise<void> {
  await prisma.preferenciaLoja.upsert({
    where: { contaId_chave: { contaId, chave } },
    create: { contaId, chave, valor: valor as unknown as Prisma.InputJsonValue },
    update: { valor: valor as unknown as Prisma.InputJsonValue },
  });
}
