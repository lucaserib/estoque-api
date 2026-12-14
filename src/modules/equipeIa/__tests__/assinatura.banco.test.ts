import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("plano da Equipe IA no Postgres, com o Mercado Pago falso", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let assinatura: typeof import("../assinatura");
  let webhook: typeof import("@/modules/cobranca/webhookMercadoPago");
  let creditos: typeof import("@/modules/ia/creditos");
  let plano: typeof import("../plano");
  const contaId = `teste-plano-${Date.now()}`;
  const usuario = { id: contaId, contaId, email: `${contaId}@teste.local`, emailVerificadoEm: new Date() };
  let pagamentoId = 900_000 + Math.floor(Math.random() * 1000);

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, MP_PROVEDOR_FALSO: "1", EMAIL_PROVEDOR: "console" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    assinatura = await import("../assinatura");
    webhook = await import("@/modules/cobranca/webhookMercadoPago");
    creditos = await import("@/modules/ia/creditos");
    plano = await import("../plano");
    await prisma.user.create({ data: { id: contaId, email: usuario.email, emailVerificadoEm: new Date() } });
  });

  afterAll(async () => {
    await prisma.pagamentoPlataforma.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  function pagamento(status: string) {
    return {
      id: pagamentoId,
      status,
      external_reference: assinatura.referenciaDaEquipe(contaId, "essencial"),
      transaction_amount: 59,
      date_approved: new Date().toISOString(),
    } as unknown as import("@/services/mercadoPagoService").PagamentoMercadoPago;
  }

  it("assinar o Essencial abre o checkout e, com o pagamento aprovado, libera 500 créditos e o teto do plano", async () => {
    const resultado = await assinatura.assinarPlanoDaEquipe({ usuario, planoId: "essencial" });
    expect(resultado.tipo).toBe("CHECKOUT");
    const linha = await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } });
    await webhook.tratarPreapproval({ id: linha.mpPreapprovalId!, status: "authorized", init_point: "", payer_email: usuario.email, auto_recurring: { transaction_amount: 59, frequency: 1, frequency_type: "months" } });
    expect(await webhook.tratarPagamento(pagamento("approved"))).toBe("APROVADO");
    expect(await creditos.saldoCreditos(contaId)).toBe(500);
    const atual = await plano.planoDaConta(contaId);
    expect(atual).toMatchObject({ origem: "ASSINATURA", planoId: "essencial", creditosDoCiclo: 500 });
    expect(atual.tetoMicro).toBe(500 * 4.5 * 1_000_000);
    expect(await prisma.pagamentoPlataforma.count({ where: { contaId, tipo: "EQUIPE_IA" } })).toBe(1);
  });

  it("o mesmo aviso de pagamento repetido não dá crédito de novo", async () => {
    expect(await webhook.tratarPagamento(pagamento("approved"))).toBe("REPETIDO");
    expect(await creditos.saldoCreditos(contaId)).toBe(500);
  });

  it("subir de plano cobra a diferença proporcional e troca quando ela é paga, com crédito proporcional ao resto do ciclo", async () => {
    const resultado = await assinatura.assinarPlanoDaEquipe({ usuario, planoId: "profissional" });
    expect(resultado.tipo).toBe("CHECKOUT");
    const valor = resultado.tipo === "CHECKOUT" ? resultado.valorCentavos ?? 0 : 0;
    expect(valor).toBeGreaterThan(6900);
    expect(valor).toBeLessThanOrEqual(7000);
    expect((await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } })).plano).toBe("essencial");
    const { preferenciaFalsa } = await import("@/services/mercadoPagoFalso");
    const preferencia = preferenciaFalsa(new URL(resultado.tipo === "CHECKOUT" ? resultado.checkoutUrl : "http://x").searchParams.get("preferencia")!)!;
    const diferenca = { id: pagamentoId + 500, status: "approved", external_reference: String(preferencia.external_reference), transaction_amount: valor / 100, date_approved: new Date().toISOString() } as unknown as import("@/services/mercadoPagoService").PagamentoMercadoPago;
    expect(await webhook.tratarPagamento(diferenca)).toBe("SUBIU");
    const saldo = await creditos.saldoCreditos(contaId);
    expect(saldo - 500).toBeGreaterThan(900);
    expect(saldo - 500).toBeLessThanOrEqual(1000);
    expect((await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } })).plano).toBe("profissional");
  });

  it("descer de plano fica para o próximo ciclo", async () => {
    const resultado = await assinatura.assinarPlanoDaEquipe({ usuario, planoId: "essencial" });
    expect(resultado.tipo).toBe("AGENDADO");
    const linha = await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } });
    expect(linha).toMatchObject({ plano: "profissional", planoProximoCiclo: "essencial" });
  });

  it("estorno tira o que sobrou do lote do pagamento", async () => {
    expect(await webhook.tratarPagamento(pagamento("refunded"))).toBe("ESTORNADO");
    const lote = await prisma.loteCreditoIa.findUniqueOrThrow({ where: { chaveIdempotencia: assinatura.chaveDoLoteDoPlano(String(pagamentoId)) } });
    expect(lote.quantidadeRestante).toBe(0);
  });

  it("cancelar mantém a equipe até o fim do período pago", async () => {
    const { usaAte } = await assinatura.cancelarAssinaturaDaEquipe(contaId);
    expect(usaAte).not.toBeNull();
    expect((await plano.planoDaConta(contaId)).origem).toBe("ASSINATURA");
    expect((await plano.planoDaConta(contaId, new Date(usaAte!.getTime() + 60_000))).origem).not.toBe("ASSINATURA");
    pagamentoId += 1;
  });
});
