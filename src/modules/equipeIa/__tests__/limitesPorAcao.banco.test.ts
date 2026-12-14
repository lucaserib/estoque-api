import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("limite por ação no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let politica: typeof import("../politica");
  let propostas: typeof import("../propostas");
  const sufixo = Date.now();
  const contaId = `teste-limite-acao-${sufixo}`;
  const contaMlId = `teste-limite-acao-ml-${sufixo}`;
  let trabalhoId = "";
  let perguntaB = "";

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "0",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
      EMAIL_PROVEDOR: "console",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    politica = await import("../politica");
    propostas = await import("../propostas");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-lim-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_LIM", siteId: "MLB" },
    });
    perguntaB = (
      await prisma.perguntaMl.create({
        data: { contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: `55${String(sufixo).slice(-7)}`, mlItemId: "MLB1", texto: "Tem azul?", status: "UNANSWERED", criadaNoMlEm: new Date(), textoApagarEm: new Date(Date.now() + 86_400_000) },
      })
    ).id;
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "FAZ_COM_LIMITE", nivelMaximoLiberado: "FAZ_COM_LIMITE", limites: { porDia: 1 }, ligadoEm: new Date() } });
    const trabalho = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `lim-${sufixo}`, titulo: "x", status: "EM_ANDAMENTO" } });
    trabalhoId = trabalho.id;
    await prisma.propostaEquipeIa.create({
      data: { contaId, trabalhoId, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: "x", depois: { texto: "ok" }, motivo: "m", status: "SIMULADA", executadaEm: new Date(), referenciaTipo: "PERGUNTA_ML", referenciaId: `pergunta-a-${sufixo}` },
    });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.execucaoMl.deleteMany({ where: { contaId } });
    await prisma.documentoConhecimento.deleteMany({ where: { contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("conta o que já foi feito hoje e no mesmo alvo na semana", async () => {
    const base = { contaId, agente: "nina" as const, tipoAcao: "RESPONDER_PERGUNTA" };
    expect(await politica.dentroDoLimite({ ...base, referenciaId: "outra", limites: { porDia: 1, porAnuncioPorSemana: null } })).toBe(false);
    expect(await politica.dentroDoLimite({ ...base, referenciaId: "outra", limites: { porDia: 2, porAnuncioPorSemana: null } })).toBe(true);
    expect(await politica.dentroDoLimite({ ...base, referenciaId: `pergunta-a-${sufixo}`, limites: { porDia: null, porAnuncioPorSemana: 1 } })).toBe(false);
    expect(await politica.dentroDoLimite({ ...base, referenciaId: "outra", limites: { porDia: null, porAnuncioPorSemana: 1 } })).toBe(true);
    expect(await politica.dentroDoLimite({ ...base, referenciaId: null, limites: { porDia: null, porAnuncioPorSemana: null } })).toBe(true);
  });

  it("no limite do dia, a proposta do Faz com limite espera a pessoa em vez de executar", async () => {
    const trabalho = await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: { id: trabalhoId } });
    const resultado = await propostas.criarProposta({
      trabalho,
      agente: "nina",
      tipoAcao: "RESPONDER_PERGUNTA",
      titulo: "Tem azul?",
      texto: "Olá! Temos sim.",
      contexto: {},
      memoria: [],
      motivo: "Ficha",
      risco: null,
      referenciaTipo: "PERGUNTA_ML",
      referenciaId: perguntaB,
      modelo: null,
      versaoPrompt: null,
      precisaPessoa: false,
    });
    expect(resultado.caminho).toBe("PESSOA");
    expect(resultado.execucao).toBeNull();
    await prisma.agenteLoja.update({ where: { contaId_agente: { contaId, agente: "nina" } }, data: { limites: { porDia: 5 } } });
    const segunda = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `lim2-${sufixo}`, titulo: "x", status: "EM_ANDAMENTO" } });
    const liberada = await propostas.criarProposta({
      trabalho: segunda,
      agente: "nina",
      tipoAcao: "RESPONDER_PERGUNTA",
      titulo: "Tem azul?",
      texto: "Olá! Temos sim.",
      contexto: {},
      memoria: [],
      motivo: "Ficha",
      risco: null,
      referenciaTipo: "PERGUNTA_ML",
      referenciaId: perguntaB,
      modelo: null,
      versaoPrompt: null,
      precisaPessoa: false,
    });
    expect(liberada.caminho).toBe("EXECUTOU");
  });
});
