import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("jornada: teste grátis, assinatura e cobrança no Mercado Pago", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let situacao: typeof import("@/modules/conta/situacao");
  let webhook: typeof import("@/modules/cobranca/webhookMercadoPago");

  const sufixo = Date.now();
  const contaId = `jornada-assinatura-${sufixo}`;
  const preapprovalId = `pre-jornada-${sufixo}`;
  const CADASTRO = new Date("2026-12-01T12:00:00.000Z");
  const DIA = 24 * 60 * 60 * 1000;
  const PAGAMENTO_1 = sufixo;
  const PAGAMENTO_2 = sufixo + 1;
  const depois = (dias: number) => new Date(CADASTRO.getTime() + dias * DIA);

  function preapproval(status: string) {
    return {
      id: preapprovalId,
      status,
      init_point: "https://mp.falso/checkout",
      payer_email: `${contaId}@teste.local`,
      external_reference: contaId,
      auto_recurring: { transaction_amount: 19.7, frequency: 1, frequency_type: "months", start_date: null },
      next_payment_date: depois(39).toISOString(),
    } as never;
  }

  function pagamento(id: number, status: string, aprovadoEm: Date) {
    return {
      id,
      status,
      external_reference: contaId,
      transaction_amount: 19.7,
      date_approved: status === "approved" ? aprovadoEm.toISOString() : null,
      date_created: aprovadoEm.toISOString(),
    } as never;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.COBRANCA_OBRIGATORIA = "1";
    process.env.MP_PROVEDOR_FALSO = "1";
    process.env.EMAIL_PROVEDOR = "console";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    situacao = await import("@/modules/conta/situacao");
    webhook = await import("@/modules/cobranca/webhookMercadoPago");
    const { MercadoPagoService } = await import("@/services/mercadoPagoService");
    vi.spyOn(MercadoPagoService, "updatePreapprovalAmount").mockResolvedValue(undefined as never);
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local`, name: "Loja Jornada" } });
  });

  afterAll(async () => {
    if (!prisma) return;
    await prisma.pagamentoPlataforma.deleteMany({ where: { contaId } });
    await prisma.eventoProduto.deleteMany({ where: { userId: contaId } }).catch(() => undefined);
    await prisma.emailEnviado.deleteMany({ where: { userId: contaId } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("conta nova entra em teste grátis e pode usar", async () => {
    const s = await situacao.obterSituacaoConta(contaId, CADASTRO);
    expect(s.status).toBe("TESTE");
    expect(s.podeUsar).toBe(true);
    expect(s.diasRestantesTeste).toBeGreaterThan(0);
  });

  it("quando o teste acaba sem assinatura, a conta trava", async () => {
    const s = await situacao.obterSituacaoConta(contaId, depois(30));
    expect(s.status).toBe("VENCIDA");
    expect(s.podeUsar).toBe(false);
  });

  it("assinatura autorizada no Mercado Pago libera a conta", async () => {
    await prisma.subscription.update({ where: { userId: contaId }, data: { mpPreapprovalId: preapprovalId, plan: "MONTHLY" } });
    expect(await webhook.tratarPreapproval(preapproval("authorized"), depois(30))).toBe("ATIVA");
    const s = await situacao.obterSituacaoConta(contaId, depois(30));
    expect(s.status).toBe("ATIVA");
    expect(s.podeUsar).toBe(true);
  });

  it("primeiro pagamento aprovado abre o período e o mesmo aviso repetido não conta duas vezes", async () => {
    expect(await webhook.tratarPagamentoAssinatura(pagamento(PAGAMENTO_1, "approved", depois(30)), depois(30))).toBe("APROVADO");
    expect(await webhook.tratarPagamentoAssinatura(pagamento(PAGAMENTO_1, "approved", depois(30)), depois(30))).toBe("REPETIDO");
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: contaId } });
    expect(assinatura.billingCyclesCompleted).toBe(1);
    expect(assinatura.currentPeriodEnd!.getTime()).toBeGreaterThan(depois(55).getTime());
  });

  it("cobrança recusada deixa a conta inadimplente com tolerância e depois trava", async () => {
    expect(await webhook.tratarPagamentoAssinatura(pagamento(PAGAMENTO_2, "rejected", depois(60)), depois(60))).toBe("RECUSADO");
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: contaId } });
    const fim = assinatura.currentPeriodEnd!;
    const dentro = await situacao.obterSituacaoConta(contaId, new Date(fim.getTime() + 2 * DIA));
    expect(dentro.status).toBe("INADIMPLENTE");
    expect(dentro.podeUsar).toBe(true);
    const fora = await situacao.obterSituacaoConta(contaId, new Date(fim.getTime() + 6 * DIA));
    expect(fora.podeUsar).toBe(false);
  });

  it("cancelada no Mercado Pago, a conta usa até o fim do período pago", async () => {
    expect(await webhook.tratarPreapproval(preapproval("cancelled"), depois(61))).toBe("CANCELADA");
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: contaId } });
    const antesDoFim = await situacao.obterSituacaoConta(contaId, new Date(assinatura.currentPeriodEnd!.getTime() - DIA));
    expect(antesDoFim.status).toBe("CANCELADA");
    expect(antesDoFim.podeUsar).toBe(true);
    const depoisDoFim = await situacao.obterSituacaoConta(contaId, new Date(assinatura.currentPeriodEnd!.getTime() + DIA));
    expect(depoisDoFim.podeUsar).toBe(false);
  });
});
