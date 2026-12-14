import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Caio, reclamações", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let caio: typeof import("../processadores");
  let decisoes: typeof import("../../decisoes");
  let configuracao: typeof import("../../configuracao");
  let sala: typeof import("../../sala");
  let clienteMl: typeof import("../../clienteMl");
  const sufixo = Date.now();
  const contaId = `teste-caio-${sufixo}`;
  let contaMlId = "";
  const agora = new Date();
  const emHoras = (h: number) => new Date(agora.getTime() + h * 3_600_000).toISOString();
  const bruto = (id: string, prazo: string, motivo = "PDD9939") => ({
    id,
    resource: "order",
    resource_id: `20000${id}`,
    status: "opened",
    stage: "claim",
    reason_id: motivo,
    date_created: agora.toISOString(),
    players: [
      { role: "complainant", type: "buyer", user_id: 111, available_actions: [] },
      { role: "respondent", type: "seller", user_id: 999, available_actions: [{ action: "send_message_to_complainant", due_date: prazo, mandatory: true }] },
    ],
  });
  const novaReclamacao = async (id: string, prazo: string, extra: Record<string, unknown> = {}) =>
    prisma.reclamacaoMl.create({
      data: {
        contaId,
        mercadoLivreAccountId: contaMlId,
        claimId: id,
        pedidoId: `20000${id}`,
        status: "opened",
        motivo: "PDD9939",
        prazoEm: new Date(prazo),
        dados: { bruto: bruto(id, prazo), mensagens: [{ sender_role: "complainant", message: "Chegou quebrada", date_created: agora.toISOString() }], resolucoes: [{ player_role: "complainant", expected_resolution: "refund" }], ...extra },
        textoApagarEm: new Date(agora.getTime() + 90 * 86_400_000),
      },
    });
  const dossie = async (reclamacaoId: string) =>
    caio.processarDossie(
      await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "caio", tipo: "dossie_reclamacao", origem: "AVISO_ML", chaveIdempotencia: `d-${reclamacaoId}`, titulo: "Reclamação", status: "EM_ANDAMENTO", referenciaTipo: "RECLAMACAO_ML", referenciaId: reclamacaoId } })
    );

  beforeAll(async () => {
    const minutos = agora.getUTCHours() * 60 + agora.getUTCMinutes();
    const minutosSp = (minutos - 180 + 1440) % 1440;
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
    caio = await import("../processadores");
    decisoes = await import("../../decisoes");
    configuracao = await import("../../configuracao");
    sala = await import("../../sala");
    clienteMl = await import("../../clienteMl");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({
      data: { contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora, silencioInicioMin: (minutosSp - 60 + 1440) % 1440, silencioFimMin: (minutosSp + 60) % 1440 },
    });
    await (await import("../../assinatura")).concederTesteDaEquipe(contaId);
    contaMlId = (await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `999-caio-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } })).id;
    await configuracao.ligarAgente(contaId, "caio", true, contaId);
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
    await prisma.reclamacaoMl.deleteMany({ where: { contaId } });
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

  it("reclamação com 20 h de prazo é a primeira da lista e fura o horário de silêncio", async () => {
    const tranquila = await novaReclamacao(`7${sufixo}`.slice(0, 15), emHoras(72));
    const urgente = await novaReclamacao(`8${sufixo}`.slice(0, 15), emHoras(20));
    expect((await dossie(tranquila.id)).status).toBe("ESPERANDO_PESSOA");
    expect((await dossie(urgente.id)).status).toBe("ESPERANDO_PESSOA");
    const lista = await sala.listarPropostas(contaId, "ADMIN", true);
    expect(lista[0].titulo).toContain(`20000${urgente.claimId}`);
    expect(lista[0].texto).toContain("foto");
    const avisos = await prisma.notification.findMany({ where: { userId: contaId } });
    expect(avisos.some((a) => a.title.includes("vence em 19 h") || a.title.includes("vence em 20 h"))).toBe(true);
    expect(avisos).toHaveLength(1);
  });

  it("aprovar a resposta manda a mensagem na reclamação uma vez só", async () => {
    const proposta = (await sala.listarPropostas(contaId, "ADMIN", true))[0];
    const resultado = await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: { id: contaId, role: "ADMIN" } });
    expect(resultado.status).toBe("EXECUTADA");
    const linha = await prisma.reclamacaoMl.findFirstOrThrow({ where: { id: (await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: proposta.id } })).referenciaId! } });
    expect(clienteMl.estadoDoMlFalso().mensagensDeReclamacao.get(clienteMl.chaveDoMlFalso(contaMlId, linha.claimId))).toHaveLength(1);
    expect((await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: { id: contaId, role: "ADMIN" } })).status).toBe("REPETIDA");
  });

  it("três reclamações do mesmo motivo e produto em 30 dias criam uma tarefa só", async () => {
    const extra = { produtoId: `prod-${sufixo}`, produtoNome: "Garrafa térmica inox", mlItemId: `MLB${sufixo}` };
    for (const n of [1, 2, 3, 4]) {
      const r = await novaReclamacao(`9${n}${sufixo}`.slice(0, 15), emHoras(60), extra);
      await dossie(r.id);
    }
    const tarefas = await prisma.tarefa.findMany({ where: { contaId, origem: "EQUIPE_IA", agenteEquipe: "caio" } });
    expect(tarefas).toHaveLength(1);
    expect(tarefas[0].titulo).toContain("Garrafa térmica inox");
    const pedidos = await prisma.pedidoEntreAgentes.findMany({ where: { contaId, de: "caio" } });
    expect(pedidos.map((p) => p.tipo).sort()).toEqual(["FICHA_PRECISA_AVISO", "FORNECEDOR_COM_PROBLEMA"]);
  });

  it("token recusado no meio da rotina para o trabalho, avisa a loja e não tenta renovar fora do app", async () => {
    clienteMl.estadoDoMlFalso().tokensRevogados.add(contaMlId);
    const { MercadoLivreService } = await import("@/services/mercadoLivreService");
    const renovar = vi.spyOn(MercadoLivreService, "getValidToken");
    const trabalho = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "caio", tipo: "prazos_reclamacoes", origem: "ROTINA", chaveIdempotencia: `prazos-${sufixo}`, titulo: "Prazos", status: "EM_ANDAMENTO" } });
    const resultado = await caio.processarPrazos(trabalho);
    expect(resultado.status).toBe("CANCELADO");
    expect(renovar).not.toHaveBeenCalled();
    expect(await prisma.notification.count({ where: { userId: contaId, title: "Reconecte o Mercado Livre" } })).toBe(1);
    clienteMl.estadoDoMlFalso().tokensRevogados.delete(contaMlId);
    renovar.mockRestore();
  });
});
