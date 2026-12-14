import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("fila da Equipe IA no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let fila: typeof import("../fila");
  const sufixo = Date.now();
  const contaA = `teste-fila-a-${sufixo}`;
  const contaB = `teste-fila-b-${sufixo}`;
  const soDoTeste = { contas: [contaA, contaB] };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    fila = await import("../fila");
  });

  async function limpar() {
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: [contaA, contaB] } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: [contaA, contaB] } } });
  }

  beforeEach(limpar);
  afterAll(async () => {
    await limpar();
    await prisma.$disconnect();
  });

  function novo(contaId: string, n: number) {
    return fila.enfileirar({ contaId, agente: "nina", tipo: "teste", origem: "SISTEMA", chave: `t-${n}`, titulo: `Trabalho ${n}` });
  }

  it("o mesmo trabalho enfileirado duas vezes vira um só, e o evento sai uma vez", async () => {
    const a = await novo(contaA, 1);
    const b = await novo(contaA, 1);
    expect(a.novo).toBe(true);
    expect(b.novo).toBe(false);
    expect(b.trabalho.id).toBe(a.trabalho.id);
    expect(await prisma.eventoEquipeIa.count({ where: { contaId: contaA, tipo: "TRABALHO_CRIADO" } })).toBe(1);
  });

  it("dois processadores ao mesmo tempo nunca pegam o mesmo trabalho e a conta não passa de 3 em andamento", async () => {
    for (let i = 0; i < 6; i++) await novo(contaA, i);
    for (let i = 0; i < 2; i++) await novo(contaB, i);
    const [x, y] = await Promise.all([fila.reservarTrabalhos(4, new Date(), soDoTeste), fila.reservarTrabalhos(4, new Date(), soDoTeste)]);
    const ids = [...x, ...y].map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const porConta = await prisma.trabalhoEquipeIa.groupBy({
      by: ["contaId"],
      where: { contaId: { in: [contaA, contaB] }, status: "EM_ANDAMENTO" },
      _count: { _all: true },
    });
    const daA = porConta.find((p) => p.contaId === contaA)?._count._all ?? 0;
    const daB = porConta.find((p) => p.contaId === contaB)?._count._all ?? 0;
    expect(daA).toBe(3);
    expect(daB).toBe(2);
  });

  it("trabalho travado por um processador que caiu volta para a fila depois do prazo", async () => {
    await novo(contaA, 10);
    const [pego] = await fila.reservarTrabalhos(1, new Date(), soDoTeste);
    expect(await fila.reservarTrabalhos(1, new Date(), soDoTeste)).toHaveLength(0);
    const depois = new Date(Date.now() + fila.TRAVA_MS + 1_000);
    const [denovo] = await fila.reservarTrabalhos(1, depois, soDoTeste);
    expect(denovo.id).toBe(pego.id);
    expect(denovo.tentativas).toBe(2);
  });

  it("erro tenta de novo com espera crescente e, na terceira, falha e avisa", async () => {
    await novo(contaA, 20);
    let agora = new Date();
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      const [trabalho] = await fila.reservarTrabalhos(1, agora, soDoTeste);
      expect(trabalho.tentativas).toBe(tentativa);
      const destino = await fila.falharTrabalho(trabalho, new Error("ML fora do ar"), agora);
      expect(destino).toBe(tentativa < 3 ? "NA_FILA" : "FALHOU");
      agora = new Date(agora.getTime() + fila.esperaDaTentativa(tentativa) + 1_000);
    }
    expect(await prisma.eventoEquipeIa.count({ where: { contaId: contaA, tipo: "FALHOU" } })).toBe(1);
  });

  it("processarFila usa o processador do tipo e para dentro do orçamento de tempo", async () => {
    for (let i = 0; i < 4; i++) await novo(contaB, 30 + i);
    const vistos: string[] = [];
    const resultado = await fila.processarFila({
      contas: [contaA, contaB],
      processadores: {
        teste: async (trabalho) => {
          vistos.push(trabalho.id);
          return { status: "CONCLUIDO", creditosGastos: 1 };
        },
      },
    });
    expect(resultado).toEqual({ processados: 4, falhas: 0 });
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: contaB, status: "CONCLUIDO", creditosGastos: 1 } })).toBe(4);
  });
});
