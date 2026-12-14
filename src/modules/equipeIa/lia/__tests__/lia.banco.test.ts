import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Lia, anúncios", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let lia: typeof import("../processadores");
  let decisoes: typeof import("../../decisoes");
  let executor: typeof import("../../executor");
  let clienteMl: typeof import("../../clienteMl");
  let pedidos: typeof import("../../quadro/pedidos");
  const sufixo = Date.now();
  const contaId = `teste-lia-${sufixo}`;
  const mlItemId = `MLB${sufixo}`;
  let contaMlId = "";
  const dono = { id: contaId, role: "ADMIN" as const };

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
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
    lia = await import("../processadores");
    decisoes = await import("../../decisoes");
    executor = await import("../../executor");
    clienteMl = await import("../../clienteMl");
    pedidos = await import("../../quadro/pedidos");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await (await import("../../assinatura")).concederTesteDaEquipe(contaId);
    contaMlId = (await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `lia-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } })).id;
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMlId, mlItemId, mlTitle: "Garrafa térmica inox 1 litro com tampa", mlPrice: 7990, mlAvailableQuantity: 12, mlStatus: "active" } });
    await prisma.perguntaMl.create({
      data: { contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: `q-${sufixo}`, mlItemId, texto: "Mantém quente por quanto tempo?", resposta: "Mantém quente por até 12 horas.", status: "ANSWERED", criadaNoMlEm: new Date(), textoApagarEm: new Date(Date.now() + 86_400_000) },
    });
    const configuracao = await import("../../configuracao");
    await configuracao.ligarAgente(contaId, "lia", true, contaId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.execucaoMl.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
    await prisma.tarefa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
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

  const trabalho = (chave: string, tipo = "revisao_fichas", extra: Record<string, unknown> = {}) =>
    prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "lia", tipo, origem: "ROTINA", chaveIdempotencia: `${chave}-${sufixo}`, titulo: "Lia", status: "EM_ANDAMENTO", ...extra } });

  it("descrição curta vira proposta com antes e depois, só com fatos, e anúncio sem foto vira tarefa", async () => {
    const resultado = await lia.processarRevisao(await trabalho("revisao"));
    expect(resultado.status).toBe("ESPERANDO_PESSOA");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", tipoAcao: "ATUALIZAR_DESCRICAO" } });
    expect((proposta.antes as Record<string, unknown>).texto).toBe("");
    expect(String((proposta.depois as Record<string, unknown>).texto)).toContain("Mantém quente por até 12 horas.");
    expect(await prisma.tarefa.count({ where: { contaId, agenteEquipe: "lia", titulo: { startsWith: "Fotos em" } } })).toBe(1);
  });

  it("publicar escreve a descrição e desfazer em 24 h volta a de antes", async () => {
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", tipoAcao: "ATUALIZAR_DESCRICAO", status: "ABERTA" } });
    expect((await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: dono })).status).toBe("EXECUTADA");
    const chave = clienteMl.chaveDoMlFalso(contaMlId, mlItemId);
    expect(clienteMl.estadoDoMlFalso().descricoes.get(chave)).toContain("Perguntas frequentes");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).desfazerAte).not.toBeNull();
    expect((await executor.desfazer(contaId, proposta.id, dono)).status).toBe("DESFEITA");
    expect(clienteMl.estadoDoMlFalso().descricoes.get(chave)).toBe("");
    expect((await executor.desfazer(contaId, proposta.id, dono)).status).toBe("RECUSADA");
  });

  it("desfazer recusa quando a descrição mudou depois da Lia", async () => {
    const chave = clienteMl.chaveDoMlFalso(contaMlId, mlItemId);
    clienteMl.estadoDoMlFalso().descricoes.set(chave, "");
    await lia.processarRevisao(await trabalho("revisao-2"));
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", tipoAcao: "ATUALIZAR_DESCRICAO", status: "ABERTA" } });
    await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: dono });
    clienteMl.estadoDoMlFalso().descricoes.set(chave, "A loja escreveu outra coisa.");
    const resultado = await executor.desfazer(contaId, proposta.id, dono);
    expect(resultado.status).toBe("RECUSADA");
    expect(clienteMl.estadoDoMlFalso().descricoes.get(chave)).toBe("A loja escreveu outra coisa.");
  });

  it("o pedido do Caio vira trabalho da Lia, que põe o aviso no começo da descrição", async () => {
    const resultado = await pedidos.pedirAoAgente({ contaId, de: "caio", para: "lia", tipo: "FICHA_PRECISA_AVISO", dados: { mlItemId, aviso: "Confira a voltagem antes de comprar." }, motivo: "3 reclamações", profundidade: 1, chave: `aviso-${sufixo}` });
    expect(resultado.status).toBe("ACEITO");
    const doPedido = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", tipo: "ficha_pedida" } });
    expect((await lia.processarPedidoFicha(doPedido)).status).toBe("ESPERANDO_PESSOA");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", trabalhoId: doPedido.id } });
    expect(String((proposta.depois as Record<string, unknown>).texto).startsWith("Confira a voltagem antes de comprar.")).toBe(true);
  });
});
