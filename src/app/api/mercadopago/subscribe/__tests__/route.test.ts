import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const AGORA = new Date("2026-11-10T12:00:00.000Z");
const FIM_TESTE = new Date("2026-11-14T12:00:00.000Z");

const prismaMock = vi.hoisted(() => ({ subscription: { update: vi.fn(async () => ({})) } }));
const mp = vi.hoisted(() => ({
  createPreapproval: vi.fn(async () => ({ id: "pre-1", init_point: "https://mp/checkout" })),
  cancelPreapproval: vi.fn(async () => ({})),
}));
const conferencia = vi.hoisted(() => ({ conferirAssinaturaNoMercadoPago: vi.fn(async () => "NADA_A_CONFERIR") }));
const situacao = vi.hoisted(() => ({
  criarAssinaturaDaConta: vi.fn(),
  invalidarSituacaoConta: vi.fn(),
}));
const cupons = vi.hoisted(() => ({ validarCupom: vi.fn(), registrarUsoCupom: vi.fn(async () => true) }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/helpers/verifyUser", () => ({
  verifyUser: vi.fn(async () => ({ id: "dono-1", contaId: "dono-1", role: "ADMIN", email: "dono@loja.com" })),
}));
vi.mock("@/services/mercadoPagoService", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/services/mercadoPagoService")>()),
  MercadoPagoService: mp,
  isMercadoPagoConfigured: () => true,
}));
vi.mock("@/modules/conta/situacao", () => situacao);
vi.mock("@/modules/cobranca/conferirAssinatura", () => conferencia);
vi.mock("@/modules/comercial/configuracao", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/comercial/configuracao")>()),
  obterConfiguracaoComercial: vi.fn(async () => ({
    versao: 3,
    precoMensalCentavos: 3790,
    precoPrimeiroMesCentavos: 1970,
    precoAnualCentavos: 38970,
  })),
}));
vi.mock("@/modules/comercial/cupons", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/modules/comercial/cupons")>()),
  ...cupons,
}));

const { POST } = await import("../route");

function pedido(corpo: unknown) {
  return new NextRequest("https://app.skubo.test/api/mercadopago/subscribe", { method: "POST", body: JSON.stringify(corpo) });
}

describe("POST /api/mercadopago/subscribe", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ now: AGORA, toFake: ["Date"] });
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "TRIALING", trialEndsAt: FIM_TESTE });
    conferencia.conferirAssinaturaNoMercadoPago.mockResolvedValue("NADA_A_CONFERIR");
    mp.cancelPreapproval.mockResolvedValue({});
  });

  it("checkout anterior já autorizado no Mercado Pago: a conta é conferida antes e não se cria outra assinatura", async () => {
    conferencia.conferirAssinaturaNoMercadoPago.mockResolvedValue("ATIVA");
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "ACTIVE", trialEndsAt: FIM_TESTE, mpPreapprovalId: "pre-velho" });
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(400);
    expect(conferencia.conferirAssinaturaNoMercadoPago).toHaveBeenCalledWith("dono-1");
    expect(conferencia.conferirAssinaturaNoMercadoPago.mock.invocationCallOrder[0]).toBeLessThan(situacao.criarAssinaturaDaConta.mock.invocationCallOrder[0]);
    expect(mp.createPreapproval).not.toHaveBeenCalled();
    expect(mp.cancelPreapproval).not.toHaveBeenCalled();
  });

  it("ao recomeçar o checkout, o anterior que ficou pendente é cancelado no Mercado Pago depois de gravar o novo", async () => {
    conferencia.conferirAssinaturaNoMercadoPago.mockResolvedValue("PENDENTE");
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "TRIALING", trialEndsAt: FIM_TESTE, mpPreapprovalId: "pre-velho" });
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(200);
    expect(prismaMock.subscription.update).toHaveBeenCalledWith({ where: { userId: "dono-1" }, data: expect.objectContaining({ mpPreapprovalId: "pre-1" }) });
    expect(mp.cancelPreapproval).toHaveBeenCalledTimes(1);
    expect(mp.cancelPreapproval).toHaveBeenCalledWith("pre-velho");
    expect(prismaMock.subscription.update.mock.invocationCallOrder[0]).toBeLessThan(mp.cancelPreapproval.mock.invocationCallOrder[0]);
  });

  it("sem checkout anterior pendente, nada é cancelado no Mercado Pago", async () => {
    await POST(pedido({ plan: "MONTHLY" }));
    conferencia.conferirAssinaturaNoMercadoPago.mockResolvedValue("JA_CANCELADA");
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "CANCELED", trialEndsAt: FIM_TESTE, mpPreapprovalId: "pre-cancelado" });
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(200);
    expect(mp.cancelPreapproval).not.toHaveBeenCalled();
  });

  it("falha ao cancelar o checkout anterior não derruba o checkout novo", async () => {
    conferencia.conferirAssinaturaNoMercadoPago.mockResolvedValue("PENDENTE");
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "TRIALING", trialEndsAt: FIM_TESTE, mpPreapprovalId: "pre-velho" });
    mp.cancelPreapproval.mockRejectedValue(new Error("Mercado Pago fora do ar"));
    const erros = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(200);
    expect(await resposta.json()).toMatchObject({ checkoutUrl: "https://mp/checkout" });
    erros.mockRestore();
  });

  it("durante o teste, a cobrança começa no fim do teste e o preço contratado fica gravado", async () => {
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(200);
    expect(mp.createPreapproval).toHaveBeenCalledWith(
      expect.objectContaining({ transactionAmount: 19.7, startDate: FIM_TESTE, externalReference: "dono-1" })
    );
    expect(prismaMock.subscription.update).toHaveBeenCalledWith({
      where: { userId: "dono-1" },
      data: expect.objectContaining({ plan: "MONTHLY", precoContratadoCentavos: 3790, configuracaoVersao: 3, primeiraCobrancaCentavos: 1970 }),
    });
  });

  it("o endereço de volta é o endereço público do app, que o Mercado Pago exige, e não o do pedido", async () => {
    const antes = process.env.NEXT_PUBLIC_APP_URL;
    process.env.NEXT_PUBLIC_APP_URL = "https://loja.skubo.test/";
    try {
      await POST(new NextRequest("http://localhost:3220/api/mercadopago/subscribe", { method: "POST", body: JSON.stringify({ plan: "MONTHLY" }) }));
      expect(mp.createPreapproval).toHaveBeenCalledWith(expect.objectContaining({ backUrl: "https://loja.skubo.test/assinatura" }));
    } finally {
      if (antes === undefined) delete process.env.NEXT_PUBLIC_APP_URL;
      else process.env.NEXT_PUBLIC_APP_URL = antes;
    }
  });

  it("teste vencido cobra na hora", async () => {
    situacao.criarAssinaturaDaConta.mockResolvedValue({ id: "sub-1", status: "TRIALING", trialEndsAt: new Date("2026-11-01") });
    await POST(pedido({ plan: "ANNUAL" }));
    expect(mp.createPreapproval).toHaveBeenCalledWith(expect.objectContaining({ transactionAmount: 389.7, startDate: null }));
  });

  it("cupom reduz a primeira cobrança e é registrado para a conta", async () => {
    cupons.validarCupom.mockResolvedValue({ cupom: { id: "cup-1" }, descontoCentavos: 970, precoFinalCentavos: 1000 });
    await POST(pedido({ plan: "MONTHLY", cupom: "bemvindo" }));
    expect(cupons.validarCupom).toHaveBeenCalledWith("bemvindo", "PRIMEIRA_COBRANCA_MENSAL", "dono-1", 1970, { referencia: "sub-1" });
    expect(mp.createPreapproval).toHaveBeenCalledWith(expect.objectContaining({ transactionAmount: 10 }));
    expect(cupons.registrarUsoCupom).toHaveBeenCalledWith("cup-1", "dono-1", "sub-1");
    expect(prismaMock.subscription.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ primeiraCobrancaCentavos: 1000 }) })
    );
  });

  it("cupom inválido devolve 400 e não abre checkout", async () => {
    const { CupomInvalidoError } = await import("@/modules/comercial/cupons");
    cupons.validarCupom.mockRejectedValue(new CupomInvalidoError("Sua loja já usou este cupom."));
    const resposta = await POST(pedido({ plan: "MONTHLY", cupom: "repetido" }));
    expect(resposta.status).toBe(400);
    expect(mp.createPreapproval).not.toHaveBeenCalled();
  });

  it("sem informar outro, o pagador é o e-mail da conta do Skubo", async () => {
    await POST(pedido({ plan: "MONTHLY" }));
    expect(mp.createPreapproval).toHaveBeenCalledWith(expect.objectContaining({ payerEmail: "dono@loja.com" }));
    expect(prismaMock.subscription.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ mpPayerEmail: "dono@loja.com" }) }));
  });

  it("quem paga com outra conta do Mercado Pago informa o e-mail dela, e é esse que vai para o Mercado Pago", async () => {
    const resposta = await POST(pedido({ plan: "MONTHLY", emailPagador: "  Conta.MP@Loja.com " }));
    expect(resposta.status).toBe(200);
    expect(mp.createPreapproval).toHaveBeenCalledWith(expect.objectContaining({ payerEmail: "conta.mp@loja.com" }));
    expect(prismaMock.subscription.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ mpPayerEmail: "conta.mp@loja.com" }) }));
  });

  it("e-mail de pagador mal escrito é recusado antes de chamar o Mercado Pago", async () => {
    const resposta = await POST(pedido({ plan: "MONTHLY", emailPagador: "não é e-mail" }));
    expect(resposta.status).toBe(400);
    expect(mp.createPreapproval).not.toHaveBeenCalled();
  });

  it("quando o Mercado Pago não aceita o pagador, a resposta diz o que fazer em vez de erro genérico", async () => {
    const { MercadoPagoRespostaError } = await import("@/services/mercadoPagoService");
    for (const corpo of ['{"message":"User bad request","status":400}', '{"message":"Both payer and collector must be real or test users","status":400}', '{"message":"Payer and collector cannot be the same user","status":400}']) {
      mp.createPreapproval.mockRejectedValueOnce(new MercadoPagoRespostaError(400, "/preapproval", corpo));
      const resposta = await POST(pedido({ plan: "MONTHLY" }));
      expect(resposta.status).toBe(400);
      expect(await resposta.json()).toMatchObject({ code: "EMAIL_PAGADOR", error: expect.stringContaining("e-mail da sua conta do Mercado Pago") });
    }
    expect(prismaMock.subscription.update).not.toHaveBeenCalled();
  });

  it("quando o Mercado Pago limita as chamadas, a resposta pede para tentar de novo em vez de erro genérico", async () => {
    const { MercadoPagoRespostaError } = await import("@/services/mercadoPagoService");
    mp.createPreapproval.mockRejectedValueOnce(new MercadoPagoRespostaError(429, "/preapproval", '{"message":"local_rate_limited","status":429}'));
    const resposta = await POST(pedido({ plan: "MONTHLY" }));
    expect(resposta.status).toBe(503);
    expect(await resposta.json()).toEqual({ code: "MP_OCUPADO", error: "O Mercado Pago não respondeu agora. Espere alguns segundos e tente de novo." });
    expect(prismaMock.subscription.update).not.toHaveBeenCalled();
  });

  it("outro erro do Mercado Pago continua sendo falha do servidor, sem culpar o e-mail", async () => {
    const { MercadoPagoRespostaError } = await import("@/services/mercadoPagoService");
    const silencio = vi.spyOn(console, "error").mockImplementation(() => undefined);
    mp.createPreapproval.mockRejectedValueOnce(new MercadoPagoRespostaError(400, "/preapproval", '{"message":"Invalid value for back_url, must be a valid URL","status":400}'));
    expect((await POST(pedido({ plan: "MONTHLY" }))).status).toBe(500);
    mp.createPreapproval.mockRejectedValueOnce(new MercadoPagoRespostaError(500, "/preapproval", "erro interno"));
    expect((await POST(pedido({ plan: "MONTHLY" }))).status).toBe(500);
    silencio.mockRestore();
  });
});
