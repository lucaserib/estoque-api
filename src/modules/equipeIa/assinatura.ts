import type { AssinaturaEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import { concederLote, removerRestanteDoLote, validadeEmDias } from "@/modules/ia/creditos";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { obterSituacaoConta } from "@/modules/conta/situacao";
import { fimDoPeriodo } from "@/modules/cobranca/periodo";
import { montarReferencia } from "@/modules/cobranca/referencia";
import { registrarAlerta } from "@/modules/cobranca/registro";
import { urlDoApp } from "@/modules/email/config";
import { MercadoPagoService, centavosParaReais, isMercadoPagoConfigured, type MercadoPagoPreapproval, type PagamentoMercadoPago } from "@/services/mercadoPagoService";
import { registrarEvento as registrarEventoDoFunil } from "@/modules/clientes/eventos";
import { registrarEvento } from "./eventos";
import type { OfertaEquipeIa, PlanoEquipe } from "./oferta";
import { PLANO_CHAVE_PROPRIA } from "./plano";

const PREFIXO = "equipe-ia:";
const DIA_MS = 24 * 60 * 60 * 1000;

export function chaveDoTeste(contaId: string): string {
  return `equipe-teste:${contaId}`;
}

export function referenciaDaEquipe(contaId: string, plano: string): string {
  return `${PREFIXO}${contaId}:${plano}`;
}

export function lerReferenciaDaEquipe(referencia: string | null | undefined): { contaId: string; plano: string } | null {
  if (!referencia?.startsWith(PREFIXO)) return null;
  const [contaId, plano] = referencia.slice(PREFIXO.length).split(":");
  return contaId && plano ? { contaId, plano } : null;
}

export class AssinaturaEquipeError extends Error {
  constructor(
    mensagem: string,
    readonly status: 400 | 402 | 403 | 404 | 409 | 503 = 400,
    readonly codigo = "ASSINATURA_EQUIPE"
  ) {
    super(mensagem);
    this.name = "AssinaturaEquipeError";
  }
}

async function oferta(): Promise<OfertaEquipeIa> {
  return (await obterConfiguracaoComercial()).equipeIa;
}

export async function concederTesteDaEquipe(contaId: string, agora: Date = new Date()): Promise<boolean> {
  const { teste } = await oferta();
  if (teste.creditos <= 0 || teste.dias <= 0) return false;
  const { novo } = await concederLote(
    {
      contaId,
      origem: "TESTE",
      quantidade: teste.creditos,
      validoAte: validadeEmDias(teste.dias, agora),
      chaveIdempotencia: chaveDoTeste(contaId),
      descricao: `Teste grátis da Equipe IA: ${teste.creditos} créditos por ${teste.dias} dias`,
    },
    agora
  );
  return novo;
}

export async function testeAtivo(contaId: string, agora: Date = new Date()): Promise<{ creditos: number; ate: Date } | null> {
  const lote = await prisma.loteCreditoIa.findUnique({ where: { chaveIdempotencia: chaveDoTeste(contaId) } });
  if (!lote || lote.validoAte.getTime() <= agora.getTime()) return null;
  return { creditos: lote.quantidadeInicial, ate: lote.validoAte };
}

export function assinaturaVigente(assinatura: AssinaturaEquipeIa | null, agora: Date): boolean {
  return Boolean(assinatura && (assinatura.status === "ATIVA" || assinatura.status === "CANCELADA") && assinatura.periodoFim && assinatura.periodoFim > agora);
}

function planoPago(dados: OfertaEquipeIa, id: string): PlanoEquipe {
  const plano = dados.planos.find((p) => p.id === id && p.ativo && !p.incluido && p.precoCentavos > 0);
  if (!plano) throw new AssinaturaEquipeError("Plano não encontrado.", 404, "PLANO_INVALIDO");
  return plano;
}

async function avisarSemPagamento(email: string): Promise<void> {
  const admins = await prisma.user.findMany({ where: { email: { in: emailsAdminPlataforma(), mode: "insensitive" } }, select: { id: true } });
  if (admins.length === 0) return;
  await prisma.notification.createMany({
    data: admins.map((admin) => ({
      userId: admin.id,
      type: "SOLICITACAO_PLATAFORMA" as const,
      title: "Pedido de plano da Equipe IA",
      body: `${email} quis assinar um plano da Equipe IA, mas os pagamentos não estão configurados.`,
      link: "/admin/equipe-ia",
    })),
  });
}

export type ResultadoAssinatura = { tipo: "CHECKOUT"; checkoutUrl: string; valorCentavos?: number } | { tipo: "SUBIU"; creditosExtras: number } | { tipo: "AGENDADO"; aPartirDe: Date };

const VALOR_MINIMO_DA_DIFERENCA_CENTAVOS = 100;

function fracaoQueFalta(atual: AssinaturaEquipeIa, agora: Date): number {
  const total = atual.periodoFim!.getTime() - (atual.periodoInicio ?? agora).getTime();
  const restante = Math.max(0, atual.periodoFim!.getTime() - agora.getTime());
  return restante / Math.max(DIA_MS, total);
}

export async function trocarPlanoDaEquipe(contaId: string, planoId: string, agora: Date = new Date(), email?: string | null): Promise<ResultadoAssinatura> {
  const configuracao = await obterConfiguracaoComercial();
  const plano = planoPago(configuracao.equipeIa, planoId);
  const atual = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId } });
  if (!atual || atual.status !== "ATIVA" || !assinaturaVigente(atual, agora)) throw new AssinaturaEquipeError("Não há plano ativo para trocar.", 404, "SEM_PLANO");
  if (atual.plano === plano.id) throw new AssinaturaEquipeError("Este já é o seu plano.", 409, "MESMO_PLANO");

  if (plano.precoCentavos <= atual.precoContratadoCentavos) {
    if (atual.mpPreapprovalId && isMercadoPagoConfigured()) await MercadoPagoService.updatePreapprovalAmount(atual.mpPreapprovalId, centavosParaReais(plano.precoCentavos));
    await prisma.assinaturaEquipeIa.update({ where: { id: atual.id }, data: { planoProximoCiclo: plano.id } });
    return { tipo: "AGENDADO", aPartirDe: atual.periodoFim! };
  }

  const valorCentavos = Math.round((plano.precoCentavos - atual.precoContratadoCentavos) * fracaoQueFalta(atual, agora));
  if (valorCentavos < VALOR_MINIMO_DA_DIFERENCA_CENTAVOS) {
    await aplicarSubidaDaEquipe({ contaId, planoId: plano.id, pagamento: null, agora });
    const extras = await prisma.loteCreditoIa.findUnique({ where: { chaveIdempotencia: chaveDaSubida(contaId, plano.id, null, atual.periodoFim!) } });
    return { tipo: "SUBIU", creditosExtras: extras?.quantidadeInicial ?? 0 };
  }
  if (!isMercadoPagoConfigured()) throw new AssinaturaEquipeError("A troca de plano ainda não está disponível. Fale com a equipe Skubo.", 503, "PAGAMENTO_NAO_CONFIGURADO");
  const base = urlDoApp();
  const volta = `${base}/equipe-ia/planos?assinatura=ok`;
  const preferencia = await MercadoPagoService.criarPreferencia({
    items: [{ id: `equipe-${plano.id}-diferenca`, title: `Skubo Equipe IA: diferença para o plano ${plano.nome}`, quantity: 1, unit_price: centavosParaReais(valorCentavos), currency_id: "BRL" }],
    external_reference: montarReferencia("equipe", `${contaId}:${plano.id}:subir:${atual.periodoFim!.getTime()}`),
    notification_url: `${base}/api/mercadopago/webhook`,
    back_urls: { success: volta, pending: volta, failure: volta },
    auto_return: "approved",
    ...(email ? { payer: { email } } : {}),
    payment_methods: { installments: 1 },
    statement_descriptor: "SKUBO IA",
    metadata: { conta_id: contaId, plano: plano.id },
  });
  return { tipo: "CHECKOUT", checkoutUrl: preferencia.init_point, valorCentavos };
}

function chaveDaSubida(contaId: string, planoId: string, pagamentoId: string | null, periodoFim: Date): string {
  return pagamentoId ? `equipe-subir:${pagamentoId}` : `equipe-subir:gratis:${contaId}:${planoId}:${periodoFim.getTime()}`;
}

export async function aplicarSubidaDaEquipe(entrada: { contaId: string; planoId: string; pagamento: PagamentoMercadoPago | null; agora: Date }): Promise<string> {
  const { contaId, agora } = entrada;
  const configuracao = await obterConfiguracaoComercial();
  const plano = configuracao.equipeIa.planos.find((p) => p.id === entrada.planoId);
  const atual = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId } });
  if (!plano || !atual || !atual.periodoFim) return "SEM_ASSINATURA";
  if (atual.plano === plano.id) return "REPETIDO";
  const extras = Math.max(0, Math.round((plano.creditosMes - atual.creditosMes) * fracaoQueFalta(atual, agora)));
  await prisma.assinaturaEquipeIa.update({
    where: { id: atual.id },
    data: { plano: plano.id, precoContratadoCentavos: plano.precoCentavos, creditosMes: plano.creditosMes, planoProximoCiclo: null, configuracaoVersao: configuracao.versao },
  });
  if (atual.mpPreapprovalId && isMercadoPagoConfigured()) await MercadoPagoService.updatePreapprovalAmount(atual.mpPreapprovalId, centavosParaReais(plano.precoCentavos));
  if (extras > 0) {
    await concederLote({
      contaId,
      origem: "PLANO",
      quantidade: extras,
      validoAte: atual.periodoFim,
      chaveIdempotencia: chaveDaSubida(contaId, plano.id, entrada.pagamento ? String(entrada.pagamento.id) : null, atual.periodoFim),
      descricao: `Subiu para o plano ${plano.nome}: créditos proporcionais ao resto do mês`,
    });
  }
  await registrarEvento({ contaId, agente: "kubo", tipo: "CONFIGURACAO", texto: `registrou a troca para o plano ${plano.nome}.` });
  return "SUBIU";
}

export async function estornarSubidaDaEquipe(pagamento: PagamentoMercadoPago, agora: Date = new Date()): Promise<string> {
  const lote = await prisma.loteCreditoIa.findUnique({ where: { chaveIdempotencia: `equipe-subir:${pagamento.id}` } });
  if (lote) await removerRestanteDoLote(lote.id, "Estorno da diferença de plano da Equipe IA", `estorno-subida:${pagamento.id}`, agora);
  await registrarAlerta({ tipo: "ESTORNO_DE_SUBIDA", chave: `estorno-subida:${pagamento.id}`, mpPaymentId: String(pagamento.id), referencia: pagamento.external_reference, contaId: lote?.contaId ?? null, detalhe: { status: pagamento.status } }).catch(() => false);
  return "ESTORNADO";
}

export async function assinarPlanoDaEquipe(pedido: {
  usuario: { id: string; contaId: string; email: string; emailVerificadoEm: Date | null };
  planoId: string;
  agora?: Date;
}): Promise<ResultadoAssinatura> {
  const agora = pedido.agora ?? new Date();
  const { usuario } = pedido;
  if (!usuario.emailVerificadoEm) throw new AssinaturaEquipeError("Confirme seu e-mail antes de assinar. Use o aviso no topo da tela.", 403, "EMAIL_NAO_VERIFICADO");
  const situacao = await obterSituacaoConta(usuario.contaId, agora);
  if (!situacao.podeUsar) throw new AssinaturaEquipeError("A assinatura do Skubo precisa estar ativa para contratar a equipe.", 402, "ASSINATURA_INATIVA");
  const configuracao = await obterConfiguracaoComercial();
  const plano = planoPago(configuracao.equipeIa, pedido.planoId);
  const atual = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId: usuario.contaId } });

  if (atual && assinaturaVigente(atual, agora) && atual.status === "ATIVA") {
    if (atual.plano === plano.id) throw new AssinaturaEquipeError("Este já é o seu plano.", 409, "MESMO_PLANO");
    return trocarPlanoDaEquipe(usuario.contaId, plano.id, agora, usuario.email);
  }

  if (!isMercadoPagoConfigured()) {
    await avisarSemPagamento(usuario.email).catch(() => undefined);
    throw new AssinaturaEquipeError("A assinatura da Equipe IA ainda não está disponível. Avisamos a equipe Skubo, que vai falar com você.", 503, "PAGAMENTO_NAO_CONFIGURADO");
  }
  const preapproval = await MercadoPagoService.createPreapproval({
    reason: `Skubo Equipe IA: plano ${plano.nome}`,
    payerEmail: usuario.email,
    externalReference: referenciaDaEquipe(usuario.contaId, plano.id),
    backUrl: `${urlDoApp()}/equipe-ia/planos?assinatura=ok`,
    frequency: 1,
    frequencyType: "months",
    transactionAmount: centavosParaReais(plano.precoCentavos),
  });
  await prisma.assinaturaEquipeIa.upsert({
    where: { contaId: usuario.contaId },
    create: {
      contaId: usuario.contaId,
      plano: plano.id,
      status: "PENDENTE",
      precoContratadoCentavos: plano.precoCentavos,
      creditosMes: plano.creditosMes,
      configuracaoVersao: configuracao.versao,
      mpPreapprovalId: preapproval.id,
    },
    update: {
      plano: plano.id,
      status: "PENDENTE",
      precoContratadoCentavos: plano.precoCentavos,
      creditosMes: plano.creditosMes,
      configuracaoVersao: configuracao.versao,
      mpPreapprovalId: preapproval.id,
      canceladaEm: null,
      planoProximoCiclo: null,
    },
  });
  return { tipo: "CHECKOUT", checkoutUrl: preapproval.init_point };
}

export async function cancelarAssinaturaDaEquipe(contaId: string, agora: Date = new Date()): Promise<{ usaAte: Date | null }> {
  const atual = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId } });
  if (!atual || (atual.status !== "ATIVA" && atual.status !== "PENDENTE" && atual.status !== "INADIMPLENTE")) {
    throw new AssinaturaEquipeError("Não há plano ativo para cancelar.", 404, "SEM_PLANO");
  }
  if (atual.mpPreapprovalId && isMercadoPagoConfigured()) await MercadoPagoService.cancelPreapproval(atual.mpPreapprovalId);
  await prisma.assinaturaEquipeIa.update({ where: { id: atual.id }, data: { status: "CANCELADA", canceladaEm: agora, planoProximoCiclo: null } });
  return { usaAte: atual.periodoFim };
}

export async function tratarPreapprovalDaEquipe(preapproval: MercadoPagoPreapproval, agora: Date = new Date()): Promise<string | null> {
  const assinatura = await prisma.assinaturaEquipeIa.findUnique({ where: { mpPreapprovalId: preapproval.id } });
  if (!assinatura) return null;
  if (preapproval.status === "authorized" && assinatura.status === "PENDENTE") {
    await prisma.assinaturaEquipeIa.update({ where: { id: assinatura.id }, data: { status: "ATIVA" } });
    return "EQUIPE_AUTORIZADA";
  }
  if (preapproval.status === "cancelled" && assinatura.status !== "CANCELADA") {
    await prisma.assinaturaEquipeIa.update({ where: { id: assinatura.id }, data: { status: "CANCELADA", canceladaEm: agora } });
    return "EQUIPE_CANCELADA";
  }
  return "EQUIPE_SEM_MUDANCA";
}

export function chaveDoLoteDoPlano(pagamentoId: string): string {
  return `equipe-plano:${pagamentoId}`;
}

export async function tratarPagamentoDaEquipe(pagamento: PagamentoMercadoPago, agora: Date = new Date(), lida?: { contaId: string; plano: string }): Promise<string> {
  const referencia = lida ?? lerReferenciaDaEquipe(pagamento.external_reference);
  if (!referencia) return "SEM_REFERENCIA";
  const assinatura = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId: referencia.contaId } });
  if (!assinatura) return "SEM_ASSINATURA";
  const chave = chaveDoLoteDoPlano(String(pagamento.id));

  if (pagamento.status === "refunded" || pagamento.status === "charged_back") {
    const lote = await prisma.loteCreditoIa.findUnique({ where: { chaveIdempotencia: chave } });
    if (!lote) return "ESTORNO_SEM_LOTE";
    await removerRestanteDoLote(lote.id, "Estorno do plano da Equipe IA", `estorno-plano:${pagamento.id}`, agora);
    return "ESTORNADO";
  }
  if (pagamento.status === "rejected") {
    if (assinatura.status === "ATIVA") await prisma.assinaturaEquipeIa.update({ where: { id: assinatura.id }, data: { status: "INADIMPLENTE" } });
    return "RECUSADO";
  }
  if (pagamento.status !== "approved") return "SEM_MUDANCA";

  const existente = await prisma.loteCreditoIa.findUnique({ where: { chaveIdempotencia: chave } });
  if (existente) return "REPETIDO";
  const dados = await oferta();
  const proximo = assinatura.planoProximoCiclo ? dados.planos.find((p) => p.id === assinatura.planoProximoCiclo) : null;
  const creditos = proximo?.creditosMes ?? assinatura.creditosMes;
  const inicio = agora;
  const fim = fimDoPeriodo(inicio, "MONTHLY");
  const { novo } = await concederLote(
    {
      contaId: referencia.contaId,
      origem: "PLANO",
      quantidade: creditos,
      validoAte: fim,
      chaveIdempotencia: chave,
      descricao: `Plano ${proximo?.nome ?? dados.planos.find((p) => p.id === assinatura.plano)?.nome ?? assinatura.plano} da Equipe IA`,
    },
    agora
  );
  if (!novo) return "REPETIDO";
  await registrarEventoDoFunil(referencia.contaId, "EQUIPE_ASSINOU", { propriedades: { plano: proximo?.id ?? assinatura.plano } });
  await prisma.assinaturaEquipeIa.update({
    where: { id: assinatura.id },
    data: {
      status: assinatura.status === "CANCELADA" ? "CANCELADA" : "ATIVA",
      periodoInicio: inicio,
      periodoFim: fim,
      ...(proximo ? { plano: proximo.id, creditosMes: proximo.creditosMes, precoContratadoCentavos: proximo.precoCentavos, planoProximoCiclo: null } : {}),
    },
  });
  return "APROVADO";
}

export async function assinarChavePropria(pedido: {
  usuario: { id: string; contaId: string; email: string; emailVerificadoEm: Date | null };
  agora?: Date;
  oferta?: OfertaEquipeIa;
}): Promise<ResultadoAssinatura> {
  const agora = pedido.agora ?? new Date();
  const { usuario } = pedido;
  const dados = pedido.oferta ?? (await oferta());
  if (!dados.chavePropria.ativo) throw new AssinaturaEquipeError("A chave própria ainda não está à venda.", 404, "CHAVE_PROPRIA_DESLIGADA");
  if (!usuario.emailVerificadoEm) throw new AssinaturaEquipeError("Confirme seu e-mail antes de assinar. Use o aviso no topo da tela.", 403, "EMAIL_NAO_VERIFICADO");
  const credencial = await prisma.credencialIaConta.findUnique({ where: { contaId: usuario.contaId }, select: { situacao: true } });
  if (credencial?.situacao !== "ATIVA") throw new AssinaturaEquipeError("Cole e teste a chave da Anthropic antes de assinar.", 409, "SEM_CHAVE");
  const atual = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId: usuario.contaId } });
  if (atual && assinaturaVigente(atual, agora) && atual.status === "ATIVA") throw new AssinaturaEquipeError("Cancele o plano atual da Equipe IA antes de trocar para a chave própria.", 409, "PLANO_ATIVO");
  if (!isMercadoPagoConfigured()) throw new AssinaturaEquipeError("A assinatura ainda não está disponível. Fale com a equipe Skubo.", 503, "PAGAMENTO_NAO_CONFIGURADO");
  const preapproval = await MercadoPagoService.createPreapproval({
    reason: "Skubo Equipe IA: chave própria",
    payerEmail: usuario.email,
    externalReference: montarReferencia("chave_propria", usuario.contaId),
    backUrl: `${urlDoApp()}/equipe-ia/chave-propria?assinatura=ok`,
    frequency: 1,
    frequencyType: "months",
    transactionAmount: centavosParaReais(dados.chavePropria.precoCentavos),
  });
  const forma = { plano: PLANO_CHAVE_PROPRIA, status: "PENDENTE" as const, precoContratadoCentavos: dados.chavePropria.precoCentavos, creditosMes: 0, mpPreapprovalId: preapproval.id, canceladaEm: null, planoProximoCiclo: null };
  await prisma.assinaturaEquipeIa.upsert({ where: { contaId: usuario.contaId }, create: { contaId: usuario.contaId, ...forma }, update: forma });
  return { tipo: "CHECKOUT", checkoutUrl: preapproval.init_point };
}

export async function aprovarPagamentoDaChavePropria(contaId: string, pagamento: PagamentoMercadoPago, agora: Date = new Date()): Promise<string> {
  const assinatura = await prisma.assinaturaEquipeIa.findUnique({ where: { contaId } });
  if (!assinatura || assinatura.plano !== PLANO_CHAVE_PROPRIA) return "SEM_ASSINATURA";
  const inicio = pagamento.date_approved ? new Date(pagamento.date_approved) : agora;
  await prisma.assinaturaEquipeIa.update({
    where: { id: assinatura.id },
    data: { status: assinatura.status === "CANCELADA" ? "CANCELADA" : "ATIVA", periodoInicio: inicio, periodoFim: fimDoPeriodo(inicio, "MONTHLY") },
  });
  await registrarEventoDoFunil(contaId, "EQUIPE_ASSINOU", { propriedades: { plano: PLANO_CHAVE_PROPRIA } });
  return "APROVADO";
}

