import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("faixas da fila no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let fila: typeof import("../fila");
  let vazao: typeof import("../vazao");
  const sufixo = Date.now();
  const contaA = `teste-faixa-a-${sufixo}`;
  const contaB = `teste-faixa-b-${sufixo}`;
  const contaC = `teste-faixa-c-${sufixo}`;
  const contas = [contaA, contaB, contaC];

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    fila = await import("../fila");
    vazao = await import("../vazao");
  });

  afterAll(async () => {
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.$disconnect();
  });

  const novo = (contaId: string, chave: string, extra: Partial<import("../fila").NovoTrabalho> = {}) =>
    fila.enfileirar({ contaId, agente: "nina", tipo: "teste", origem: "SISTEMA", chave, titulo: chave, textoEvento: null, ...extra });

  it("aviso do ML entra como urgente, ordem como normal e a faixa pedida é respeitada", async () => {
    expect((await novo(contaC, "aviso", { origem: "AVISO_ML" })).trabalho.faixa).toBe("URGENTE");
    expect((await novo(contaC, "ordem", { origem: "ORDEM" })).trabalho.faixa).toBe("NORMAL");
    expect((await novo(contaC, "lote", { faixa: "LOTE" })).trabalho.faixa).toBe("LOTE");
  });

  it("urgente passa na frente do lote com a fila cheia", async () => {
    for (let i = 0; i < 3; i++) await novo(contaA, `lote-${i}`, { faixa: "LOTE", prioridade: 9 });
    await novo(contaA, "urgente", { faixa: "URGENTE", prioridade: 0 });
    const [pego] = await fila.reservarTrabalhos(1, new Date(), { contas: [contaA] });
    expect(pego.chaveIdempotencia).toBe("urgente");
  });

  it("lote não roda com normal atrasado e volta a rodar quando o normal sai da fila", async () => {
    const atrasado = await novo(contaB, "normal-atrasado", { faixa: "NORMAL" });
    await prisma.trabalhoEquipeIa.update({ where: { id: atrasado.trabalho.id }, data: { createdAt: new Date(Date.now() - 10 * 60_000) } });
    await novo(contaB, "lote", { faixa: "LOTE", prioridade: 9 });
    const primeiros = await fila.reservarTrabalhos(3, new Date(), { contas: [contaB] });
    expect(primeiros.map((t) => t.chaveIdempotencia)).toEqual(["normal-atrasado"]);
    const depois = await fila.reservarTrabalhos(3, new Date(), { contas: [contaB] });
    expect(depois.map((t) => t.chaveIdempotencia)).toEqual(["lote"]);
  });

  it("limite de vazão devolve o trabalho para a fila pelo tempo pedido, sem gastar tentativa", async () => {
    const { trabalho } = await novo(contaC, "vazao", { tipo: "com_limite" });
    const agora = new Date();
    await fila.processarFila({
      contas: [contaC],
      orcamentoMs: 2_000,
      agora: () => agora,
      processadores: { com_limite: async () => { throw new vazao.LimiteDeVazaoError(30_000); }, teste: async () => ({ status: "CONCLUIDO" }) },
    });
    const depois = await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: { id: trabalho.id } });
    expect(depois.status).toBe("NA_FILA");
    expect(depois.tentativas).toBe(0);
    expect(depois.proximaTentativaEm?.getTime()).toBe(agora.getTime() + 30_000);
  });
});
