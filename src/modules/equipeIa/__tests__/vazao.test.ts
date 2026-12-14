import { describe, expect, it } from "vitest";
import { criarVazaoRedis, esperaAteAJanelaSeguinte, LimiteDeVazaoError } from "../vazao";

function redisDeMemoria() {
  const valores = new Map<string, number>();
  return {
    valores,
    async incrby(chave: string, n: number) {
      const novo = (valores.get(chave) ?? 0) + n;
      valores.set(chave, novo);
      return novo;
    },
    async decrby(chave: string, n: number) {
      const novo = (valores.get(chave) ?? 0) - n;
      valores.set(chave, novo);
      return novo;
    },
    async expire() {
      return 1;
    },
  };
}

describe("vazão", () => {
  it("no Redis recusa acima do limite, devolve o que contou e libera na janela seguinte", async () => {
    const redis = redisDeMemoria();
    const reservar = criarVazaoRedis(redis);
    const agora = new Date("2026-12-09T12:00:10Z");
    expect(await reservar("ml:app", 1, 2, 1_000, agora)).toBe(true);
    expect(await reservar("ml:app", 1, 2, 1_000, agora)).toBe(true);
    expect(await reservar("ml:app", 1, 2, 1_000, agora)).toBe(false);
    expect([...redis.valores.values()]).toEqual([2]);
    expect(await reservar("ml:app", 1, 2, 1_000, new Date("2026-12-09T12:00:11Z"))).toBe(true);
  });

  it("a espera vai até o começo da janela seguinte", () => {
    expect(esperaAteAJanelaSeguinte(60_000, new Date("2026-12-09T12:00:50Z"))).toBe(10_000);
    expect(new LimiteDeVazaoError(7_000).esperaMs).toBe(7_000);
  });
});
