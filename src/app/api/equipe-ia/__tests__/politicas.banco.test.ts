import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

describe.skipIf(!URL_BANCO)("políticas da loja pela rota", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let rota: typeof import("../politicas/route");
  const sufixo = Date.now();
  const contaA = `teste-pol-a-${sufixo}`;
  const contaB = `teste-pol-b-${sufixo}`;

  const comoUsuario = (id: string, contaId: string, role: "ADMIN" | "VENDAS") =>
    verifyUserMock.mockResolvedValue({ id, contaId, email: `${id}@teste.local`, role, name: null });
  const pedido = (metodo: "GET" | "PUT", corpo?: unknown) =>
    new NextRequest("http://localhost/api/equipe-ia/politicas", { method: metodo, ...(corpo ? { body: JSON.stringify(corpo), headers: { "Content-Type": "application/json" } } : {}) });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, RATE_LIMIT_BANCO: "0" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    rota = await import("../politicas/route");
    for (const id of [contaA, contaB]) await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
    await prisma.politicaLoja.create({ data: { contaId: contaB, tipo: "GARANTIA", texto: "Garantia da outra loja." } });
  });

  afterAll(async () => {
    const contas = [contaA, contaB];
    await prisma.documentoConhecimento.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.politicaLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("salva, indexa na memória da loja e apaga a política deixada em branco", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    expect((await rota.PUT(pedido("PUT", { politicas: [{ tipo: "TROCA", texto: "Troca em até 7 dias." }, { tipo: "ENVIO", texto: "Postamos no mesmo dia útil." }] }))).status).toBe(200);
    expect(await prisma.documentoConhecimento.count({ where: { contaId: contaA, origemTipo: "POLITICA" } })).toBe(2);
    expect((await rota.PUT(pedido("PUT", { politicas: [{ tipo: "TROCA", texto: "Troca em até 7 dias." }, { tipo: "ENVIO", texto: "" }] }))).status).toBe(200);
    expect(await prisma.politicaLoja.findMany({ where: { contaId: contaA } })).toHaveLength(1);
    expect(await prisma.documentoConhecimento.count({ where: { contaId: contaA, origemTipo: "POLITICA" } })).toBe(1);
  });

  it("lê só as políticas da própria conta", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    const corpo = await (await rota.GET(pedido("GET"))).json();
    expect(corpo.politicas.map((p: { tipo: string }) => p.tipo)).toEqual(["TROCA"]);
    expect(JSON.stringify(corpo)).not.toContain("outra loja");
  });

  it("quem não configura a equipe não muda política", async () => {
    comoUsuario(`${contaA}-vendas`, contaA, "VENDAS");
    expect((await rota.PUT(pedido("PUT", { politicas: [{ tipo: "TROCA", texto: "Sem troca." }] }))).status).toBe(403);
  });

  it("texto longo demais é recusado", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    expect((await rota.PUT(pedido("PUT", { politicas: [{ tipo: "OUTRA", texto: "x".repeat(1001) }] }))).status).toBe(400);
  });
});
