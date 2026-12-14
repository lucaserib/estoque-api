import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("executor único no Postgres com o ML falso", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let executor: typeof import("../executor");
  let clienteMl: typeof import("../clienteMl");
  const sufixo = Date.now();
  const contaId = `teste-executor-${sufixo}`;
  const contaMlId = `teste-executor-ml-${sufixo}`;
  let contador = 0;
  const admin = { id: contaId, role: "ADMIN" as const };

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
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
    executor = await import("../executor");
    clienteMl = await import("../clienteMl");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-exec-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_EXEC", siteId: "MLB" },
    });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE" } });
  });

  beforeEach(() => {
    const estado = clienteMl.estadoDoMlFalso();
    estado.respostas.clear();
    estado.falhas.length = 0;
    process.env.EQUIPE_IA_ESCRITA = "1";
  });

  afterAll(async () => {
    await prisma.execucaoMl.deleteMany({ where: { contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  async function propostaDeResposta(tipoAcao = "RESPONDER_PERGUNTA") {
    contador += 1;
    const mlQuestionId = `${sufixo}${contador}`;
    const pergunta = await prisma.perguntaMl.create({
      data: {
        contaId,
        mercadoLivreAccountId: contaMlId,
        mlQuestionId,
        mlItemId: "MLB1",
        texto: "Tem na cor azul?",
        status: "UNANSWERED",
        criadaNoMlEm: new Date(),
        textoApagarEm: new Date(Date.now() + 90 * 86_400_000),
      },
    });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `p-${mlQuestionId}`, titulo: "Tem na cor azul?", status: "ESPERANDO_PESSOA" },
    });
    return prisma.propostaEquipeIa.create({
      data: {
        contaId,
        trabalhoId: trabalho.id,
        agente: "nina",
        tipoAcao,
        titulo: "se tem na cor azul",
        depois: { texto: "Olá! Temos sim na cor azul, pronta para envio." },
        motivo: "Ficha do anúncio",
        referenciaTipo: "PERGUNTA_ML",
        referenciaId: pergunta.id,
      },
    });
  }

  it("duas aprovações ao mesmo tempo publicam uma resposta só", async () => {
    const proposta = await propostaDeResposta();
    const [a, b] = await Promise.all([
      executor.executar(proposta.id, { aprovador: admin, esperaConferenciaMs: [0] }),
      executor.executar(proposta.id, { aprovador: admin, esperaConferenciaMs: [0] }),
    ]);
    expect([a.status, b.status].sort()).toEqual(["EXECUTADA", "REPETIDA"]);
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(1);
    const execucao = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    expect(execucao.status).toBe("CONFERIDA");
    const pergunta = await prisma.perguntaMl.findUniqueOrThrow({ where: { id: proposta.referenciaId! } });
    expect(pergunta).toMatchObject({ status: "ANSWERED", respondidaPeloSkubo: true });
  });

  it("quando o tempo esgota, relê o ML antes de tentar de novo e não duplica a resposta pública", async () => {
    const proposta = await propostaDeResposta();
    clienteMl.estadoDoMlFalso().falhas.push("tempo");
    const resultado = await executor.executar(proposta.id, { aprovador: admin, esperaConferenciaMs: [0] });
    expect(resultado.status).toBe("EXECUTADA");
    const execucao = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    expect(execucao.tentativas).toBe(1);
    expect(execucao.status).toBe("CONFERIDA");
  });

  it("proposta velha expira quando a pergunta já foi respondida por fora", async () => {
    const proposta = await propostaDeResposta();
    const pergunta = await prisma.perguntaMl.findUniqueOrThrow({ where: { id: proposta.referenciaId! } });
    clienteMl.estadoDoMlFalso().respostas.set(clienteMl.chaveDoMlFalso(contaMlId, pergunta.mlQuestionId), "Respondi pelo celular");
    const resultado = await executor.executar(proposta.id, { aprovador: admin });
    expect(resultado.status).toBe("EXPIRADA");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).status).toBe("EXPIRADA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(0);
  });

  it("ação proibida é recusada em todos os níveis, até com aprovação", async () => {
    for (const nivel of ["OBSERVA", "SUGERE", "FAZ_COM_LIMITE"] as const) {
      await prisma.agenteLoja.update({ where: { contaId_agente: { contaId, agente: "nina" } }, data: { nivel } });
      const proposta = await propostaDeResposta("REEMBOLSO");
      expect((await executor.executar(proposta.id, { aprovador: admin })).status).toBe("RECUSADA");
      expect((await executor.executar(proposta.id)).status).toBe("RECUSADA");
    }
    await prisma.agenteLoja.update({ where: { contaId_agente: { contaId, agente: "nina" } }, data: { nivel: "SUGERE" } });
    const proibidas = await prisma.propostaEquipeIa.findMany({ where: { contaId, tipoAcao: "REEMBOLSO" }, select: { id: true } });
    expect(proibidas).toHaveLength(3);
    expect(await prisma.execucaoMl.count({ where: { propostaId: { in: proibidas.map((p) => p.id) } } })).toBe(0);
  });

  it("VENDAS aprova resposta; LEITURA não pode", async () => {
    const proposta = await propostaDeResposta();
    await expect(executor.executar(proposta.id, { aprovador: { id: "u-leitura", role: "LEITURA" } })).rejects.toThrow();
    expect((await executor.executar(proposta.id, { aprovador: { id: "u-vendas", role: "VENDAS" }, esperaConferenciaMs: [0] })).status).toBe("EXECUTADA");
  });

  it("sem aprovação, no nível Sugere, nada sai", async () => {
    const proposta = await propostaDeResposta();
    expect((await executor.executar(proposta.id)).status).toBe("RECUSADA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(0);
  });

  it("com EQUIPE_IA_ESCRITA desligada grava SIMULADA e não chama o ML", async () => {
    process.env.EQUIPE_IA_ESCRITA = "0";
    const proposta = await propostaDeResposta();
    const resultado = await executor.executar(proposta.id, { aprovador: admin });
    expect(resultado.status).toBe("SIMULADA");
    expect(clienteMl.estadoDoMlFalso().respostas.size).toBe(0);
    expect((await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } })).status).toBe("SIMULADA");
  });

  it("recusa com motivo fecha a proposta e o trabalho", async () => {
    const proposta = await propostaDeResposta();
    expect((await executor.recusarProposta(proposta.id, contaId, admin, "Não temos azul")).status).toBe("RECUSADA");
    expect((await executor.recusarProposta(proposta.id, contaId, admin, "de novo")).status).toBe("REPETIDA");
    expect((await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: { id: proposta.trabalhoId } })).status).toBe("CANCELADO");
  });

  it("falha técnica do ML: o admin tenta de novo, o executor relê e publica uma vez", async () => {
    const proposta = await propostaDeResposta();
    clienteMl.estadoDoMlFalso().falhas.push("erro500");
    expect((await executor.executar(proposta.id, { aprovador: admin, esperaConferenciaMs: [0] })).status).toBe("FALHOU");
    const falha = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    expect(falha).toMatchObject({ status: "FALHOU", httpStatus: 500 });
    const novo = await executor.tentarDeNovoExecucao(falha.id, { esperaConferenciaMs: [0] });
    expect(novo.resultado).toBe("REENVIADA");
    expect(novo.execucao?.status).toBe("EXECUTADA");
    const execucoes = await prisma.execucaoMl.findMany({ where: { propostaId: proposta.id }, orderBy: { createdAt: "asc" } });
    expect(execucoes.map((e) => e.status)).toEqual(["SUBSTITUIDA", "CONFERIDA"]);
    expect((await prisma.perguntaMl.findUniqueOrThrow({ where: { id: proposta.referenciaId! } })).status).toBe("ANSWERED");
    expect((await executor.tentarDeNovoExecucao(execucoes[1].id)).resultado).toBe("NAO_PERMITIDA");
  });

  it("recusa do ML pelo conteúdo volta para Aprovações em vez de reenviar o mesmo texto", async () => {
    const proposta = await propostaDeResposta();
    clienteMl.estadoDoMlFalso().falhas.push("recusa400");
    expect((await executor.executar(proposta.id, { aprovador: admin })).status).toBe("FALHOU");
    const falha = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    expect((await executor.tentarDeNovoExecucao(falha.id)).resultado).toBe("DEVOLVIDA");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).status).toBe("ABERTA");
    expect((await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: { id: proposta.trabalhoId } })).status).toBe("ESPERANDO_PESSOA");
    expect(clienteMl.estadoDoMlFalso().respostas.size).toBe(0);
    expect((await executor.executar(proposta.id, { aprovador: admin, textoAjustado: "Temos sim, na cor azul.", esperaConferenciaMs: [0] })).status).toBe("EXECUTADA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(2);
  });

  it("se a resposta já aparece no ML, tentar de novo só concilia", async () => {
    const proposta = await propostaDeResposta();
    clienteMl.estadoDoMlFalso().falhas.push("erro500");
    await executor.executar(proposta.id, { aprovador: admin });
    const falha = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    const pergunta = await prisma.perguntaMl.findUniqueOrThrow({ where: { id: proposta.referenciaId! } });
    clienteMl.estadoDoMlFalso().respostas.set(clienteMl.chaveDoMlFalso(contaMlId, pergunta.mlQuestionId), "Olá! Temos sim na cor azul, pronta para envio.");
    expect((await executor.tentarDeNovoExecucao(falha.id)).resultado).toBe("JA_PUBLICADA");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).status).toBe("EXECUTADA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(1);
    expect((await prisma.execucaoMl.findUniqueOrThrow({ where: { id: falha.id } })).status).toBe("CONFERIDA");
  });

  it("pergunta respondida por fora depois da falha: nada a reenviar", async () => {
    const proposta = await propostaDeResposta();
    clienteMl.estadoDoMlFalso().falhas.push("erro500");
    await executor.executar(proposta.id, { aprovador: admin });
    const falha = await prisma.execucaoMl.findFirstOrThrow({ where: { propostaId: proposta.id } });
    const pergunta = await prisma.perguntaMl.findUniqueOrThrow({ where: { id: proposta.referenciaId! } });
    clienteMl.estadoDoMlFalso().respostas.set(clienteMl.chaveDoMlFalso(contaMlId, pergunta.mlQuestionId), "Respondi pelo celular");
    expect((await executor.tentarDeNovoExecucao(falha.id)).resultado).toBe("NAO_PRECISA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: proposta.id } })).toBe(1);
  });

  it("outra conta não executa nem recusa proposta desta", async () => {
    const proposta = await propostaDeResposta();
    expect((await executor.recusarProposta(proposta.id, "outra-conta", admin, "x")).status).toBe("RECUSADA");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).status).toBe("ABERTA");
  });
});
