import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("modo Ajuda no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let ajuda: typeof import("../ajuda");
  let sessao: typeof import("../sessao");
  let retencao: typeof import("../retencao");
  type Ctx = import("../tipos").ContextoAgente;
  const sufixo = Date.now();
  const contaId = `aj-conta-${sufixo}`;
  const adminEmail = `admin-aj-${sufixo}@t.local`;
  let contexto: Ctx;
  const ambiente = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    process.env.PLATFORM_ADMIN_EMAILS = adminEmail;
    process.env.EMAIL_PROVEDOR = "console";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    ajuda = await import("../ajuda");
    sessao = await import("../sessao");
    retencao = await import("../retencao");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@t.local`, name: "Rita Loja", role: "ADMIN" } });
    contexto = { contaId, userId: contaId, papel: "ADMIN" };
    ajuda.limparCacheBaseAjuda();
  });

  afterAll(async () => {
    await prisma.emailEnviado.deleteMany({ where: { OR: [{ para: adminEmail }, { para: `${contaId}@t.local` }] } });
    await prisma.user.delete({ where: { id: contaId } }).catch(() => undefined);
    await prisma.$disconnect();
    process.env = ambiente;
  });

  it("a base tem as 75 perguntas frequentes (30 da Equipe IA, 5 da data limite) e as seções do manual, sem travessão nas perguntas", async () => {
    const base = await ajuda.carregarBase();
    const faq = base.filter((a) => a.id.startsWith("faq-"));
    expect(faq).toHaveLength(75);
    expect(faq.find((a) => a.titulo === "Até quando preciso mandar um produto ao Full?")?.tela).toBe("/reposicao");
    expect(faq.find((a) => a.titulo === "Como converso com os números da loja na Claude?")?.tela).toBe("/conector");
    expect(base.some((a) => a.id.startsWith("manual-"))).toBe(true);
    expect(faq.every((a) => !/[—–]/.test(a.texto + a.titulo))).toBe(true);
    expect(faq.find((a) => a.titulo === "Como conecto o Bling?")?.tela).toBe("/integracoes");
  });

  it("responde com o artigo da base e mostra de onde veio", async () => {
    const aberta = await sessao.abrirSessao(contexto, "BOLHA");
    const resposta = await ajuda.responderAjuda(contexto, { pergunta: "Como conecto o Bling?", sessaoId: aberta.sessaoId });
    expect(resposta).toMatchObject({ tipo: "RESPOSTA", fonte: { titulo: "Como conecto o Bling?" }, tela: "/integracoes", porModelo: true });
    expect(resposta.texto).toMatch(/Integrações/);
    const mensagens = await prisma.mensagemAgente.findMany({ where: { sessaoId: aberta.sessaoId, tipo: "AJUDA" } });
    expect(mensagens.map((m) => m.autor)).toEqual(expect.arrayContaining(["CLIENTE", "AGENTE"]));
    expect(await prisma.usoIa.count({ where: { userId: contaId, recurso: "AGENTE_SUPORTE", versaoPrompt: ajuda.VERSAO_PROMPT_AJUDA } })).toBe(1);
  });

  it("fora da base dá a resposta fixa e a dúvida entra na lista do admin", async () => {
    const resposta = await ajuda.responderAjuda(contexto, { pergunta: "Qual a previsão do tempo para amanhã em Curitiba?" });
    expect(resposta).toMatchObject({ tipo: "SEM_BASE", texto: ajuda.RESPOSTA_SEM_BASE, oferecerChamado: true });
    expect(await prisma.duvidaAjuda.count({ where: { contaId, status: "PENDENTE" } })).toBe(1);
  });

  it("pergunta sobre os números da loja vai para Perguntar sobre a loja", async () => {
    const resposta = await ajuda.responderAjuda(contexto, { pergunta: "Por que minha margem caiu esse mês?" });
    expect(resposta).toMatchObject({ tipo: "DADOS_DA_LOJA", irParaAnalise: true });
    expect(resposta.texto).toMatch(/créditos/);
  });

  it("depois do limite do dia não chama o modelo e oferece o chamado", async () => {
    const { salvarConfiguracaoAgente, configuracaoPadrao } = await import("../configuracao");
    await salvarConfiguracaoAgente({ ...configuracaoPadrao(), limiteAjudaPorDia: 1 }, "teste", null);
    const antes = await prisma.usoIa.count({ where: { userId: contaId, recurso: "AGENTE_SUPORTE" } });
    const resposta = await ajuda.responderAjuda(contexto, { pergunta: "Vocês têm integração com a Shopee?" });
    expect(resposta.tipo).toBe("LIMITE");
    expect(resposta.oferecerChamado).toBe(true);
    expect(await prisma.usoIa.count({ where: { userId: contaId, recurso: "AGENTE_SUPORTE" } })).toBe(antes);
    await prisma.configuracaoAgente.deleteMany({});
    (await import("../configuracao")).limparCacheConfiguracaoAgente();
  });

  it("chamado avisa a equipe e a resposta chega na conversa, na notificação e no e-mail", async () => {
    const aberta = await sessao.abrirSessao(contexto, "BOLHA");
    const chamado = await ajuda.abrirChamado(contexto, { assunto: "Como faço para trocar o CNPJ da loja?", sessaoId: aberta.sessaoId });
    expect(chamado.mensagem).toBe("Recebemos. A resposta chega aqui e no seu e-mail.");
    expect(await prisma.emailEnviado.count({ where: { para: adminEmail, chaveIdempotencia: { startsWith: `chamado-suporte:${chamado.id}` } } })).toBe(1);
    const duvidaLigada = await prisma.duvidaAjuda.findFirst({ where: { contaId, chamadoId: chamado.id } });
    expect(duvidaLigada).not.toBeNull();

    const resultado = await ajuda.responderChamado("equipe@skubo.test", chamado.id, "Fale com a gente pelo WhatsApp que trocamos para você.");
    expect(resultado.depois.status).toBe("RESPONDIDO");
    expect(await prisma.mensagemAgente.count({ where: { sessaoId: aberta.sessaoId, autor: "SISTEMA", tipo: "AJUDA" } })).toBe(1);
    expect(await prisma.notification.count({ where: { userId: contaId, type: "SUPORTE" } })).toBe(1);
    expect(await prisma.emailEnviado.count({ where: { para: `${contaId}@t.local`, modelo: "resposta-suporte" } })).toBe(1);
    expect((await ajuda.chamadosDoUsuario(contexto))[0]).toMatchObject({ status: "RESPONDIDO" });
  });

  it("retenção apaga mensagens antigas e o texto livre das alterações, mas mantém a alteração", async () => {
    const aberta = await sessao.abrirSessao(contexto, "BOLHA");
    const antiga = new Date(Date.now() - 400 * 24 * 60 * 60 * 1000);
    await prisma.mensagemAgente.create({ data: { sessaoId: aberta.sessaoId, autor: "CLIENTE", tipo: "TEXTO", conteudo: "antiga", createdAt: antiga } });
    const alteracao = await prisma.alteracaoAgente.create({
      data: {
        sessaoId: aberta.sessaoId,
        contaId,
        userId: contaId,
        propostaId: "p-antiga",
        perguntaChave: "impostos",
        tipoPergunta: "impostos",
        operacao: { tipo: "CONFIRMACAO", descricao: "x" },
        campos: {},
        alvoTipo: "NENHUM",
        antes: {},
        depois: {},
        interpretadoPor: "MODELO",
        confianca: 0.5,
        textoCliente: "uns 6 por cento",
        createdAt: antiga,
      },
    });
    const resultado = await retencao.limparDadosDoAgente();
    expect(resultado.mensagens).toBeGreaterThanOrEqual(1);
    expect(await prisma.mensagemAgente.count({ where: { conteudo: "antiga", sessaoId: aberta.sessaoId } })).toBe(0);
    expect(await prisma.alteracaoAgente.findUniqueOrThrow({ where: { id: alteracao.id } })).toMatchObject({ textoCliente: null });
  });
});
