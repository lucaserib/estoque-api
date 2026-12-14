import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("admin da Equipe IA no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let contas: typeof import("../contas");
  let testar: typeof import("../testar");
  let visao: typeof import("../visaoGeral");
  let executor: typeof import("@/modules/equipeIa/executor");
  let creditos: typeof import("@/modules/ia/creditos");
  let plano: typeof import("@/modules/equipeIa/plano");
  let comercial: typeof import("@/modules/comercial/configuracao");
  const sufixo = Date.now();
  const contaId = `teste-admin-equipe-${sufixo}`;
  const contaMlId = `teste-admin-equipe-ml-${sufixo}`;
  let trabalhoId = "";
  let propostaId = "";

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
    contas = await import("../contas");
    testar = await import("../testar");
    visao = await import("../visaoGeral");
    executor = await import("@/modules/equipeIa/executor");
    creditos = await import("@/modules/ia/creditos");
    plano = await import("@/modules/equipeIa/plano");
    comercial = await import("@/modules/comercial/configuracao");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-adm-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_ADM", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({
      data: { mercadoLivreAccountId: contaMlId, mlItemId: `MLBADM${sufixo}`, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 8990, mlAvailableQuantity: 7, mlStatus: "active" },
    });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date() } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    const pergunta = await prisma.perguntaMl.create({
      data: {
        contaId,
        mercadoLivreAccountId: contaMlId,
        mlQuestionId: `adm${sufixo}`,
        mlItemId: `MLBADM${sufixo}`,
        texto: "Meu telefone é 11 99999-0000, tem azul?",
        status: "UNANSWERED",
        criadaNoMlEm: new Date(),
        textoApagarEm: new Date(Date.now() + 86_400_000),
      },
    });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `adm-${sufixo}`, titulo: pergunta.texto!, status: "ESPERANDO_PESSOA", referenciaTipo: "PERGUNTA_ML", referenciaId: pergunta.id },
    });
    trabalhoId = trabalho.id;
    const proposta = await prisma.propostaEquipeIa.create({
      data: { contaId, trabalhoId, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: "tem azul", depois: { texto: "Temos sim, na cor azul." }, motivo: "Ficha", referenciaTipo: "PERGUNTA_ML", referenciaId: pergunta.id },
    });
    propostaId = proposta.id;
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
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("a trilha esconde o texto do comprador e só abre pelo pedido com motivo", async () => {
    const detalhe = await contas.detalharContaDaEquipe(contaId);
    const linha = detalhe.trabalhos.find((t) => t.id === trabalhoId)!;
    expect(linha).toMatchObject({ oculto: true, titulo: "Pergunta do comprador (texto oculto)" });
    expect(JSON.stringify(detalhe)).not.toContain("99999");
    const textos = await contas.revelarTextosDoTrabalho(contaId, trabalhoId);
    expect(textos.textoDoComprador).toContain("tem azul");
    await expect(contas.revelarTextosDoTrabalho("outra-conta", trabalhoId)).rejects.toThrow("não encontrado");
  });

  it("pausar pelo admin trava o executor; retomar libera", async () => {
    const pausa = await contas.executarAcaoContaEquipe(contaId, { acao: "pausar" }, "Loja pediu para parar");
    expect(pausa.auditoria.acao).toBe("EQUIPE_IA_PAUSAR_LOJA");
    expect((await executor.executar(propostaId, { aprovador: { id: contaId, role: "ADMIN" } })).mensagem).toContain("pausada");
    await contas.executarAcaoContaEquipe(contaId, { acao: "retomar" }, "Voltou");
    expect((await prisma.configuracaoEquipeIa.findUniqueOrThrow({ where: { contaId } })).pausadaPeloAdminEm).toBeNull();
  });

  it("mudar o teto vale para o plano; vazio volta ao teto do plano", async () => {
    await contas.executarAcaoContaEquipe(contaId, { acao: "teto", tetoCentavos: 1234 }, "Loja grande em teste");
    expect((await plano.planoDaConta(contaId)).tetoMicro).toBe(1234 * 1_000_000);
    await contas.executarAcaoContaEquipe(contaId, { acao: "teto", tetoCentavos: null }, "Volta ao normal");
    expect((await plano.planoDaConta(contaId)).tetoMicro).not.toBe(1234 * 1_000_000);
  });

  it("dar créditos cria um lote de bônus", async () => {
    const antes = await creditos.saldoCreditos(contaId);
    const feito = await contas.executarAcaoContaEquipe(contaId, { acao: "creditos", quantidade: 40, validadeDias: 30 }, "Compensação");
    expect(feito.auditoria.acao).toBe("EQUIPE_IA_CREDITOS");
    expect(await creditos.saldoCreditos(contaId)).toBe(antes + 40);
  });

  it("testar roda a Nina sem publicar, sem debitar e sem gastar o teto da loja", async () => {
    const saldo = await creditos.saldoCreditos(contaId);
    const propostas = await prisma.propostaEquipeIa.count({ where: { contaId } });
    const resultado = await testar.testarRespostaDaNina({ contaId, mlItemId: `MLBADM${sufixo}`, pergunta: "Serve para bebida quente?" });
    expect(resultado.usouIa).toBe(true);
    expect(resultado.chamadas.length).toBeGreaterThan(0);
    expect(resultado.resposta.length).toBeGreaterThan(0);
    expect(await creditos.saldoCreditos(contaId)).toBe(saldo);
    expect(await prisma.propostaEquipeIa.count({ where: { contaId } })).toBe(propostas);
    expect(await prisma.execucaoMl.count({ where: { contaId } })).toBe(0);
    expect(await prisma.orcamentoIaConta.count({ where: { contaId } })).toBe(0);
    expect(await prisma.usoIa.count({ where: { userId: contaId, agente: "teste-admin" } })).toBe(resultado.chamadas.length);
  });

  it("a visão geral conta a loja no funil e separa o custo dos testes do admin", async () => {
    const dados = await visao.visaoGeralEquipe("mes");
    expect(dados.funil[0].contas).toBeGreaterThanOrEqual(1);
    expect(dados.dinheiro.custoTestesAdminCentavos).toBeGreaterThan(0);
  });

  it("salvar a oferta com plano no prejuízo é recusado no servidor", () => {
    const base = comercial.CONFIGURACAO_PADRAO;
    const ruim = { ...base, equipeIa: { ...base.equipeIa, planos: base.equipeIa.planos.map((p) => (p.id === "essencial" ? { ...p, precoCentavos: 1000 } : p)) } };
    expect(() => comercial.validarConfiguracaoComercial(ruim)).toThrow(/Essencial.*prejuízo/);
  });
});
