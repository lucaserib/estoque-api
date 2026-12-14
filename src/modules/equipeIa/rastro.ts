import type { TipoPassoRastro } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export interface NovoPasso {
  trabalhoId: string | null;
  contaId: string;
  tipo: TipoPassoRastro;
  inicio: Date;
  duracaoMs: number;
  ok: boolean;
  resumo: string;
  tokensEntrada?: number;
  tokensSaida?: number;
  tokensCacheLeitura?: number;
  custoMicro?: number;
}

const PADROES_OCULTOS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi,
  /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,
  /\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/g,
  /\b\d{8,}\b/g,
];

export function limparResumo(texto: string): string {
  return PADROES_OCULTOS.reduce((atual, padrao) => atual.replace(padrao, "[oculto]"), texto).slice(0, 200);
}

export async function registrarPasso(passo: NovoPasso): Promise<void> {
  if (!passo.trabalhoId) return;
  await prisma.passoRastro
    .create({
      data: {
        trabalhoId: passo.trabalhoId,
        contaId: passo.contaId,
        tipo: passo.tipo,
        inicio: passo.inicio,
        duracaoMs: Math.max(0, Math.round(passo.duracaoMs)),
        ok: passo.ok,
        resumo: limparResumo(passo.resumo),
        tokensEntrada: passo.tokensEntrada ?? 0,
        tokensSaida: passo.tokensSaida ?? 0,
        tokensCacheLeitura: passo.tokensCacheLeitura ?? 0,
        custoMicro: BigInt(Math.round(passo.custoMicro ?? 0)),
      },
    })
    .catch(() => undefined);
}

export async function comRastro<T>(
  onde: { trabalhoId: string | null; contaId: string },
  tipo: TipoPassoRastro,
  fazer: () => Promise<T>,
  resumir: (resultado: T) => string
): Promise<T> {
  const inicio = new Date();
  try {
    const resultado = await fazer();
    await registrarPasso({ ...onde, tipo, inicio, duracaoMs: Date.now() - inicio.getTime(), ok: true, resumo: resumir(resultado) });
    return resultado;
  } catch (erro) {
    await registrarPasso({ ...onde, tipo, inicio, duracaoMs: Date.now() - inicio.getTime(), ok: false, resumo: erro instanceof Error ? erro.name : "erro" });
    throw erro;
  }
}
