import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

describe.skipIf(!URL_BANCO)("painel da Sala de comando", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let rota: typeof import("../painel/route");
  let diaDoResumo: typeof import("@/modules/equipeIa/resumoDiario").diaDoResumo;
  const contaId = `teste-painel-${Date.now()}`;
  const pedido = () => new NextRequest("http://localhost/api/equipe-ia/painel");
  const como = (role: string) => verifyUserMock.mockResolvedValue({ id: contaId, contaId, email: `${contaId}@teste.local`, role, name: null });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    rota = await import("../painel/route");
    diaDoResumo = (await import("@/modules/equipeIa/resumoDiario")).diaDoResumo;
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    const agora = new Date();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, silencioInicioMin: 22 * 60, silencioFimMin: 7 * 60 } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: agora } });
    await prisma.mercadoLivreAccount.create({
      data: { userId: contaId, mlUserId: `ml-${contaId}`, accessToken: "x", refreshToken: "x", expiresAt: new Date(agora.getTime() + 3_600_000), nickname: "LOJA", siteId: "MLB" },
    });
    const base = { contaId, agente: "nina", origem: "AVISO_ML" as const, titulo: "Pergunta" };
    await prisma.trabalhoEquipeIa.createMany({
      data: [
        { ...base, tipo: "responder_pergunta", chaveIdempotencia: "a", status: "CONCLUIDO", concluidoEm: agora },
        { ...base, tipo: "responder_pergunta", chaveIdempotencia: "b", status: "ESPERANDO_PESSOA" },
        { ...base, tipo: "buscar_perguntas", chaveIdempotencia: "c", status: "CONCLUIDO", concluidoEm: agora, origem: "ROTINA" },
      ],
    });
    await prisma.resumoDiarioEquipe.create({
      data: { contaId, dia: diaDoResumo(agora), agente: "nina", trabalhos: 2, perguntasRespondidas: 3, medianaRespostaSeg: 240, custoMicro: BigInt(75_000_000) },
    });
  });

  afterAll(async () => {
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("mostra os pontos do dia sem a varredura, o silêncio, o tempo e a reputação lida do Mercado Livre", async () => {
    como("ADMIN");
    const resposta = await rota.GET(pedido());
    expect(resposta.status).toBe(200);
    const painel = await resposta.json();
    expect(painel.totais).toEqual({ feitos: 1, esperando: 1 });
    expect(painel.pontos).toHaveLength(2);
    expect(painel.silencio).toEqual({ inicioMin: 22 * 60, fimMin: 7 * 60 });
    expect(painel.hoje.nina).toBe("3 respondidas, mediana de 4 min");
    expect(painel.tempo.hojeMin).toBe(4);
    expect(painel.reputacao.posicao).toBe(5);
    expect(painel.semanas).toHaveLength(8);
    expect(painel.semanas.at(-1).custoCentavos).toBe(75);
    expect(painel.queVem.map((a: { id: string }) => a.id).sort()).toEqual(["beto", "caio", "duda", "lia", "teo"]);
    const planos = Object.fromEntries(painel.queVem.map((a: { id: string; plano: string | null }) => [a.id, a.plano]));
    expect(planos).toMatchObject({ caio: "Profissional", duda: "Escala", teo: "Escala" });
  });

  it("quem não vê custo recebe o tempo poupado sem nenhum real", async () => {
    como("VENDAS");
    const painel = await (await rota.GET(pedido())).json();
    expect(painel.semanas.every((s: { custoCentavos: number | null }) => s.custoCentavos === null)).toBe(true);
    expect(painel.semanas.at(-1).minutosPoupados).toBeGreaterThan(0);
    expect(JSON.stringify(painel.queVem)).not.toContain("R$");
  });
});
