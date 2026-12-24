import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("jornada: passo do cartão e checkout que não foi até o fim", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let situacao: typeof import("@/modules/conta/situacao");
  let webhook: typeof import("@/modules/cobranca/webhookMercadoPago");

  const sufixo = Date.now();
  const comCartao = `jornada-cartao-${sufixo}`;
  const semCartao = `jornada-sem-cartao-${sufixo}`;
  const contas = [comCartao, semCartao];
  const AGORA = new Date("2026-12-22T12:00:00.000Z");
  const DIA = 24 * 60 * 60 * 1000;
  const FIM_DO_TESTE = new Date(AGORA.getTime() + 7 * DIA);
  const variaveisAntes = { teste: process.env.TESTE_COM_CARTAO, cobranca: process.env.COBRANCA_OBRIGATORIA };

  function preapproval(id: string, status: string, contaId: string) {
    return {
      id,
      status,
      init_point: "https://mp.falso/checkout",
      payer_email: `${contaId}@teste.local`,
      external_reference: contaId,
      auto_recurring: { transaction_amount: 19.7, frequency: 1, frequency_type: "months", start_date: FIM_DO_TESTE.toISOString() },
      next_payment_date: FIM_DO_TESTE.toISOString(),
    } as never;
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.COBRANCA_OBRIGATORIA = "1";
    process.env.TESTE_COM_CARTAO = "1";
    process.env.MP_PROVEDOR_FALSO = "1";
    process.env.EMAIL_PROVEDOR = "console";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    situacao = await import("@/modules/conta/situacao");
    webhook = await import("@/modules/cobranca/webhookMercadoPago");
    for (const id of contas) {
      await prisma.user.create({ data: { id, email: `${id}@teste.local`, name: "Loja do Passo do Cartão" } });
      await prisma.subscription.create({
        data: { userId: id, status: "TRIALING", trialEndsAt: FIM_DO_TESTE, testeComCartao: id === comCartao, plan: "MONTHLY", mpPreapprovalId: `pre-${id}` },
      });
    }
  });

  afterAll(async () => {
    process.env.TESTE_COM_CARTAO = variaveisAntes.teste;
    process.env.COBRANCA_OBRIGATORIA = variaveisAntes.cobranca;
    if (!prisma) return;
    await prisma.alertaCobranca.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.eventoProduto.deleteMany({ where: { contaId: { in: contas } } }).catch(() => undefined);
    await prisma.emailEnviado.deleteMany({ where: { userId: { in: contas } } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("no passo do cartão, checkout cancelado no Mercado Pago não libera o teste nem cancela a conta", async () => {
    expect(await webhook.tratarPreapproval(preapproval(`pre-${comCartao}`, "cancelled", comCartao), AGORA)).toBe("CHECKOUT_DESCARTADO");
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: comCartao } });
    expect(assinatura).toMatchObject({ status: "TRIALING", mpPreapprovalId: null, currentPeriodEnd: null });
    const s = await situacao.obterSituacaoConta(comCartao, AGORA);
    expect(s).toMatchObject({ status: "TESTE", podeUsar: false, cartaoPendente: true });
    expect(await prisma.eventoProduto.count({ where: { contaId: comCartao, nome: "CANCELOU" } })).toBe(0);
  });

  it("no teste sem cartão, checkout cancelado deixa o teste como estava", async () => {
    expect(await webhook.tratarPreapproval(preapproval(`pre-${semCartao}`, "cancelled", semCartao), AGORA)).toBe("CHECKOUT_DESCARTADO");
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: semCartao } });
    expect(assinatura).toMatchObject({ status: "TRIALING", mpPreapprovalId: null });
    const s = await situacao.obterSituacaoConta(semCartao, AGORA);
    expect(s).toMatchObject({ status: "TESTE", podeUsar: true, cartaoPendente: false });
    expect(await prisma.eventoProduto.count({ where: { contaId: semCartao, nome: "CANCELOU" } })).toBe(0);
  });

  it("assinatura autorizada que não é a que a conta guarda vira alerta, uma vez só, e não muda a conta", async () => {
    await prisma.subscription.update({ where: { userId: comCartao }, data: { mpPreapprovalId: `pre-nova-${sufixo}` } });
    const antiga = preapproval(`pre-antiga-${sufixo}`, "authorized", comCartao);
    expect(await webhook.tratarPreapproval(antiga, AGORA)).toBe("ASSINATURA_SEM_VINCULO");
    expect(await webhook.tratarPreapproval(antiga, AGORA)).toBe("ASSINATURA_SEM_VINCULO");
    const alertas = await prisma.alertaCobranca.findMany({ where: { contaId: comCartao } });
    expect(alertas).toHaveLength(1);
    expect(alertas[0]).toMatchObject({ tipo: "ASSINATURA_SEM_VINCULO", mpPaymentId: `pre-antiga-${sufixo}`, referencia: comCartao, resolvidoEm: null });
    expect(alertas[0].detalhe).toMatchObject({ preapprovalId: `pre-antiga-${sufixo}`, valor: 19.7 });
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: comCartao } });
    expect(assinatura).toMatchObject({ status: "TRIALING", mpPreapprovalId: `pre-nova-${sufixo}` });
  });

  it("checkout antigo cancelado, que a conta não guarda mais, é ignorado sem alerta", async () => {
    expect(await webhook.tratarPreapproval(preapproval(`pre-antiga-${sufixo}`, "cancelled", comCartao), AGORA)).toBe("SEM_ASSINATURA");
    expect(await prisma.alertaCobranca.count({ where: { contaId: comCartao } })).toBe(1);
    const assinatura = await prisma.subscription.findUniqueOrThrow({ where: { userId: comCartao } });
    expect(assinatura).toMatchObject({ status: "TRIALING", mpPreapprovalId: `pre-nova-${sufixo}` });
  });
});
