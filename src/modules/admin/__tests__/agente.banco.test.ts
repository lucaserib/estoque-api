import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("admin do Kubo no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let admin: typeof import("../agente");
  let sessao: typeof import("@/modules/agente/sessao");
  let ajuda: typeof import("@/modules/agente/ajuda");
  const sufixo = Date.now();
  const contaId = `adm-ag-${sufixo}`;
  let produtoId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    admin = await import("../agente");
    sessao = await import("@/modules/agente/sessao");
    ajuda = await import("@/modules/agente/ajuda");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@t.local`, name: "Loja Admin", role: "ADMIN" } });
    produtoId = (await prisma.produto.create({ data: { userId: contaId, nome: "Garrafa Inox", sku: `GAR-${sufixo}` } })).id;
  });

  afterAll(async () => {
    await prisma.artigoAjuda.deleteMany({ where: { atualizadoPor: "equipe@skubo.test" } });
    await prisma.user.delete({ where: { id: contaId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("testar mostra a leitura e o cartão sem gravar nada", async () => {
    const resultado = await admin.testarResposta({ contaId, papel: "ADMIN", perguntaChave: `custo:${produtoId}`, texto: "uns 18 reais" });
    expect(resultado.interpretacao).toMatchObject({ intencao: "RESPOSTA", interpretadoPor: "REGRA", campos: { custoMedio: 1800 } });
    expect(resultado.plano[0].linhas[0]).toMatchObject({ antes: "vazio", depois: expect.stringMatching(/18,00/) });
    expect((await prisma.produto.findUniqueOrThrow({ where: { id: produtoId } })).custoMedio).toBeNull();
    expect(await prisma.alteracaoAgente.count({ where: { contaId } })).toBe(0);
  });

  it("visão geral e conversas enxergam a sessão; o admin desfaz a alteração", async () => {
    const contexto = { contaId, userId: contaId, papel: "ADMIN" as const };
    const aberta = await sessao.abrirSessao(contexto, "BOLHA", { perguntaChave: `custo:${produtoId}` });
    const resposta = await sessao.responder(contexto, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${produtoId}`,
      resposta: { tipo: "TEXTO", texto: "18" },
      canal: "TEXTO",
    });
    await sessao.confirmar(contexto, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });

    const visao = await admin.visaoGeralAgente(30);
    expect(visao.contasAtendidas).toBeGreaterThanOrEqual(1);
    expect(visao.respostasPorDia.at(-1)?.TEXTO).toBeGreaterThanOrEqual(1);
    expect(visao.resolvidasSemModeloPercentual).not.toBeNull();

    const lista = await admin.listarConversas({ busca: contaId });
    expect(lista.sessoes.map((s) => s.id)).toContain(aberta.sessaoId);
    const detalhe = await admin.detalharConversa(aberta.sessaoId);
    expect(detalhe.alteracoes.some((a) => a.status === "APLICADA")).toBe(true);

    const { auditoria } = await admin.desfazerAlteracaoPeloAdmin("equipe@skubo.test", aberta.sessaoId, resposta.cartao!.propostaId);
    expect(auditoria).toMatchObject({ acao: "AGENTE_ALTERACAO_DESFEITA", alvoId: resposta.cartao!.propostaId });
    expect((await prisma.produto.findUniqueOrThrow({ where: { id: produtoId } })).custoMedio).toBeNull();
    const desfeita = await prisma.alteracaoAgente.findFirstOrThrow({ where: { propostaId: resposta.cartao!.propostaId } });
    expect(desfeita).toMatchObject({ status: "DESFEITA", desfeitaPor: "equipe@skubo.test" });
  });

  it("dúvida vira artigo e o artigo entra na base da ajuda", async () => {
    const duvida = await prisma.duvidaAjuda.create({ data: { contaId, userId: contaId, pergunta: "Como emito etiqueta de envio?" } });
    const { resultado } = await admin.criarArtigo(
      "equipe@skubo.test",
      { pergunta: "Como emito etiqueta de envio?", resposta: "As etiquetas saem no Mercado Livre, em Vendas. O Skubo não emite etiqueta.", tags: ["etiqueta"], tela: null, ativo: true },
      duvida.id
    );
    expect(await prisma.duvidaAjuda.findUniqueOrThrow({ where: { id: duvida.id } })).toMatchObject({ status: "VIROU_ARTIGO", artigoId: resultado.id });
    const base = await ajuda.carregarBase();
    expect(base.some((a) => a.id === `artigo-${resultado.id}`)).toBe(true);
    await expect(
      admin.criarArtigo("equipe@skubo.test", { pergunta: "Oi", resposta: "curta", tags: [], tela: "https://fora.com", ativo: true })
    ).rejects.toThrow();
  });
});
