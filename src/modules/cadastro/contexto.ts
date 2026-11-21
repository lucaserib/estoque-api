import { NextResponse } from "next/server";
import type { UserRole } from "@prisma/client";
import { prisma, type ClienteTransacao } from "@/lib/prisma";
import { createCacheKey, mlCache } from "@/lib/cache";
import { atualizarCustoDasVendasAposMudanca } from "@/modules/financeiro/ingestao/sincronizador";
import { invalidarCacheFinanceiro } from "@/modules/financeiro/relatorios/cache";

export type OrigemCadastro = "TELA" | "AGENTE" | "IMPORTACAO";

export interface ContextoCadastro {
  contaId: string;
  userId: string;
  papel: UserRole;
  origem: OrigemCadastro;
}

export type Instantaneo = Record<string, unknown>;

export interface ResultadoCadastro<T extends Instantaneo = Instantaneo> {
  alvoId: string;
  antes: T;
  depois: T;
}

export class ErroCadastro extends Error {
  constructor(
    mensagem: string,
    readonly status: 400 | 404 | 409 = 400,
    readonly campo?: string
  ) {
    super(mensagem);
    this.name = "ErroCadastro";
  }
}

export class EfeitosCadastro {
  readonly produtosComCusto = new Set<string>();
  pendencias = false;
  financeiro = false;
}

export interface OpcoesCadastro {
  db?: ClienteTransacao;
  efeitos?: EfeitosCadastro;
}

const PAPEIS: UserRole[] = ["ADMIN", "COMPRAS", "ESTOQUE", "VENDAS", "LEITURA"];

export async function invalidarCachesDeConfiguracao(contaId: string): Promise<void> {
  await Promise.all([
    mlCache.delete(createCacheKey("pendencias", contaId)),
    mlCache.delete(createCacheKey("onboarding", contaId)),
    ...PAPEIS.map((papel) => mlCache.delete(createCacheKey("agente-fila", contaId, papel))),
  ]).catch(() => undefined);
}

export async function aplicarEfeitos(contaId: string, efeitos: EfeitosCadastro): Promise<void> {
  if (efeitos.produtosComCusto.size > 0) {
    await atualizarCustoDasVendasAposMudanca(contaId, [...efeitos.produtosComCusto]);
  }
  if (efeitos.financeiro || efeitos.produtosComCusto.size > 0) {
    await invalidarCacheFinanceiro(contaId).catch(() => undefined);
  }
  if (efeitos.pendencias || efeitos.produtosComCusto.size > 0 || efeitos.financeiro) {
    await invalidarCachesDeConfiguracao(contaId);
  }
}

export async function executarCadastro<T>(
  contexto: ContextoCadastro,
  opcoes: OpcoesCadastro | undefined,
  trabalho: (db: ClienteTransacao, efeitos: EfeitosCadastro) => Promise<T>
): Promise<T> {
  const efeitos = opcoes?.efeitos ?? new EfeitosCadastro();
  const resultado = await trabalho(opcoes?.db ?? prisma, efeitos);
  if (!opcoes?.efeitos) await aplicarEfeitos(contexto.contaId, efeitos);
  return resultado;
}

export function centavosValidos(valor: unknown, campo: string, maximo = 100_000_000): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor > maximo) {
    throw new ErroCadastro(`${campo} precisa ser um valor entre R$ 0,00 e R$ ${(maximo / 100).toLocaleString("pt-BR")}.`, 400, campo);
  }
  return Math.round(valor);
}

export function diasValidos(valor: unknown, campo: string, minimo = 1, maximo = 365): number {
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new ErroCadastro(`${campo} precisa ser um número inteiro entre ${minimo} e ${maximo}.`, 400, campo);
  }
  return valor;
}

export function respostaErroCadastro(error: unknown): NextResponse | null {
  if (error instanceof ErroCadastro) {
    return NextResponse.json({ error: error.message, campo: error.campo ?? null }, { status: error.status });
  }
  return null;
}
