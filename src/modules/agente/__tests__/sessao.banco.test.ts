import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("confirmar, gravar e desfazer no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let sessao: typeof import("../sessao");
  let cadastro: typeof import("@/modules/cadastro/produtos");
  type Ctx = import("../tipos").ContextoAgente;
  const sufixo = Date.now();
  const donoId = `ses-dono-${sufixo}`;
  const vendasId = `ses-vendas-${sufixo}`;
  let admin: Ctx;
  let vendas: Ctx;
  let produtoId: string;
  let caroId: string;
  let fornecedorId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    sessao = await import("../sessao");
    cadastro = await import("@/modules/cadastro/produtos");
    await prisma.user.create({ data: { id: donoId, email: `${donoId}@t.local`, name: "Dona", role: "ADMIN" } });
    await prisma.user.create({ data: { id: vendasId, email: `${vendasId}@t.local`, name: "Vê", role: "VENDAS", contaId: donoId } });
    admin = { contaId: donoId, userId: donoId, papel: "ADMIN" };
    vendas = { contaId: donoId, userId: vendasId, papel: "VENDAS" };
    produtoId = (await prisma.produto.create({ data: { userId: donoId, nome: "Copo Térmico", sku: `COPO-${sufixo}`, precoVenda: 4990 } })).id;
    caroId = (await prisma.produto.create({ data: { userId: donoId, nome: "Tampa", sku: `TAMPA-${sufixo}`, precoVenda: 1000 } })).id;
    fornecedorId = (await prisma.fornecedor.create({ data: { userId: donoId, nome: "Distribuidora Norte" } })).id;
    await prisma.configuracaoGeral.create({ data: { userId: donoId, aliquotaImposto: 0.06 } });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { contaId: donoId } }).catch(() => undefined);
    await prisma.user.delete({ where: { id: donoId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  async function abrirNaPergunta(chave: string) {
    const aberta = await sessao.abrirSessao(admin, "BOTAO_TELA", { perguntaChave: chave });
    expect(aberta.pergunta?.chave).toBe(chave);
    return aberta;
  }

  it("resposta livre vira cartão com antes e depois, confirma uma vez só e desfaz", async () => {
    const aberta = await abrirNaPergunta(`custo:${produtoId}`);
    const resposta = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${produtoId}`,
      resposta: { tipo: "TEXTO", texto: "uns 12 reais, compro da Distribuidora Norte, chega em 10 dias" },
      canal: "TEXTO",
    });
    expect(resposta.cartao).not.toBeNull();
    const linhas = resposta.cartao!.itens.flatMap((i) => i.linhas);
    expect(linhas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rotulo: "Custo por unidade", antes: "vazio", depois: expect.stringMatching(/12,00/) }),
        expect.objectContaining({ rotulo: "Fornecedor", depois: "Distribuidora Norte (já cadastrado)" }),
        expect.objectContaining({ rotulo: "Prazo de entrega", antes: "vazio", depois: "10 dias" }),
      ])
    );
    expect(await prisma.produto.findUniqueOrThrow({ where: { id: produtoId } })).toMatchObject({ custoMedio: null });

    const [um, dois] = await Promise.all([
      sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId }),
      sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId }),
    ]);
    expect([um, dois].every((r) => r.sessaoId === aberta.sessaoId)).toBe(true);
    const produto = await prisma.produto.findUniqueOrThrow({ where: { id: produtoId }, include: { fornecedores: true } });
    expect(produto.custoMedio).toBe(1200);
    expect(produto.custoOrigem).toBe("MANUAL");
    expect(produto.fornecedores).toHaveLength(1);
    expect(produto.fornecedores[0]).toMatchObject({ fornecedorId, prazoEntregaDias: 10, principal: true });
    const alteracoes = await prisma.alteracaoAgente.findMany({ where: { propostaId: resposta.cartao!.propostaId } });
    expect(alteracoes.map((a) => a.status)).toEqual(["APLICADA", "APLICADA"]);
    expect(alteracoes.every((a) => a.interpretadoPor === "REGRA" && a.textoCliente?.includes("Distribuidora"))).toBe(true);

    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    expect(await prisma.produtoFornecedor.count({ where: { produtoId } })).toBe(1);

    const desfeito = await sessao.desfazer(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    expect(desfeito.desfeitas).toBe(2);
    const depois = await prisma.produto.findUniqueOrThrow({ where: { id: produtoId }, include: { fornecedores: true } });
    expect(depois.custoMedio).toBeNull();
    expect(depois.fornecedores).toHaveLength(0);
    const deNovo = await sessao.desfazer(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    expect(deNovo.mensagem).toBeNull();
  });

  it("não sobrescreve valor existente sem a escolha explícita de trocar", async () => {
    const aberta = await abrirNaPergunta("prazo-padrao");
    const resposta = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: "prazo-padrao",
      resposta: { tipo: "BOTAO", botaoId: "15" },
      canal: "BOTAO",
    });
    const item = resposta.cartao!.itens[0];
    expect(item.substitui).toBe(true);
    expect(item.linhas[0]).toMatchObject({ antes: "7 dias", depois: "15 dias", substitui: true });
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    expect((await prisma.configuracaoGeral.findUniqueOrThrow({ where: { userId: donoId } })).avgDeliveryDaysPadrao).toBe(7);
    expect((await prisma.alteracaoAgente.findFirstOrThrow({ where: { id: item.alteracaoId } })).status).toBe("DESCARTADA");

    await prisma.puloConfiguracao.deleteMany({ where: { contaId: donoId, perguntaChave: "prazo-padrao" } });
    const outra = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: "prazo-padrao",
      resposta: { tipo: "BOTAO", botaoId: "15" },
      canal: "BOTAO",
    });
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: outra.cartao!.propostaId, substituir: [outra.cartao!.itens[0].alteracaoId] });
    expect((await prisma.configuracaoGeral.findUniqueOrThrow({ where: { userId: donoId } })).avgDeliveryDaysPadrao).toBe(15);
  });

  it("valor fora do esperado exige confirmação extra", async () => {
    const aberta = await abrirNaPergunta(`custo:${caroId}`);
    const resposta = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${caroId}`,
      resposta: { tipo: "TEXTO", texto: "R$ 15" },
      canal: "TEXTO",
    });
    expect(resposta.cartao!.exigeConfirmacaoExtra).toBe(true);
    expect(resposta.cartao!.avisos.join(" ")).toMatch(/maior que o preço de venda/);
    await expect(sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId })).rejects.toMatchObject({ status: 409 });
    expect((await prisma.produto.findUniqueOrThrow({ where: { id: caroId } })).custoMedio).toBeNull();
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId, confirmoAvisos: true });
    expect((await prisma.produto.findUniqueOrThrow({ where: { id: caroId } })).custoMedio).toBe(1500);

    await cadastro.definirCustoManual({ contaId: donoId, userId: donoId, papel: "ADMIN", origem: "TELA" }, caroId, 900);
    await expect(sessao.desfazer(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId })).rejects.toMatchObject({
      status: 409,
      codigo: "MUDOU_DEPOIS",
    });
    expect((await prisma.produto.findUniqueOrThrow({ where: { id: caroId } })).custoMedio).toBe(900);
  });

  it("pular esconde a pergunta, e quem é de vendas não responde custo", async () => {
    const aberta = await sessao.abrirSessao(vendas, "BOLHA");
    expect(aberta.pergunta?.tipo === "custo").toBe(false);
    const recusada = await sessao.responder(vendas, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${caroId}`,
      resposta: { tipo: "TEXTO", texto: "10" },
      canal: "TEXTO",
    });
    expect(recusada.cartao).toBeNull();
    expect(recusada.mensagens.some((m) => /já foi resolvida/.test(m.conteudo))).toBe(true);

    const doAdmin = await sessao.abrirSessao(admin, "BOLHA");
    const proxima = doAdmin.pergunta!;
    const depois = await sessao.pular(admin, { sessaoId: doAdmin.sessaoId, perguntaChave: proxima.chave });
    expect(depois.pergunta?.chave).not.toBe(proxima.chave);
    expect(await prisma.puloConfiguracao.count({ where: { contaId: donoId, perguntaChave: proxima.chave } })).toBe(1);
  });

  it("formulário corrige a proposta e a correção vira nova proposta", async () => {
    const novo = (await cadastro.criarProdutoSimples({ contaId: donoId, userId: donoId, papel: "ADMIN", origem: "TELA" }, { nome: "Canudo", sku: `CANUDO-${sufixo}` })).alvoId;
    const aberta = await abrirNaPergunta(`custo:${novo}`);
    const primeira = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${novo}`,
      resposta: { tipo: "TEXTO", texto: "3,50" },
      canal: "TEXTO",
    });
    const correcao = await sessao.corrigir(admin, { sessaoId: aberta.sessaoId, propostaId: primeira.cartao!.propostaId });
    expect(correcao.formulario?.valores).toMatchObject({ custoMedio: 350 });
    const segunda = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${novo}`,
      resposta: { tipo: "FORMULARIO", campos: { custoMedio: 380 } },
      canal: "FORMULARIO",
    });
    expect(segunda.cartao!.itens[0].linhas[0].depois).toMatch(/3,80/);
    expect((await prisma.alteracaoAgente.findFirstOrThrow({ where: { propostaId: primeira.cartao!.propostaId } })).status).toBe("DESCARTADA");
  });

  it("reabrir a conversa traz o histórico, mantém o Desfazer e não repete a pergunta", async () => {
    const outroId = `ses-outro-${sufixo}`;
    await prisma.user.create({ data: { id: outroId, email: `${outroId}@t.local`, name: "Outra", role: "ADMIN", contaId: donoId } });
    const outro: Ctx = { contaId: donoId, userId: outroId, papel: "ADMIN" };
    const garrafaId = (
      await cadastro.criarProdutoSimples({ contaId: donoId, userId: outroId, papel: "ADMIN", origem: "TELA" }, { nome: "Garrafa", sku: `GAR-${sufixo}`, precoCentavos: 4990 })
    ).alvoId;
    const aberta = await sessao.abrirSessao(outro, "BOTAO_TELA", { perguntaChave: `custo:${garrafaId}` });
    const resposta = await sessao.responder(outro, {
      sessaoId: aberta.sessaoId,
      perguntaChave: `custo:${garrafaId}`,
      resposta: { tipo: "TEXTO", texto: "18 reais" },
      canal: "TEXTO",
    });
    await sessao.confirmar(outro, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });

    const reaberta = await sessao.abrirSessao(outro, "BOLHA");
    expect(reaberta.sessaoId).toBe(aberta.sessaoId);
    expect(reaberta.mensagens[0]).toMatchObject({ autor: "AGENTE", tipo: "TEXTO" });
    expect(reaberta.mensagens.some((m) => m.autor === "CLIENTE" && m.conteudo === "18 reais")).toBe(true);
    expect(reaberta.mensagens.find((m) => m.tipo === "RESULTADO")?.dados).toMatchObject({
      propostaId: resposta.cartao!.propostaId,
      podeDesfazer: true,
    });

    const perguntasGravadas = () => prisma.mensagemAgente.count({ where: { sessaoId: aberta.sessaoId, tipo: "PERGUNTA" } });
    const antes = await perguntasGravadas();
    const deNovo = await sessao.abrirSessao(outro, "BOLHA");
    expect(await perguntasGravadas()).toBe(antes);
    if (deNovo.pergunta) expect(deNovo.mensagens.at(-1)).toMatchObject({ tipo: "PERGUNTA", perguntaChave: deNovo.pergunta.chave });

    await sessao.desfazer(outro, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    const depois = await sessao.abrirSessao(outro, "BOLHA");
    expect(depois.mensagens.find((m) => m.tipo === "RESULTADO")?.dados).toMatchObject({ podeDesfazer: false });
  });
});
