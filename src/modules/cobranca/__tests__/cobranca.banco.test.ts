import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const DIA_MS = 86_400_000;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("cobrança única com o Mercado Pago falso", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let roteador: typeof import("../roteador");
  let referencia: typeof import("../referencia");
  let assinatura: typeof import("@/modules/equipeIa/assinatura");
  let implantacao: typeof import("../linhas/implantacao");
  let creditos: typeof import("@/modules/ia/creditos");
  let falso: typeof import("@/services/mercadoPagoFalso");
  const sufixo = Date.now();
  const contaId = `teste-cobranca-${sufixo}`;
  const contaApagada = `teste-cobranca-apagada-${sufixo}`;
  const agora = new Date();
  let proximoId = 7_000_000 + Math.floor(Math.random() * 100_000);
  const pagamento = (referenciaExterna: string, status: string, valor: number, extra: Partial<PagamentoMercadoPago> = {}): PagamentoMercadoPago => ({
    id: proximoId++,
    status,
    external_reference: referenciaExterna,
    transaction_amount: valor,
    date_approved: status === "approved" ? agora.toISOString() : null,
    date_created: agora.toISOString(),
    ...extra,
  });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, MP_PROVEDOR_FALSO: "1", EMAIL_PROVEDOR: "console", PLATFORM_ADMIN_EMAILS: "" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    roteador = await import("../roteador");
    referencia = await import("../referencia");
    assinatura = await import("@/modules/equipeIa/assinatura");
    implantacao = await import("../linhas/implantacao");
    creditos = await import("@/modules/ia/creditos");
    falso = await import("@/services/mercadoPagoFalso");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local`, emailVerificadoEm: agora } });
  });

  afterAll(async () => {
    for (const id of [contaId, contaApagada]) {
      await prisma.pagamentoPlataforma.deleteMany({ where: { contaId: id } });
      await prisma.alertaCobranca.deleteMany({ where: { contaId: id } });
      await prisma.movimentoCreditoIa.deleteMany({ where: { contaId: id } });
      await prisma.loteCreditoIa.deleteMany({ where: { contaId: id } });
      await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId: id } });
      await prisma.pedidoImplantacao.deleteMany({ where: { contaId: id } });
      await prisma.emailEnviado.deleteMany({ where: { contaId: id } });
      await prisma.subscription.deleteMany({ where: { userId: id } });
      await prisma.eventoProduto.deleteMany({ where: { contaId: id } });
    }
    await prisma.alertaCobranca.deleteMany({ where: { referencia: { contains: `${sufixo}` } } });
    await prisma.avisoPagamentoPendente.deleteMany({ where: { recursoId: { startsWith: "7" } } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("referência desconhecida responde, grava um alerta e nunca vira assinatura do Skubo", async () => {
    const resultado = await roteador.rotearPagamento(pagamento(`loja-x:${sufixo}`, "approved", 37.9));
    expect(resultado).toBe("REFERENCIA_DESCONHECIDA");
    expect(await prisma.alertaCobranca.count({ where: { tipo: "REFERENCIA_DESCONHECIDA", referencia: `loja-x:${sufixo}` } })).toBe(1);
    expect(await prisma.subscription.count({ where: { userId: contaId } })).toBe(0);
  });

  it("pagamento de conta apagada é registrado e vira alerta, sem recriar a conta", async () => {
    const pago = pagamento(contaApagada, "approved", 37.9);
    expect(await roteador.rotearPagamento(pago)).toBe("CONTA_INEXISTENTE");
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(pago.id), contaId: contaApagada, linha: "skubo" } })).toBe(1);
    expect(await prisma.alertaCobranca.count({ where: { tipo: "CONTA_INEXISTENTE", contaId: contaApagada } })).toBe(1);
    expect(await prisma.user.count({ where: { id: contaApagada } })).toBe(0);
    expect(await prisma.subscription.count({ where: { userId: contaApagada } })).toBe(0);
  });

  it("falha ao gravar vai para a fila e o cron grava", async () => {
    const registrado = falso.registrarPagamentoFalso({ id: proximoId++, status: "approved", external_reference: contaApagada, transaction_amount: 37.9, date_approved: agora.toISOString() });
    const pago = registrado as unknown as PagamentoMercadoPago;
    const resultado = await roteador.rotearPagamento(pago, agora, {
      registrar: async () => {
        throw new Error("banco fora do ar");
      },
    });
    expect(resultado).toBe("GRAVACAO_PENDENTE");
    const aviso = await prisma.avisoPagamentoPendente.findUniqueOrThrow({ where: { topico_recursoId: { topico: "payment", recursoId: String(pago.id) } } });
    expect(aviso).toMatchObject({ tentativas: 1, resolvidoEm: null });
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(pago.id) } })).toBe(0);

    const rodada = await roteador.reprocessarAvisosPendentes(new Date(agora.getTime() + 11 * 60_000));
    expect(rodada.resolvidos).toBeGreaterThanOrEqual(1);
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(pago.id) } })).toBe(1);
    expect((await prisma.avisoPagamentoPendente.findUniqueOrThrow({ where: { id: aviso.id } })).resolvidoEm).not.toBeNull();
  });

  it("efeito que falha depois de gravar não vira REPETIDO: o próximo aviso faz o efeito", async () => {
    const { MercadoPagoService } = await import("@/services/mercadoPagoService");
    const preapproval = await MercadoPagoService.createPreapproval({ reason: "Skubo", payerEmail: `${contaId}@teste.local`, transactionAmount: 37.9, frequency: 1, frequencyType: "months", backUrl: "http://x", externalReference: contaId });
    await prisma.subscription.create({ data: { userId: contaId, status: "TRIALING", plan: "MONTHLY", mpPreapprovalId: preapproval.id, trialEndsAt: new Date(agora.getTime() + 7 * DIA_MS) } });
    const pago = pagamento(contaId, "approved", 37.9);
    const linhas = (await import("../roteador")).LINHAS_DE_COBRANCA;
    const original = linhas.skubo!.aoAprovar;
    linhas.skubo!.aoAprovar = async () => {
      throw new Error("e-mail fora do ar");
    };
    await expect(roteador.rotearPagamento(pago)).rejects.toThrow("e-mail fora do ar");
    linhas.skubo!.aoAprovar = original;
    expect((await prisma.pagamentoPlataforma.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } })).processadoEm).toBeNull();
    expect(await roteador.rotearPagamento(pago)).toBe("APROVADO");
    expect((await prisma.subscription.findUniqueOrThrow({ where: { userId: contaId } })).billingCyclesCompleted).toBe(1);
    expect((await prisma.pagamentoPlataforma.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } })).processadoEm).not.toBeNull();
    expect(await roteador.rotearPagamento(pago)).toBe("REPETIDO");
    expect((await prisma.subscription.findUniqueOrThrow({ where: { userId: contaId } })).billingCyclesCompleted).toBe(1);
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
  });

  it("depois de 10 tentativas sem gravar vira alerta", async () => {
    const pago = falso.registrarPagamentoFalso({ id: proximoId++, status: "approved", external_reference: contaApagada, transaction_amount: 1 }) as unknown as PagamentoMercadoPago;
    await prisma.avisoPagamentoPendente.create({ data: { topico: "payment", recursoId: `${pago.id}-sumiu`, tentativas: 9, proximaEm: agora } });
    await roteador.reprocessarAvisosPendentes(new Date(agora.getTime() + 60_000));
    const aviso = await prisma.avisoPagamentoPendente.findUniqueOrThrow({ where: { topico_recursoId: { topico: "payment", recursoId: `${pago.id}-sumiu` } } });
    expect(aviso.tentativas).toBe(10);
    expect(await prisma.alertaCobranca.count({ where: { tipo: "GRAVACAO_FALHOU", mpPaymentId: `${pago.id}-sumiu` } })).toBe(1);
    await prisma.alertaCobranca.deleteMany({ where: { mpPaymentId: `${pago.id}-sumiu` } });
  });

  it("subir de R$ 59 para R$ 129 com 10 de 30 dias restantes cobra R$ 23,33 e só troca quando a diferença é paga", async () => {
    const { MercadoPagoService } = await import("@/services/mercadoPagoService");
    const preapproval = await MercadoPagoService.createPreapproval({ reason: "Equipe", payerEmail: `${contaId}@teste.local`, transactionAmount: 59, frequency: 1, frequencyType: "months", backUrl: "http://x", externalReference: assinatura.referenciaDaEquipe(contaId, "essencial") });
    await prisma.assinaturaEquipeIa.create({
      data: { contaId, plano: "essencial", status: "ATIVA", precoContratadoCentavos: 5900, creditosMes: 500, mpPreapprovalId: preapproval.id, periodoInicio: new Date(agora.getTime() - 20 * DIA_MS), periodoFim: new Date(agora.getTime() + 10 * DIA_MS) },
    });
    const troca = await assinatura.trocarPlanoDaEquipe(contaId, "profissional", agora);
    expect(troca).toMatchObject({ tipo: "CHECKOUT", valorCentavos: 2333 });
    const idPreferencia = new URL(troca.tipo === "CHECKOUT" ? troca.checkoutUrl : "http://x").searchParams.get("preferencia")!;
    const preferencia = falso.preferenciaFalsa(idPreferencia)!;
    expect((preferencia.items as Array<{ unit_price: number }>)[0].unit_price).toBe(23.33);
    expect(referencia.lerReferencia(String(preferencia.external_reference))?.linha).toBe("equipe");
    expect((await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } })).plano).toBe("essencial");

    const diferenca = pagamento(String(preferencia.external_reference), "approved", 23.33);
    expect(await roteador.rotearPagamento(diferenca)).toBe("SUBIU");
    const depois = await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } });
    expect(depois).toMatchObject({ plano: "profissional", precoContratadoCentavos: 12900, creditosMes: 1500 });
    expect((falso.preapprovalFalso(preapproval.id)?.auto_recurring as { transaction_amount: number }).transaction_amount).toBe(129);
    expect(await creditos.saldoCreditos(contaId)).toBe(333);
    expect(await roteador.rotearPagamento(diferenca)).toBe("REPETIDO");
    expect(await creditos.saldoCreditos(contaId)).toBe(333);
  });

  it("descer só vale no próximo ciclo", async () => {
    const troca = await assinatura.trocarPlanoDaEquipe(contaId, "essencial", agora);
    expect(troca.tipo).toBe("AGENDADO");
    expect(await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } })).toMatchObject({ plano: "profissional", planoProximoCiclo: "essencial" });
    const proximoCiclo = pagamento(assinatura.referenciaDaEquipe(contaId, "profissional"), "approved", 129);
    expect(await roteador.rotearPagamento(proximoCiclo, new Date(agora.getTime() + 11 * DIA_MS))).toBe("APROVADO");
    expect(await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId } })).toMatchObject({ plano: "essencial", planoProximoCiclo: null, creditosMes: 500 });
  });

  it("implantação paga: o pedido abre o checkout, o pagamento aprovado marca PAGO e manda o e-mail, e o estorno volta", async () => {
    const pedido = await implantacao.pedirImplantacaoPaga({ usuario: { id: contaId, contaId, email: `${contaId}@teste.local` }, contato: "11 99999-0000", melhorHorario: null, observacao: null });
    expect(pedido.tipo).toBe("CHECKOUT");
    const linha = await prisma.pedidoImplantacao.findFirstOrThrow({ where: { contaId } });
    expect(linha).toMatchObject({ situacao: "AGUARDANDO_PAGAMENTO", valorCentavos: 49700 });
    const pago = pagamento(referencia.montarReferencia("implantacao", linha.id), "approved", 497);
    expect(await roteador.rotearPagamento(pago)).toBe("APROVADO");
    expect(await prisma.pedidoImplantacao.findUniqueOrThrow({ where: { id: linha.id } })).toMatchObject({ situacao: "PAGO", mpPaymentId: String(pago.id) });
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(pago.id), tipo: "IMPLANTACAO", linha: "implantacao" } })).toBe(1);
    expect(await prisma.emailEnviado.count({ where: { contaId, modelo: "implantacao-paga" } })).toBe(1);
    expect(await prisma.eventoProduto.count({ where: { contaId, nome: "EQUIPE_IMPLANTACAO_PAGA" } })).toBe(1);
    expect(await roteador.rotearPagamento(pago)).toBe("REPETIDO");
    expect(await roteador.rotearPagamento({ ...pago, status: "refunded" })).toBe("ESTORNADO");
    expect((await prisma.pedidoImplantacao.findUniqueOrThrow({ where: { id: linha.id } })).situacao).toBe("ESTORNADO");
  });

  it("cada situação de cada linha tem um resultado e nenhuma derruba o aviso", async () => {
    const compra = await prisma.compraCreditoIa.create({ data: { contaId, autorId: contaId, pacoteId: "p", pacoteNome: "Pacote", perguntas: 50, precoCentavos: 2970, status: "PENDENTE", expiraEm: new Date(agora.getTime() + DIA_MS) } });
    const referencias: Array<[string, string]> = [
      ["skubo", contaId],
      ["equipe", assinatura.referenciaDaEquipe(contaId, "essencial")],
      ["implantacao", referencia.montarReferencia("implantacao", `inexistente-${sufixo}`)],
      ["creditos", `credito-ia:${compra.id}`],
    ];
    for (const [, ref] of referencias) {
      for (const status of ["pending", "in_process", "rejected", "cancelled", "refunded", "charged_back"]) {
        const resultado = await roteador.rotearPagamento(pagamento(ref, status, 10));
        expect(typeof resultado).toBe("string");
        expect(resultado.length).toBeGreaterThan(0);
      }
    }
    await prisma.compraCreditoIa.deleteMany({ where: { id: compra.id } });
  });

  it("chave própria: só assina com a chave validada, e o pagamento libera todos os agentes sem crédito", async () => {
    const conta = `teste-cobranca-chave-${sufixo}`;
    await prisma.user.create({ data: { id: conta, email: `${conta}@teste.local`, emailVerificadoEm: agora } });
    process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");
    const { invalidarConfiguracaoComercial } = await import("@/modules/comercial/configuracao");
    const { OFERTA_PADRAO } = await import("@/modules/equipeIa/oferta");
    const oferta = { ...OFERTA_PADRAO, chavePropria: { ...OFERTA_PADRAO.chavePropria, ativo: true } };
    const usuario = { id: conta, contaId: conta, email: `${conta}@teste.local`, emailVerificadoEm: agora };
    await expect(assinatura.assinarChavePropria({ usuario, agora, oferta })).rejects.toMatchObject({ codigo: "SEM_CHAVE" });
    const { salvarChavePropria } = await import("@/modules/ia/chavePropria");
    await salvarChavePropria({ contaId: conta, chave: `sk-ant-api03-${"z".repeat(70)}ZZZZ`, autorId: conta, limiteMensalDolares: null, testador: async () => "ATIVA" });
    const checkout = await assinatura.assinarChavePropria({ usuario, agora, oferta });
    expect(checkout.tipo).toBe("CHECKOUT");
    const linha = await prisma.assinaturaEquipeIa.findUniqueOrThrow({ where: { contaId: conta } });
    expect(linha).toMatchObject({ plano: "chave-propria", status: "PENDENTE", creditosMes: 0 });
    const pago = pagamento(referencia.montarReferencia("chave_propria", conta), "approved", 49);
    expect(await roteador.rotearPagamento(pago)).toBe("APROVADO");
    expect(await prisma.pagamentoPlataforma.count({ where: { mpPaymentId: String(pago.id), linha: "chave_propria", tipo: "CHAVE_PROPRIA" } })).toBe(1);
    const { planoDaConta, agentesDoPlano } = await import("@/modules/equipeIa/plano");
    expect(await planoDaConta(conta)).toMatchObject({ planoId: "chave-propria", chavePropria: true, creditosDoCiclo: 0 });
    expect(await agentesDoPlano(conta)).toHaveLength(7);
    invalidarConfiguracaoComercial();
    await prisma.credencialIaConta.deleteMany({ where: { contaId: conta } });
    await prisma.lancamentoPlataforma.deleteMany({ where: { contaId: conta } });
    await prisma.pagamentoPlataforma.deleteMany({ where: { contaId: conta } });
    await prisma.eventoProduto.deleteMany({ where: { contaId: conta } });
    await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId: conta } });
    await prisma.user.deleteMany({ where: { id: conta } });
  });
});
