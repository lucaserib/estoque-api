import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({ subscription: { findUnique: vi.fn() } }));
const mp = vi.hoisted(() => ({ getPreapproval: vi.fn() }));
const roteador = vi.hoisted(() => ({ rotearPreapproval: vi.fn(async () => "ATIVA") }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/services/mercadoPagoService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/mercadoPagoService")>()),
  MercadoPagoService: mp,
}));
vi.mock("../roteador", () => roteador);

const { conferirAssinaturaNoMercadoPago, precisaConferir } = await import("../conferirAssinatura");

const AGORA = new Date("2026-12-21T12:00:00.000Z");

describe("conferir a assinatura na volta do checkout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    roteador.rotearPreapproval.mockResolvedValue("ATIVA");
  });

  it("só confere quem tem assinatura criada no Mercado Pago e ainda não confirmada", () => {
    expect(precisaConferir({ status: "TRIALING", mpPreapprovalId: "pre-1" })).toBe(true);
    expect(precisaConferir({ status: "CANCELED", mpPreapprovalId: "pre-1" })).toBe(true);
    expect(precisaConferir({ status: "TRIALING", mpPreapprovalId: null })).toBe(false);
    expect(precisaConferir({ status: "ACTIVE", mpPreapprovalId: "pre-1" })).toBe(false);
    expect(precisaConferir({ status: "PAST_DUE", mpPreapprovalId: "pre-1" })).toBe(false);
  });

  it("sem nada pendente, não chama o Mercado Pago", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({ status: "ACTIVE", mpPreapprovalId: "pre-1" });
    expect(await conferirAssinaturaNoMercadoPago("conta-1", AGORA)).toBe("NADA_A_CONFERIR");
    prismaMock.subscription.findUnique.mockResolvedValue(null);
    expect(await conferirAssinaturaNoMercadoPago("conta-1", AGORA)).toBe("NADA_A_CONFERIR");
    expect(mp.getPreapproval).not.toHaveBeenCalled();
  });

  it("cartão ainda não informado: fica pendente e nada muda", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({ status: "TRIALING", mpPreapprovalId: "pre-1" });
    mp.getPreapproval.mockResolvedValue({ id: "pre-1", status: "pending" });
    expect(await conferirAssinaturaNoMercadoPago("conta-1", AGORA)).toBe("PENDENTE");
    expect(roteador.rotearPreapproval).not.toHaveBeenCalled();
  });

  it("cartão autorizado e o aviso ainda não chegou: aplica pelo mesmo caminho do aviso", async () => {
    const autorizada = { id: "pre-1", status: "authorized" };
    prismaMock.subscription.findUnique.mockResolvedValue({ status: "TRIALING", mpPreapprovalId: "pre-1" });
    mp.getPreapproval.mockResolvedValue(autorizada);
    expect(await conferirAssinaturaNoMercadoPago("conta-1", AGORA)).toBe("ATIVA");
    expect(roteador.rotearPreapproval).toHaveBeenCalledWith(autorizada, AGORA);
  });

  it("o Mercado Pago fora do ar não derruba a tela de assinatura", async () => {
    prismaMock.subscription.findUnique.mockResolvedValue({ status: "TRIALING", mpPreapprovalId: "pre-1" });
    mp.getPreapproval.mockRejectedValue(new Error("Mercado Pago respondeu 500"));
    expect(await conferirAssinaturaNoMercadoPago("conta-1", AGORA)).toBe("FALHOU");
    expect(roteador.rotearPreapproval).not.toHaveBeenCalled();
  });
});
