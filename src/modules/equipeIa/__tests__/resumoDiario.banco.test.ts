import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("resumo diário da equipe no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let resumo: typeof import("../resumoDiario");
  let painel: typeof import("../painel");
  const sufixo = Date.now();
  const contaId = `teste-resumo-${sufixo}`;
  const soAgregado = `teste-resumo-agr-${sufixo}`;
  const contaMlId = `teste-resumo-ml-${sufixo}`;
  const hojeEmSaoPaulo = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const agora = new Date(`${hojeEmSaoPaulo}T12:00:00-03:00`);
  const minutosAtras = (m: number) => new Date(agora.getTime() - m * 60_000);

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    resumo = await import("../resumoDiario");
    painel = await import("../painel");
    for (const id of [contaId, soAgregado]) await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-resumo-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_RESUMO", siteId: "MLB" },
    });
    await prisma.perguntaMl.create({
      data: {
        contaId,
        mercadoLivreAccountId: contaMlId,
        mlQuestionId: `r1-${sufixo}`,
        mlItemId: "MLB1",
        texto: "x",
        status: "ANSWERED",
        criadaNoMlEm: minutosAtras(40),
        respondidaEm: minutosAtras(20),
        respondidaPeloSkubo: true,
        textoApagarEm: new Date(agora.getTime() + 86_400_000),
      },
    });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `r-${sufixo}`, titulo: "x", status: "CONCLUIDO", createdAt: minutosAtras(39) },
    });
    const base = { contaId, trabalhoId: trabalho.id, agente: "nina", titulo: "x", depois: { texto: "ok" }, motivo: "m", decididaPorId: contaId, decididaEm: minutosAtras(21), executadaEm: minutosAtras(20) };
    await prisma.propostaEquipeIa.create({ data: { ...base, tipoAcao: "RESPONDER_PERGUNTA", status: "EXECUTADA", createdAt: minutosAtras(38) } });
    await prisma.propostaEquipeIa.create({ data: { ...base, tipoAcao: "RESPONDER_PERGUNTA", status: "SIMULADA", valorAjustado: { texto: "mudou" }, createdAt: minutosAtras(37) } });
    await prisma.propostaEquipeIa.create({ data: { ...base, tipoAcao: "RESPONDER_MENSAGEM", status: "EXECUTADA", createdAt: minutosAtras(36) } });
  });

  afterAll(async () => {
    const contas = [contaId, soAgregado];
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("o resumo do dia conta respostas, aprovações sem edição, decisões e tempos da Nina", async () => {
    await resumo.atualizarResumoDoDia(contaId, agora);
    const linha = await prisma.resumoDiarioEquipe.findFirstOrThrow({ where: { contaId, agente: "nina" } });
    expect(linha).toMatchObject({ perguntasRespondidas: 2, mensagensRespondidas: 1, aprovadas: 3, aprovadasSemEdicao: 2, decisoes: 3, propostas: 3, trabalhos: 1, medianaRespostaSeg: 1200, medianaPropostaSeg: 60 });
  });

  it("os números do dia na Sala leem o resumo, não as tabelas de origem", async () => {
    const dia = resumo.diaDoResumo(agora);
    await prisma.resumoDiarioEquipe.create({ data: { contaId: soAgregado, dia, agente: "nina", perguntasRespondidas: 7, mensagensRespondidas: 2, decisoes: 4, medianaRespostaSeg: 600 } });
    await prisma.resumoDiarioEquipe.create({ data: { contaId: soAgregado, dia, agente: "kubo", ordens: 3, decisoes: 1 } });
    const dados = await painel.montarPainel({ contaId: soAgregado, podeVerCusto: true }, agora);
    expect(dados.hoje.nina).toBe("9 respondidas, mediana de 10 min");
    expect(dados.hoje.kubo).toBe("3 pedidos atendidos hoje");
    expect(dados.tempo.hojeMin).toBe(10);
    expect(dados.semanas.at(-1)?.minutosPoupados).toBe(7 * 4 + 2 * 5 + 3 * 5);
  });
});
