import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("rotinas dos agentes no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let cron: typeof import("../cron");
  const sufixo = Date.now();
  const contaId = `teste-rotinas-${sufixo}`;
  const silenciosa = `teste-rotinas-sil-${sufixo}`;
  const emLote = `teste-rotinas-lote-${sufixo}`;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: `${contaId},${silenciosa},${emLote}`,
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    cron = await import("../cron");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    for (const id of [contaId, silenciosa, emLote]) {
      await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
      await prisma.agenteLoja.create({ data: { contaId: id, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    }
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId: silenciosa, ligada: true, silencioInicioMin: 22 * 60, silencioFimMin: 7 * 60 } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId: emLote, ligada: true } });
  });

  afterAll(async () => {
    const contas = [contaId, silenciosa, emLote];
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.agenteLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("garante as rotinas padrão dos agentes ligados", async () => {
    await cron.sincronizarRotinasDaConta(contaId, new Date("2026-12-09T10:50:00Z"));
    const rotinas = await prisma.rotinaAgente.findMany({ where: { contaId }, orderBy: { agente: "asc" } });
    expect(rotinas.map((r) => `${r.agente}:${r.chave}`)).toEqual(["kubo:resumo", "kubo:reuniao", "nina:buscar"]);
    expect(rotinas.find((r) => r.chave === "resumo")?.proximaEm.toISOString()).toBe("2026-12-09T11:00:00.000Z");
  });

  it("a rodada segue de lote em lote enquanto tem tempo e para quando o orçamento acaba", async () => {
    await cron.sincronizarRotinasDaConta(emLote, new Date("2026-12-09T10:50:00Z"));
    await prisma.rotinaAgente.updateMany({ where: { contaId: emLote }, data: { proximaEm: new Date("2026-12-09T11:00:00Z") } });
    const depois = new Date("2026-12-09T11:01:00Z");
    const primeira = await cron.rodarRotinas(depois, [emLote], { lote: 1, orcamentoMs: 0 });
    expect(primeira.enfileiradas).toBe(1);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: emLote, origem: "ROTINA" } })).toBe(1);
    const segunda = await cron.rodarRotinas(depois, [emLote], { lote: 1, orcamentoMs: 30_000 });
    expect(segunda.enfileiradas).toBe(2);
    expect(await prisma.rotinaAgente.count({ where: { contaId: emLote, proximaEm: { lte: depois } } })).toBe(0);
  });

  it("a rotina das 8h roda uma vez mesmo com dois crons", async () => {
    const oito = new Date("2026-12-09T11:02:00Z");
    await Promise.all([cron.rodarRotinas(oito, [contaId]), cron.rodarRotinas(oito, [contaId])]);
    const resumos = await prisma.trabalhoEquipeIa.findMany({ where: { contaId, tipo: "resumo_do_dia" } });
    expect(resumos).toHaveLength(1);
    expect(resumos[0].chaveIdempotencia).toBe("resumo:2026-12-09");
    const rotina = await prisma.rotinaAgente.findUniqueOrThrow({ where: { contaId_agente_chave: { contaId, agente: "kubo", chave: "resumo" } } });
    expect(rotina.proximaEm.toISOString()).toBe("2026-12-10T11:00:00.000Z");
  });

  it("o silêncio adia a rotina normal e não adia a urgente", async () => {
    const noite = new Date("2026-12-10T02:00:00Z");
    await cron.sincronizarRotinasDaConta(silenciosa, new Date("2026-12-09T11:30:00Z"));
    await prisma.rotinaAgente.updateMany({ where: { contaId: silenciosa }, data: { proximaEm: new Date("2026-12-10T01:59:00Z") } });
    await cron.rodarRotinas(noite, [silenciosa]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: silenciosa, tipo: "resumo_do_dia" } })).toBe(0);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: silenciosa, tipo: "buscar_perguntas" } })).toBe(1);
    const resumo = await prisma.rotinaAgente.findUniqueOrThrow({ where: { contaId_agente_chave: { contaId: silenciosa, agente: "kubo", chave: "resumo" } } });
    expect(resumo.proximaEm.toISOString()).toBe("2026-12-10T10:00:00.000Z");
  });

  it("agente desligado não roda rotina e a rotina dele sai da agenda", async () => {
    await prisma.agenteLoja.updateMany({ where: { contaId, agente: "nina" }, data: { ligado: false } });
    await prisma.rotinaAgente.updateMany({ where: { contaId, agente: "nina" }, data: { proximaEm: new Date("2026-12-09T11:00:00Z") } });
    const antes = await prisma.trabalhoEquipeIa.count({ where: { contaId, tipo: "buscar_perguntas" } });
    await cron.rodarRotinas(new Date("2026-12-09T11:20:00Z"), [contaId]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, tipo: "buscar_perguntas" } })).toBe(antes);
    expect((await prisma.rotinaAgente.findUniqueOrThrow({ where: { contaId_agente_chave: { contaId, agente: "nina", chave: "buscar" } } })).ativa).toBe(false);
  });
});
