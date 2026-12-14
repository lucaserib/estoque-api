import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

describe.skipIf(!URL_BANCO)("delegar da Central para um agente", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let rota: typeof import("../delegar/route");
  const contaId = `teste-delegar-${Date.now()}`;
  const pedido = (metodo: "GET" | "POST", corpo?: unknown) =>
    new NextRequest("http://localhost/api/equipe-ia/delegar", { method: metodo, ...(corpo ? { body: JSON.stringify(corpo), headers: { "Content-Type": "application/json" } } : {}) });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    rota = await import("../delegar/route");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    verifyUserMock.mockResolvedValue({ id: contaId, contaId, email: `${contaId}@teste.local`, role: "ADMIN", name: null });
  });

  afterAll(async () => {
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("lista só os agentes ligados que aceitam pedido", async () => {
    const corpo = await (await rota.GET(pedido("GET"))).json();
    expect(corpo.agentes).toEqual(["nina"]);
  });

  it("delegar a um agente ligado cria o trabalho dele, uma vez só", async () => {
    const primeira = await rota.POST(pedido("POST", { agente: "nina", itemId: "perguntas-sem-resposta", titulo: "Perguntas sem resposta" }));
    expect(primeira.status).toBe(200);
    expect((await primeira.json()).status).toBe("ACEITO");
    await rota.POST(pedido("POST", { agente: "nina", itemId: "perguntas-sem-resposta", titulo: "Perguntas sem resposta" }));
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, agente: "nina" } })).toBe(1);
  });

  it("agente que não está na equipe é recusado com o motivo", async () => {
    const resposta = await rota.POST(pedido("POST", { agente: "beto", itemId: "estoque", titulo: "Sem estoque" }));
    expect(resposta.status).toBe(409);
    expect((await resposta.json()).error).toContain("Beto");
  });
});
