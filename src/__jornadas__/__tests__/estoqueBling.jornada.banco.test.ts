import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("jornada: aviso de estoque do Bling até o saldo do Skubo", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let processador: typeof import("@/services/blingWebhookProcessor");
  let BlingService: typeof import("@/services/blingService").BlingService;

  const sufixo = Date.now();
  const userId = `jornada-bling-${sufixo}`;
  const companyId = `empresa-${sufixo}`;
  const BLING_PRODUTO_ID = 990000 + (sufixo % 1000);
  const DEPOSITO_ID = 7001;
  let contaBlingId = "";
  let produtoId = "";
  let saldoNoBling = 7;

  async function receberAviso(evento: string, eventId: string) {
    const registro = await prisma.blingWebhookEvent.create({
      data: {
        eventId,
        event: evento,
        companyId,
        payload: { eventId, event: evento, companyId, data: { produto: { id: BLING_PRODUTO_ID } } },
      },
    });
    await processador.processarEventoWebhookBling(registro.id);
    return prisma.blingWebhookEvent.findUniqueOrThrow({ where: { id: registro.id } });
  }

  async function saldoLocal() {
    const estoques = await prisma.estoque.findMany({ where: { produtoId }, include: { armazem: true } });
    return estoques.filter((e) => e.armazem.tipo === "LOCAL").reduce((soma, e) => soma + e.quantidade, 0);
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    BlingService = (await import("@/services/blingService")).BlingService;
    processador = await import("@/services/blingWebhookProcessor");

    vi.spyOn(BlingService, "getDeposits").mockResolvedValue([
      { id: DEPOSITO_ID, descricao: "Geral", padrao: true, situacao: 1 },
    ] as never);
    vi.spyOn(BlingService, "getProductsStock").mockImplementation(async () => ({
      data: [{ produto: { id: BLING_PRODUTO_ID }, saldoFisicoTotal: saldoNoBling, saldoVirtualTotal: saldoNoBling, depositos: [{ id: DEPOSITO_ID, saldoFisico: saldoNoBling, saldoVirtual: saldoNoBling }] }],
    }) as never);

    await prisma.user.create({ data: { id: userId, email: `${userId}@teste.local` } });
    const conta = await prisma.blingAccount.create({
      data: {
        userId,
        accessToken: "x",
        refreshToken: "x",
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
        blingCompanyId: companyId,
        isActive: true,
      },
    });
    contaBlingId = conta.id;
    const produto = await prisma.produto.create({
      data: { userId, nome: "Balança de cozinha (jornada)", sku: `BAL-${sufixo}`, blingId: String(BLING_PRODUTO_ID) },
    });
    produtoId = produto.id;
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.estoqueMovimentacao.deleteMany({ where: { produtoId } });
    await prisma.estoque.deleteMany({ where: { produtoId } });
    await prisma.produto.deleteMany({ where: { userId } });
    await prisma.armazem.deleteMany({ where: { userId } });
    await prisma.blingWebhookEvent.deleteMany({ where: { companyId } });
    await prisma.blingAccount.deleteMany({ where: { id: contaBlingId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("o aviso de estoque cria o armazém do depósito e grava o saldo do Bling", async () => {
    const evento = await receberAviso("stock.updated", `est-1-${sufixo}`);
    expect(evento.processado).toBe(true);
    expect(evento.erro).toBeNull();
    expect(await saldoLocal()).toBe(7);
    const armazem = await prisma.armazem.findFirstOrThrow({ where: { userId, blingDepositoId: String(DEPOSITO_ID) } });
    expect(armazem.tipo).toBe("LOCAL");
  });

  it("um novo saldo no Bling substitui o anterior e fica registrado de onde veio", async () => {
    saldoNoBling = 3;
    await receberAviso("stock.updated", `est-2-${sufixo}`);
    expect(await saldoLocal()).toBe(3);
    const movimentos = await prisma.estoqueMovimentacao.findMany({ where: { produtoId } });
    expect(movimentos.length).toBeGreaterThanOrEqual(1);
  });

  it("aviso de outra empresa não mexe no estoque desta conta", async () => {
    const registro = await prisma.blingWebhookEvent.create({
      data: {
        eventId: `est-outra-${sufixo}`,
        event: "stock.updated",
        companyId: `outra-${sufixo}`,
        payload: { eventId: `est-outra-${sufixo}`, event: "stock.updated", companyId: `outra-${sufixo}`, data: { produto: { id: BLING_PRODUTO_ID } } },
      },
    });
    vi.spyOn(BlingService, "companyIdDoToken").mockResolvedValue(null as never);
    vi.spyOn(BlingService, "produtoPertenceAConta").mockResolvedValue(false as never);
    saldoNoBling = 99;
    await processador.processarEventoWebhookBling(registro.id);
    const evento = await prisma.blingWebhookEvent.findUniqueOrThrow({ where: { id: registro.id } });
    expect(evento.erro).toContain("Conta não encontrada");
    expect(await saldoLocal()).toBe(3);
    await prisma.blingWebhookEvent.deleteMany({ where: { companyId: `outra-${sufixo}` } });
  });
});
