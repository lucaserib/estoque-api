import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";

export class LimiteDeVazaoError extends Error {
  readonly esperaMs: number;
  constructor(esperaMs: number) {
    super(`Limite de vazão: tentar de novo em ${Math.ceil(esperaMs / 1000)} s.`);
    this.name = "LimiteDeVazaoError";
    this.esperaMs = Math.max(0, Math.round(esperaMs));
  }
}

export const VAZAO_PADRAO = { anthropicPorMinuto: 50, mlAppPorSegundo: 10, mlVendedorPorSegundo: 2 };

const limite = (maximo: number) => z.number().int().min(1).max(maximo);

export const vazaoSchema = z.object({ anthropicPorMinuto: limite(100_000), mlAppPorSegundo: limite(1_000), mlVendedorPorSegundo: limite(100) });

export type LimitesDeVazao = z.infer<typeof vazaoSchema>;

export function lerVazao(valor: unknown): LimitesDeVazao {
  const bruto = valor && typeof valor === "object" ? (valor as Record<string, unknown>) : {};
  const lido = (chave: keyof LimitesDeVazao) => {
    const campo = vazaoSchema.shape[chave].safeParse(bruto[chave]);
    return campo.success ? campo.data : VAZAO_PADRAO[chave];
  };
  return { anthropicPorMinuto: lido("anthropicPorMinuto"), mlAppPorSegundo: lido("mlAppPorSegundo"), mlVendedorPorSegundo: lido("mlVendedorPorSegundo") };
}

export function esperaDoRetryAfter(cabecalho: string | null, padraoMs = 60_000): number {
  const segundos = Number(cabecalho);
  return Number.isFinite(segundos) && segundos > 0 ? Math.min(segundos, 3600) * 1000 : padraoMs;
}

export function esperaAteAJanelaSeguinte(janelaMs: number, agora: Date = new Date()): number {
  return janelaMs - (agora.getTime() % janelaMs);
}

export type ReservarVazao = (chave: string, custo: number, limite: number, janelaMs?: number, agora?: Date) => Promise<boolean>;

interface RedisMinimo {
  incrby(chave: string, n: number): Promise<number>;
  decrby(chave: string, n: number): Promise<number>;
  expire(chave: string, segundos: number): Promise<unknown>;
}

export function criarVazaoRedis(cliente: RedisMinimo): ReservarVazao {
  return async (chave, custo, limite, janelaMs = 60_000, agora = new Date()) => {
    if (custo > limite) return false;
    const balde = `vazao:${chave}:${Math.floor(agora.getTime() / janelaMs)}`;
    const valor = await cliente.incrby(balde, custo);
    if (valor === custo) await cliente.expire(balde, Math.ceil((janelaMs * 2) / 1000));
    if (valor <= limite) return true;
    await cliente.decrby(balde, custo);
    return false;
  };
}

const reservarNoPostgres: ReservarVazao = async (chave, custo, limite, janelaMs = 60_000, agora = new Date()) => {
  if (custo > limite) return false;
  const janela = BigInt(Math.floor(agora.getTime() / janelaMs));
  const linhas = await prisma.$queryRaw<{ usados: number }[]>`
    INSERT INTO "baldes_vazao" ("chave", "janela", "usados") VALUES (${chave}, ${janela}, ${custo})
    ON CONFLICT ("chave") DO UPDATE SET
      "usados" = CASE WHEN "baldes_vazao"."janela" = EXCLUDED."janela" THEN "baldes_vazao"."usados" + EXCLUDED."usados" ELSE EXCLUDED."usados" END,
      "janela" = EXCLUDED."janela"
    WHERE EXCLUDED."janela" > "baldes_vazao"."janela"
       OR (EXCLUDED."janela" = "baldes_vazao"."janela" AND "baldes_vazao"."usados" + EXCLUDED."usados" <= ${limite})
    RETURNING "usados"`;
  return linhas.length > 0;
};

const reservarNoRedis = redis ? criarVazaoRedis(redis) : null;

export const reservarVazao: ReservarVazao = (chave, custo, limite, janelaMs, agora) =>
  (reservarNoRedis ?? reservarNoPostgres)(chave, custo, limite, janelaMs, agora);

export async function exigirVazao(chave: string, limite: number, janelaMs: number, agora: Date = new Date()): Promise<void> {
  if (!(await reservarVazao(chave, 1, limite, janelaMs, agora))) throw new LimiteDeVazaoError(esperaAteAJanelaSeguinte(janelaMs, agora));
}
