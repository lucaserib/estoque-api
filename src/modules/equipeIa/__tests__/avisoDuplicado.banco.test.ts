import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("aviso do ML repetido e pergunta respondida pelo celular", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let entrada: typeof import("../nina/entrada");
  let fila: typeof import("../fila");
  let processadores: typeof import("../processadores");
  let executor: typeof import("../executor");
  let ml: typeof import("../clienteMl");
  const sufixo = Date.now();
  const contaId = `teste-aviso-${sufixo}`;
  const contaMlId = `teste-aviso-ml-${sufixo}`;
  const perguntaId = `77${String(sufixo).slice(-7)}`;

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
      IA_PROVEDOR_FALSO: "1",
      EMAIL_PROVEDOR: "console",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
      IA_PRECO_ENTRADA_MTOK: "2",
      IA_PRECO_SAIDA_MTOK: "10",
      IA_PRECO_CACHE_LEITURA_MTOK: "0.1",
      IA_PRECO_CACHE_ESCRITA_MTOK: "2.5",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    entrada = await import("../nina/entrada");
    fila = await import("../fila");
    processadores = await import("../processadores");
    executor = await import("../executor");
    ml = await import("../clienteMl");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-aviso-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_AVISO", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMlId, mlItemId: `MLBAV${sufixo}`, mlTitle: "Luminária de mesa LED", mlPrice: 8990, mlAvailableQuantity: 8, mlStatus: "active" } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    await prisma.loteCreditoIa.create({
      data: { contaId, origem: "COMPRA", quantidadeInicial: 50, quantidadeRestante: 50, validoAte: new Date(Date.now() + 30 * 86_400_000), chaveIdempotencia: `aviso:${sufixo}`, descricao: "teste" },
    });
    await prisma.perguntaMl.create({
      data: { contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: perguntaId, mlItemId: `MLBAV${sufixo}`, texto: "Tem estoque?", status: "UNANSWERED", criadaNoMlEm: new Date(), textoApagarEm: new Date(Date.now() + 86_400_000) },
    });
  });

  afterAll(async () => {
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.execucaoMl.deleteMany({ where: { contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("dois avisos da mesma pergunta viram um trabalho só", async () => {
    await Promise.all([entrada.receberAvisoDePergunta(contaMlId, `/questions/${perguntaId}`), entrada.receberAvisoDePergunta(contaMlId, `/questions/${perguntaId}`)]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, tipo: "responder_pergunta" } })).toBe(1);
  });

  it("pergunta respondida pelo celular antes da aprovação não é publicada de novo", async () => {
    await fila.processarFila({ processadores: processadores.PROCESSADORES, orcamentoMs: 10_000, contas: [contaId] });
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, status: "ABERTA" } });
    ml.estadoDoMlFalso().respostas.set(ml.chaveDoMlFalso(contaMlId, perguntaId), "Temos sim, respondido pelo celular.");
    const resultado = await executor.executar(proposta.id, { aprovador: { id: contaId, role: "ADMIN" } });
    expect(resultado.status).toBe("EXPIRADA");
    expect(resultado.mensagem).toContain("já foi respondida");
    expect(await prisma.execucaoMl.count({ where: { contaId } })).toBe(0);
    expect(ml.estadoDoMlFalso().respostas.get(ml.chaveDoMlFalso(contaMlId, perguntaId))).toBe("Temos sim, respondido pelo celular.");
  });

  it("um aviso atrasado da pergunta já respondida não cria trabalho novo", async () => {
    const antes = await prisma.trabalhoEquipeIa.count({ where: { contaId } });
    expect(await entrada.receberAvisoDePergunta(contaMlId, `/questions/${perguntaId}`)).toBe(false);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId } })).toBe(antes);
  });
});
