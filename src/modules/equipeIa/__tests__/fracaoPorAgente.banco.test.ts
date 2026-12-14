import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("fatia do orçamento por agente no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let cron: typeof import("../rotinas/cron");
  let orcamento: typeof import("../orcamento");
  let plano: typeof import("../plano");
  const contaId = `teste-fracao-${Date.now()}`;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    cron = await import("../rotinas/cron");
    orcamento = await import("../orcamento");
    plano = await import("../plano");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
  });

  afterAll(async () => {
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("agente acima da fatia não roda rotina normal, mas a rotina urgente segue", async () => {
    const agora = new Date();
    const doPlano = await plano.planoDaConta(contaId, agora);
    const fatiaDoKubo = doPlano.tetoMicro * doPlano.oferta.fracaoPorAgente.kubo;
    await prisma.usoIa.create({ data: { userId: contaId, recurso: "EQUIPE_ORDEM", modelo: "claude-sonnet-5-5", duracaoMs: 1, sucesso: true, agente: "kubo", custoMicroCentavos: BigInt(Math.ceil(fatiaDoKubo) + 1) } });
    await prisma.usoIa.create({ data: { userId: contaId, recurso: "EQUIPE_RESPOSTA", modelo: "claude-haiku-5-5", duracaoMs: 1, sucesso: true, agente: "nina", custoMicroCentavos: BigInt(Math.ceil(doPlano.tetoMicro)) } });
    expect(await orcamento.agenteAcimaDaFatia(contaId, "kubo", agora)).toBe(true);
    await cron.sincronizarRotinasDaConta(contaId, new Date(agora.getTime() - 3 * 86_400_000));
    await prisma.rotinaAgente.updateMany({ where: { contaId }, data: { proximaEm: new Date(agora.getTime() - 60_000) } });
    await cron.rodarRotinas(agora, [contaId]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, tipo: "resumo_do_dia" } })).toBe(0);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, tipo: "buscar_perguntas" } })).toBe(1);
    const resumo = await prisma.rotinaAgente.findUniqueOrThrow({ where: { contaId_agente_chave: { contaId, agente: "kubo", chave: "resumo" } } });
    expect(resumo.proximaEm.getTime()).toBeGreaterThan(agora.getTime());
  });

  it("a fatia padrão soma 100% entre os sete agentes", async () => {
    const { OFERTA_PADRAO } = await import("../oferta");
    const soma = Object.values(OFERTA_PADRAO.fracaoPorAgente).reduce((total, valor) => total + valor, 0);
    expect(Math.round(soma * 100)).toBe(100);
    expect(Object.keys(OFERTA_PADRAO.fracaoPorAgente).sort()).toEqual(["beto", "caio", "duda", "kubo", "lia", "nina", "teo"]);
  });
});
