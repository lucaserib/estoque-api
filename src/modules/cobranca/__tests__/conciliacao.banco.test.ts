import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const DIA_MS = 86_400_000;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("conciliação diária e livro da plataforma", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let conciliacao: typeof import("../conciliacao");
  let roteador: typeof import("../roteador");
  let referencia: typeof import("../referencia");
  let falso: typeof import("@/services/mercadoPagoFalso");
  let comercial: typeof import("@/modules/admin/comercial");
  const sufixo = Date.now();
  const contas = [`teste-conc-a-${sufixo}`, `teste-conc-b-${sufixo}`];
  const agora = new Date();
  const competencia = agora.toISOString().slice(0, 7);
  let proximoId = 8_000_000 + Math.floor(Math.random() * 100_000);

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, MP_PROVEDOR_FALSO: "1", EMAIL_PROVEDOR: "console", PLATFORM_ADMIN_EMAILS: "" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    conciliacao = await import("../conciliacao");
    roteador = await import("../roteador");
    referencia = await import("../referencia");
    falso = await import("@/services/mercadoPagoFalso");
    comercial = await import("@/modules/admin/comercial");
    const { MercadoPagoService } = await import("@/services/mercadoPagoService");
    for (const contaId of contas) {
      await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
      const pre = await MercadoPagoService.createPreapproval({ reason: "Skubo", payerEmail: `${contaId}@teste.local`, transactionAmount: 37.9, frequency: 1, frequencyType: "months", backUrl: "http://x", externalReference: contaId });
      await prisma.subscription.create({ data: { userId: contaId, status: "TRIALING", plan: "MONTHLY", mpPreapprovalId: pre.id, trialEndsAt: new Date(agora.getTime() + 7 * DIA_MS) } });
    }
  });

  afterAll(async () => {
    for (const contaId of contas) {
      await prisma.lancamentoPlataforma.deleteMany({ where: { contaId } });
      await prisma.divergenciaPagamento.deleteMany({ where: { contaId } });
      await prisma.pagamentoPlataforma.deleteMany({ where: { contaId } });
      await prisma.alertaCobranca.deleteMany({ where: { contaId } });
      await prisma.pedidoImplantacao.deleteMany({ where: { contaId } });
      await prisma.emailEnviado.deleteMany({ where: { contaId } });
      await prisma.indicacao.deleteMany({ where: { indicadoContaId: contaId } }).catch(() => undefined);
      await prisma.subscription.deleteMany({ where: { userId: contaId } });
      await prisma.user.deleteMany({ where: { id: contaId } });
    }
    await prisma.$disconnect();
  });

  it("o pagamento aprovado vira receita, taxa do Mercado Pago e imposto no livro, e o estorno vira lançamento negativo", async () => {
    const pago = { id: proximoId++, status: "approved", external_reference: contas[0], transaction_amount: 37.9, date_approved: agora.toISOString(), fee_details: [{ type: "mercadopago_fee", amount: 1.89 }] } as unknown as PagamentoMercadoPago;
    expect(await roteador.rotearPagamento(pago, agora)).toBe("APROVADO");
    const lancamentos = await prisma.lancamentoPlataforma.findMany({ where: { contaId: contas[0] }, orderBy: { tipo: "asc" } });
    expect(lancamentos.map((l) => [l.tipo, l.valorCentavos, l.linha, l.competencia])).toEqual([
      ["IMPOSTO", -227, "skubo", competencia],
      ["RECEITA", 3790, "skubo", competencia],
      ["TAXA_MP", -189, "skubo", competencia],
    ]);
    await roteador.rotearPagamento({ ...pago, status: "refunded" }, agora);
    expect(await prisma.lancamentoPlataforma.findFirst({ where: { contaId: contas[0], tipo: "ESTORNO" } })).toMatchObject({ valorCentavos: -3790 });
    expect(await prisma.lancamentoPlataforma.count({ where: { contaId: contas[0] } })).toBe(4);
  });

  it("a soma dos lançamentos de receita do mês é igual ao MRR real", async () => {
    const pago = { id: proximoId++, status: "approved", external_reference: contas[1], transaction_amount: 79, date_approved: agora.toISOString() } as unknown as PagamentoMercadoPago;
    await roteador.rotearPagamento(pago, agora);
    const receita = await prisma.lancamentoPlataforma.aggregate({ where: { contaId: contas[1], tipo: "RECEITA", competencia }, _sum: { valorCentavos: true } });
    const pagamentos = await prisma.pagamentoPlataforma.findMany({ where: { contaId: contas[1], status: "approved" } });
    const { mrrCentavos } = comercial.mrrReal(pagamentos.map((p) => ({ contaId: p.contaId, valorCentavos: p.valorCentavos, aprovadoEm: p.aprovadoEm!, plano: "MONTHLY" as const })), agora);
    expect(receita._sum.valorCentavos).toBe(mrrCentavos);
    expect(mrrCentavos).toBe(7900);
  });

  it("pagamento aprovado que falta no Skubo é gravado pela conciliação", async () => {
    const pedido = await prisma.pedidoImplantacao.create({ data: { contaId: contas[1], autorId: contas[1], contato: "11 9", situacao: "AGUARDANDO_PAGAMENTO", valorCentavos: 49700 } });
    const noMp = falso.registrarPagamentoFalso({ id: proximoId++, status: "approved", external_reference: referencia.montarReferencia("implantacao", pedido.id), transaction_amount: 497, date_approved: agora.toISOString(), date_last_updated: agora.toISOString() });
    const resultado = await conciliacao.conciliarPagamentos(new Date(agora.getTime() + 60_000), 1);
    expect(resultado.faltaNoSkubo).toBeGreaterThanOrEqual(1);
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(noMp.id) } })).toBe(1);
    expect((await prisma.pedidoImplantacao.findUniqueOrThrow({ where: { id: pedido.id } })).situacao).toBe("PAGO");
    expect(await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { chave: `FALTA_NO_SKUBO:${noMp.id}` } })).toMatchObject({ situacao: "REPROCESSADA", contaId: contas[1] });
  });

  it("valor diferente vira alerta e não muda nada sozinho", async () => {
    const id = proximoId++;
    falso.registrarPagamentoFalso({ id, status: "approved", external_reference: contas[0], transaction_amount: 90, date_approved: agora.toISOString(), date_last_updated: agora.toISOString() });
    await prisma.pagamentoPlataforma.create({ data: { mpPaymentId: String(id), contaId: contas[0], tipo: "ASSINATURA", linha: "skubo", valorCentavos: 10000, status: "approved", aprovadoEm: agora, processadoEm: agora, bruto: {} } });
    await conciliacao.conciliarPagamentos(new Date(agora.getTime() + 60_000), 1);
    expect(await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { chave: `VALOR_DIFERENTE:${id}` } })).toMatchObject({ situacao: "ABERTA", noMp: { status: "approved", valorCentavos: 9000 }, noSkubo: { status: "approved", valorCentavos: 10000 } });
    expect((await prisma.pagamentoPlataforma.findUniqueOrThrow({ where: { mpPaymentId: String(id) } })).valorCentavos).toBe(10000);
    expect(await prisma.alertaCobranca.count({ where: { tipo: "DIVERGENCIA", mpPaymentId: String(id) } })).toBe(1);
  });

  it("pagamento que o Skubo tem e o Mercado Pago não conhece vira divergência", async () => {
    const id = `sumido-${sufixo}`;
    await prisma.pagamentoPlataforma.create({ data: { mpPaymentId: id, contaId: contas[0], tipo: "ASSINATURA", linha: "skubo", valorCentavos: 3790, status: "approved", aprovadoEm: agora, processadoEm: agora, bruto: {} } });
    await conciliacao.conciliarPagamentos(new Date(agora.getTime() + 60_000), 1);
    expect(await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { chave: `FALTA_NO_MP:${id}` } })).toMatchObject({ situacao: "ABERTA" });
  });
});
