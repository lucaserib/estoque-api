import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("rotinas da loja e agenda da semana", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let daLoja: typeof import("../daLoja");
  let cron: typeof import("../cron");
  let agenda: typeof import("../../agendaDaSemana");
  let interpretar: typeof import("../rotinaDaLoja");
  const sufixo = Date.now();
  const contaId = `teste-rotina-loja-${sufixo}`;
  let contaMlId = "";
  const agora = new Date();

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      ML_PROVEDOR_FALSO: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      EMAIL_PROVEDOR: "console",
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    daLoja = await import("../daLoja");
    cron = await import("../cron");
    agenda = await import("../../agendaDaSemana");
    interpretar = await import("../rotinaDaLoja");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora } });
    await (await import("../../assinatura")).concederTesteDaEquipe(contaId);
    contaMlId = (await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `rot-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } })).id;
    await prisma.perguntaMl.createMany({
      data: [1, 2, 3].map((n) => ({ contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: `rq-${sufixo}-${n}`, mlItemId: `MLB${sufixo}`, texto: "Tem azul?", status: "UNANSWERED" as const, criadaNoMlEm: agora, textoApagarEm: new Date(agora.getTime() + 86_400_000) })),
    });
    const configuracao = await import("../../configuracao");
    await configuracao.ligarAgente(contaId, "nina", true, contaId);
    await configuracao.ligarAgente(contaId, "beto", true, contaId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.tarefa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("salvar a rotina da loja mostra o gasto do mês e respeita o limite de 10", async () => {
    const entendida = interpretar.interpretarRotina("todo dia às 9h me fala das perguntas sem resposta")!;
    const rotina = await daLoja.criarRotinaDaLoja(contaId, entendida, agora);
    expect(rotina).toMatchObject({ origem: "LOJA", agente: "nina", tipo: "rotina_da_loja", gastoEstimadoMesCentavos: 0, horaMin: 540 });
    expect(daLoja.previaDaRotina(entendida)).toMatchObject({ execucoesNoMes: 31, creditosNoMes: 0 });
    for (let n = 0; n < 9; n++) await daLoja.criarRotinaDaLoja(contaId, interpretar.interpretarRotina(`toda segunda o que está parado há ${30 + n} dias`)!, agora);
    await expect(daLoja.criarRotinaDaLoja(contaId, entendida, agora)).rejects.toBeInstanceOf(daLoja.RotinaDaLojaError);
    expect(await prisma.rotinaAgente.count({ where: { contaId, origem: "LOJA" } })).toBe(10);
  });

  it("na hora marcada o cron enfileira e o relatório sai por código, como evento e aviso", async () => {
    const rotina = await prisma.rotinaAgente.findFirstOrThrow({ where: { contaId, origem: "LOJA", agente: "nina" } });
    await cron.rodarRotinas(new Date(rotina.proximaEm.getTime() + 60_000), [contaId]);
    const trabalho = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, tipo: "rotina_da_loja", agente: "nina" } });
    expect(JSON.parse(trabalho.instrucao ?? "{}")).toMatchObject({ item: "sem_resposta" });
    const resultado = await daLoja.processarRotinaDaLoja(trabalho);
    expect(resultado).toMatchObject({ status: "CONCLUIDO", creditosGastos: 0 });
    expect((await prisma.eventoEquipeIa.findFirstOrThrow({ where: { contaId, agente: "nina", tipo: "RESUMO" }, orderBy: { id: "desc" } })).texto).toContain("3 perguntas sem resposta");
    expect(await prisma.notification.count({ where: { userId: contaId, title: { contains: "Perguntas sem resposta" } } })).toBe(1);
  });

  it("a agenda mostra a semana com as rotinas de cada agente, a da loja e o que já rodou", async () => {
    const semana = await agenda.montarAgenda(contaId, true, agora);
    expect(semana.dias).toHaveLength(7);
    const kubo = semana.linhas.find((l) => l.agente === "kubo")!;
    const indiceDeHoje = semana.dias.findIndex((d) => d.hoje);
    expect(kubo.dias.slice(indiceDeHoje).every((dia) => dia.some((o) => o.titulo === "Resumo do dia"))).toBe(true);
    expect(kubo.dias.slice(0, indiceDeHoje).every((dia) => dia.length === 0)).toBe(true);
    const nina = semana.linhas.find((l) => l.agente === "nina")!;
    expect(nina.dias.flat().some((o) => o.daLoja && o.titulo === "Perguntas sem resposta")).toBe(true);
    expect(semana.rotinasDaLoja).toHaveLength(10);
    expect(semana.rotinasDaLoja[0].gastoTexto).toContain("0 créditos");
  });

  it("apagar a rotina da loja tira da agenda", async () => {
    const rotina = await prisma.rotinaAgente.findFirstOrThrow({ where: { contaId, origem: "LOJA", agente: "beto" } });
    await daLoja.apagarRotinaDaLoja(contaId, rotina.id);
    expect(await prisma.rotinaAgente.count({ where: { contaId, origem: "LOJA" } })).toBe(9);
  });
});
