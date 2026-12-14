import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("agentes de cada plano", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let configuracao: typeof import("../configuracao");
  let decisoes: typeof import("../../equipeIa/decisoes");
  let caio: typeof import("../caio/processadores");
  let entradaCaio: typeof import("../caio/entrada");
  let agentesDoPlano: typeof import("../agentesDoPlano");
  const sufixo = Date.now();
  const contaEssencial = `teste-plano-essencial-${sufixo}`;
  const contaTeste = `teste-plano-teste-${sufixo}`;
  let contaMlId = "";
  const agora = new Date();
  const emHoras = (h: number) => new Date(agora.getTime() + h * 3_600_000).toISOString();

  const criarConta = async (contaId: string) => {
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora } });
  };

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
      ML_PROVEDOR_FALSO: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: `${contaEssencial},${contaTeste}`,
      EMAIL_PROVEDOR: "console",
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    configuracao = await import("../configuracao");
    decisoes = await import("../../equipeIa/decisoes");
    caio = await import("../caio/processadores");
    entradaCaio = await import("../caio/entrada");
    agentesDoPlano = await import("../agentesDoPlano");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await criarConta(contaEssencial);
    await prisma.assinaturaEquipeIa.create({
      data: { contaId: contaEssencial, plano: "essencial", status: "ATIVA", precoContratadoCentavos: 5900, creditosMes: 500, periodoInicio: agora, periodoFim: new Date(agora.getTime() + 20 * 86_400_000) },
    });
    await criarConta(contaTeste);
    await (await import("../assinatura")).concederTesteDaEquipe(contaTeste);
    contaMlId = (await prisma.mercadoLivreAccount.create({ data: { userId: contaTeste, mlUserId: `999-planos-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } })).id;
  });

  afterAll(async () => {
    for (const contaId of [contaEssencial, contaTeste]) {
      await prisma.notification.deleteMany({ where: { userId: contaId } });
      await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
      await prisma.passoRastro.deleteMany({ where: { contaId } });
      await prisma.execucaoMl.deleteMany({ where: { contaId } });
      await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
      await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
      await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
      await prisma.tarefa.deleteMany({ where: { contaId } });
      await prisma.reclamacaoMl.deleteMany({ where: { contaId } });
      await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
      await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
      await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
      await prisma.rotinaAgente.deleteMany({ where: { contaId } });
      await prisma.agenteLoja.deleteMany({ where: { contaId } });
      await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
      await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId } });
      await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
      await prisma.subscription.deleteMany({ where: { userId: contaId } });
      await prisma.eventoProduto.deleteMany({ where: { contaId } });
      await prisma.user.deleteMany({ where: { id: contaId } });
    }
    await prisma.$disconnect();
  });

  it("Essencial não liga o Caio", async () => {
    await expect(configuracao.ligarAgente(contaEssencial, "caio", true, contaEssencial)).rejects.toBeInstanceOf(agentesDoPlano.PlanoNaoIncluiError);
    expect((await configuracao.agentesDaLoja(contaEssencial)).find((a) => a.agente === "caio")?.ligado).toBe(false);
  });

  it("subir para Profissional libera o Caio na hora", async () => {
    await prisma.assinaturaEquipeIa.update({ where: { contaId: contaEssencial }, data: { plano: "profissional", precoContratadoCentavos: 12900, creditosMes: 1500 } });
    await configuracao.ligarAgente(contaEssencial, "caio", true, contaEssencial);
    expect((await configuracao.agentesDaLoja(contaEssencial)).find((a) => a.agente === "caio")?.ligado).toBe(true);
  });

  it("agente que sai do plano termina o trabalho que já estava em andamento e não recebe trabalho novo", async () => {
    await configuracao.ligarAgente(contaTeste, "caio", true, contaTeste);
    const id = `5${sufixo}`.slice(0, 15);
    const bruto = {
      id,
      resource: "order",
      resource_id: `20000${id}`,
      status: "opened",
      stage: "claim",
      reason_id: "PDD9939",
      date_created: agora.toISOString(),
      players: [
        { role: "complainant", type: "buyer", user_id: 111, available_actions: [] },
        { role: "respondent", type: "seller", user_id: 999, available_actions: [{ action: "send_message_to_complainant", due_date: emHoras(60), mandatory: true }] },
      ],
    };
    const reclamacao = await prisma.reclamacaoMl.create({
      data: {
        contaId: contaTeste,
        mercadoLivreAccountId: contaMlId,
        claimId: id,
        pedidoId: `20000${id}`,
        status: "opened",
        motivo: "PDD9939",
        prazoEm: new Date(emHoras(60)),
        dados: { bruto, mensagens: [{ sender_role: "complainant", message: "Chegou quebrada", date_created: agora.toISOString() }], resolucoes: [] },
        textoApagarEm: new Date(agora.getTime() + 90 * 86_400_000),
      },
    });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId: contaTeste, agente: "caio", tipo: "dossie_reclamacao", origem: "AVISO_ML", chaveIdempotencia: `d-${reclamacao.id}`, titulo: "Reclamação", status: "EM_ANDAMENTO", referenciaTipo: "RECLAMACAO_ML", referenciaId: reclamacao.id },
    });
    expect((await caio.processarDossie(trabalho)).status).toBe("ESPERANDO_PESSOA");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId: contaTeste, agente: "caio", status: "ABERTA" } });

    await prisma.loteCreditoIa.updateMany({ where: { contaId: contaTeste, origem: "TESTE" }, data: { validoAte: new Date(agora.getTime() - 60_000) } });
    expect((await configuracao.agentesDaLoja(contaTeste)).find((a) => a.agente === "caio")).toMatchObject({ ligado: false, noPlano: false });

    const resultado = await decisoes.aprovar({ contaId: contaTeste, propostaId: proposta.id, autor: { id: contaTeste, role: "ADMIN" } });
    expect(resultado.status).toBe("EXECUTADA");
    expect(await prisma.eventoProduto.count({ where: { contaId: contaTeste, nome: "EQUIPE_PRIMEIRA_APROVACAO" } })).toBe(1);
    expect(await entradaCaio.receberAvisoDeReclamacao(contaMlId, `/v1/claims/${id}9`)).toBe(false);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: contaTeste, agente: "caio" } })).toBe(1);
  });
});
