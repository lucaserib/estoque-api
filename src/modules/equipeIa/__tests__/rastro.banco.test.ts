import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("rastro dos trabalhos no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let entrada: typeof import("../nina/entrada");
  let fila: typeof import("../fila");
  let processadores: typeof import("../processadores");
  let rastroAdmin: typeof import("@/modules/admin/equipeIa/rastro");
  const sufixo = Date.now();
  const contaId = `teste-rastro-${sufixo}`;
  const contaMlId = `teste-rastro-ml-${sufixo}`;
  const perguntaId = `66${String(sufixo).slice(-7)}`;
  const textoDoComprador = "Ela vem na cor azul? Sou a Joana Prado e quero dar de presente.";

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "0",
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
    rastroAdmin = await import("@/modules/admin/equipeIa/rastro");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-rastro-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_RASTRO", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMlId, mlItemId: `MLBRA${sufixo}`, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 7990, mlAvailableQuantity: 9, mlStatus: "active" } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    await prisma.loteCreditoIa.create({
      data: { contaId, origem: "COMPRA", quantidadeInicial: 50, quantidadeRestante: 50, validoAte: new Date(Date.now() + 30 * 86_400_000), chaveIdempotencia: `rastro:${sufixo}`, descricao: "teste" },
    });
    await prisma.perguntaMl.create({
      data: { contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: perguntaId, mlItemId: `MLBRA${sufixo}`, texto: textoDoComprador, status: "UNANSWERED", criadaNoMlEm: new Date(), textoApagarEm: new Date(Date.now() + 86_400_000) },
    });
  });

  afterAll(async () => {
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.documentoConhecimento.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("cada passo da Nina entra no rastro sem o texto do comprador", async () => {
    await entrada.receberAvisoDePergunta(contaMlId, `/questions/${perguntaId}`);
    await fila.processarFila({ processadores: processadores.PROCESSADORES, orcamentoMs: 10_000, contas: [contaId] });
    const trabalho = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, tipo: "responder_pergunta" } });
    const passos = await prisma.passoRastro.findMany({ where: { trabalhoId: trabalho.id }, orderBy: { id: "asc" } });
    expect(passos.map((p) => p.tipo)).toEqual(expect.arrayContaining(["CONTEXTO", "CHAMADA", "CONFERENCIA", "PROPOSTA"]));
    const tudo = JSON.stringify(passos.map((p) => p.resumo));
    expect(tudo).not.toMatch(/joana|prado|azul|presente/i);
    const chamada = passos.find((p) => p.tipo === "CHAMADA")!;
    expect(chamada.tokensEntrada).toBeGreaterThan(0);
  });

  it("a aprovação entra no rastro como execução", async () => {
    const executor = await import("../executor");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, status: "ABERTA" } });
    const resultado = await executor.executar(proposta.id, { aprovador: { id: contaId, role: "ADMIN" } });
    expect(resultado.status).toBe("SIMULADA");
    const passo = await prisma.passoRastro.findFirstOrThrow({ where: { trabalhoId: proposta.trabalhoId, tipo: "EXECUCAO" } });
    expect(passo.resumo).toContain("SIMULADA");
    const memoria = await prisma.documentoConhecimento.findUniqueOrThrow({ where: { origemTipo_origemId: { origemTipo: "RESPOSTA_APROVADA", origemId: proposta.id } } });
    expect(memoria).toMatchObject({ contaId, camada: "MEMORIA_LOJA" });
    expect(memoria.texto).toContain("Resposta aprovada:");
  });

  it("o admin lê o rastro em ordem e com o título do comprador oculto", async () => {
    const trabalho = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, tipo: "responder_pergunta" } });
    const rastro = await rastroAdmin.rastroDoTrabalho(trabalho.id);
    expect(rastro.trabalho.titulo).toBe("Pergunta do comprador (texto oculto)");
    expect(rastro.passos.length).toBeGreaterThanOrEqual(4);
    expect(rastro.passos.map((p) => p.ordem)).toEqual(rastro.passos.map((_, i) => i + 1));
    await expect(rastroAdmin.rastroDoTrabalho("nao-existe")).rejects.toThrow("não encontrado");
  });
});
