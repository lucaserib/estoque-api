import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const AGORA = new Date("2026-12-22T12:00:00.000Z");
const DIA = 24 * 60 * 60 * 1000;
const FIM_DO_TESTE = new Date(AGORA.getTime() + 4 * DIA);

const prismaMock = vi.hoisted(() => ({
  subscription: { findUnique: vi.fn(), update: vi.fn(async ({ data }: { data: Record<string, unknown> }) => data) },
}));
const mp = vi.hoisted(() => ({ cancelPreapproval: vi.fn(async () => ({})) }));
const webhook = vi.hoisted(() => ({ aoCancelar: vi.fn(async () => undefined) }));
const conferencia = vi.hoisted(() => ({ conferirAssinaturaNoMercadoPago: vi.fn(async () => "NADA_A_CONFERIR") }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/helpers/verifyUser", () => ({
  verifyUser: vi.fn(async () => ({ id: "dono-1", contaId: "dono-1", role: "ADMIN", email: "dono@loja.com" })),
}));
vi.mock("@/services/mercadoPagoService", () => ({ MercadoPagoService: mp }));
vi.mock("@/modules/cobranca/webhookMercadoPago", () => webhook);
vi.mock("@/modules/cobranca/conferirAssinatura", () => conferencia);
vi.mock("@/modules/conta/situacao", () => ({ invalidarSituacaoConta: vi.fn() }));

const { POST } = await import("../route");

const pedido = () => new NextRequest("https://app.skubo.test/api/mercadopago/cancel", { method: "POST" });

const base = {
  id: "sub-1",
  userId: "dono-1",
  status: "ACTIVE",
  testeComCartao: true,
  mpPreapprovalId: "pre-1",
  trialEndsAt: FIM_DO_TESTE,
};

describe("POST /api/mercadopago/cancel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: AGORA, toFake: ["Date"] });
  });

  it("antes da primeira cobrança: cancela no Mercado Pago e o acesso vai até o fim do teste", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({
      ...base,
      billingCyclesCompleted: 0,
      currentPeriodStart: FIM_DO_TESTE,
      currentPeriodEnd: new Date(FIM_DO_TESTE.getTime() + 31 * DIA),
    });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toMatchObject({ success: true, usaAte: FIM_DO_TESTE.toISOString(), semCobranca: true });
    expect(mp.cancelPreapproval).toHaveBeenCalledWith("pre-1");
    expect(prismaMock.subscription.update).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: "CANCELED", currentPeriodEnd: FIM_DO_TESTE },
    });
    expect(webhook.aoCancelar).toHaveBeenCalledWith(expect.objectContaining({ currentPeriodEnd: FIM_DO_TESTE }));
  });

  it("depois de pago: o acesso vai até o fim do período pago", async () => {
    const fimPago = new Date(AGORA.getTime() + 20 * DIA);
    prismaMock.subscription.findUnique.mockResolvedValue({
      ...base,
      billingCyclesCompleted: 2,
      currentPeriodStart: new Date(AGORA.getTime() - 10 * DIA),
      currentPeriodEnd: fimPago,
    });
    const resposta = await POST(pedido());
    expect(await resposta.json()).toMatchObject({ success: true, usaAte: fimPago.toISOString(), semCobranca: false });
    expect(prismaMock.subscription.update).toHaveBeenCalledWith({
      where: { id: "sub-1" },
      data: { status: "CANCELED", currentPeriodEnd: fimPago },
    });
  });

  it("no passo do cartão, com o checkout só começado, não há assinatura para cancelar e a conta não muda", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({ ...base, status: "TRIALING", billingCyclesCompleted: 0, currentPeriodStart: null, currentPeriodEnd: null });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(404);
    expect(mp.cancelPreapproval).not.toHaveBeenCalled();
    expect(prismaMock.subscription.update).not.toHaveBeenCalled();
    expect(webhook.aoCancelar).not.toHaveBeenCalled();
  });

  it("confere a assinatura no Mercado Pago antes de ler a conta, para cancelar a que já foi autorizada", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({
      ...base,
      billingCyclesCompleted: 0,
      currentPeriodStart: FIM_DO_TESTE,
      currentPeriodEnd: FIM_DO_TESTE,
    });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(200);
    expect(conferencia.conferirAssinaturaNoMercadoPago).toHaveBeenCalledWith("dono-1");
    expect(conferencia.conferirAssinaturaNoMercadoPago.mock.invocationCallOrder[0]).toBeLessThan(prismaMock.subscription.findUnique.mock.invocationCallOrder[0]);
  });

  it("sem assinatura no Mercado Pago responde 404", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({ ...base, mpPreapprovalId: null });
    const resposta = await POST(pedido());
    expect(resposta.status).toBe(404);
    expect(mp.cancelPreapproval).not.toHaveBeenCalled();
  });
});
