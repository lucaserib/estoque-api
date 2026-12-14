import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("vazão no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let vazao: typeof import("../vazao");
  const chave = `teste:${Date.now()}`;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    delete process.env.UPSTASH_REDIS_REST_URL;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    vazao = await import("../vazao");
  });

  afterAll(async () => {
    await prisma.baldeVazao.deleteMany({ where: { chave } });
    await prisma.$disconnect();
  });

  it("recusa acima do limite e libera na janela seguinte", async () => {
    const agora = new Date("2026-12-09T12:00:10Z");
    const respostas = await Promise.all([1, 2, 3, 4].map(() => vazao.reservarVazao(chave, 1, 3, 60_000, agora)));
    expect(respostas.filter(Boolean)).toHaveLength(3);
    expect(await vazao.reservarVazao(chave, 1, 3, 60_000, new Date("2026-12-09T12:00:50Z"))).toBe(false);
    expect(await vazao.reservarVazao(chave, 1, 3, 60_000, new Date("2026-12-09T12:01:00Z"))).toBe(true);
  });

  it("custo maior que o limite nunca passa", async () => {
    expect(await vazao.reservarVazao(`${chave}:grande`, 5, 3, 60_000, new Date())).toBe(false);
  });
});
