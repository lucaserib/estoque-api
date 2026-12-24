import type { Subscription } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial, precoDoPlano } from "@/modules/comercial/configuracao";
import { registrarEvento } from "@/modules/clientes/eventos";
import { invalidarSituacaoConta } from "@/modules/conta/situacao";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { dispararAutomacao } from "@/modules/email/automacoes";
import { dataBR } from "@/modules/email/modelos/tipos";
import { aoEstornoDoIndicado, aoPagamentoAprovadoDoIndicado, aplicarPendentesDoTeste } from "@/modules/indicacao/fluxo";
import { restaurarPrecoDepoisDoDesconto } from "@/modules/indicacao/recompensa";
import { enviarEventoMeta } from "@/modules/marketing/metaCapi";
import { MercadoPagoService, centavosParaReais, type MercadoPagoPreapproval } from "@/services/mercadoPagoService";
import { fimDoPeriodo } from "../periodo";
import { fimDoAcessoAoCancelar, periodoAoAutorizar } from "../testeComCartao";
import { linksPesquisaCancelamento } from "../pesquisa";
import { lancarDescontoDeIndicacao } from "../livro";
import { lerReferencia } from "../referencia";
import { registrarAlerta } from "../registro";
import { contaPorId, type ContextoPagamento, type LinhaDeCobranca } from "./tipos";

const NOME_PLANO: Record<string, string> = { MONTHLY: "Mensal", ANNUAL: "Anual" };

async function dono(contaId: string) {
  return prisma.user.findUnique({ where: { id: contaId }, select: { id: true, name: true, email: true } });
}

async function assinaturaDoPagamento(contexto: ContextoPagamento): Promise<Subscription | null> {
  const assinatura = await prisma.subscription.findUnique({ where: { userId: contexto.contaId } });
  if (assinatura?.mpPreapprovalId) return assinatura;
  await registrarAlerta({
    tipo: "SEM_ASSINATURA",
    chave: `sem-assinatura:${contexto.pagamento.id}`,
    mpPaymentId: String(contexto.pagamento.id),
    referencia: contexto.pagamento.external_reference,
    contaId: contexto.contaId,
  }).catch(() => false);
  return null;
}

async function aoRecusar(contexto: ContextoPagamento): Promise<string> {
  const assinatura = await assinaturaDoPagamento(contexto);
  if (!assinatura) return "SEM_ASSINATURA";
  const { contaId } = contexto;
  const mpPaymentId = String(contexto.pagamento.id);
  await prisma.subscription.update({ where: { id: assinatura.id }, data: { status: "PAST_DUE" } });
  invalidarSituacaoConta(contaId);
  await registrarEvento(contaId, "PAGAMENTO_FALHOU", { propriedades: { mpPaymentId } });
  const pessoa = await dono(contaId);
  if (pessoa) {
    await dispararAutomacao({
      chave: "pagamento-falhou",
      contaId,
      destinatario: { id: pessoa.id, email: pessoa.email },
      chaveIdempotencia: `pagamento-falhou:${mpPaymentId}`,
    });
  }
  return "RECUSADO";
}

async function estorno(contexto: ContextoPagamento, motivo: string): Promise<string> {
  const assinatura = await assinaturaDoPagamento(contexto);
  if (!assinatura) return "SEM_ASSINATURA";
  await aoEstornoDoIndicado(contexto.contaId, motivo);
  return "ESTORNADO";
}

async function aoAprovar(contexto: ContextoPagamento): Promise<string> {
  const assinatura = await assinaturaDoPagamento(contexto);
  if (!assinatura) return "SEM_ASSINATURA";
  const { pagamento, contaId, agora } = contexto;
  const mpPaymentId = String(pagamento.id);
  if (contexto.anterior?.status === "approved") return "REPETIDO";
  const billingCyclesCompleted = assinatura.billingCyclesCompleted + 1;
  const aprovadoEm = pagamento.date_approved ? new Date(pagamento.date_approved) : agora;
  const fimAtual = assinatura.currentPeriodEnd?.getTime() ?? 0;
  const inicioPeriodo = fimAtual > aprovadoEm.getTime() && billingCyclesCompleted > 1 ? assinatura.currentPeriodEnd! : aprovadoEm;
  const fimPeriodo = fimDoPeriodo(inicioPeriodo, assinatura.plan);

  await prisma.subscription.update({
    where: { id: assinatura.id },
    data: { status: "ACTIVE", billingCyclesCompleted, currentPeriodStart: inicioPeriodo, currentPeriodEnd: fimPeriodo },
  });
  invalidarSituacaoConta(contaId);

  if (assinatura.descontoAplicadoCentavos) {
    await lancarDescontoDeIndicacao(mpPaymentId, contaId, assinatura.descontoAplicadoCentavos, agora).catch(() => undefined);
    await restaurarPrecoDepoisDoDesconto(assinatura);
  } else if (billingCyclesCompleted === 1 && assinatura.plan) {
    const recorrente = assinatura.precoContratadoCentavos ?? precoDoPlano(await obterConfiguracaoComercial(), assinatura.plan).recorrenteCentavos;
    await MercadoPagoService.updatePreapprovalAmount(assinatura.mpPreapprovalId!, centavosParaReais(recorrente));
  }

  if (billingCyclesCompleted === 1) {
    await aoPagamentoAprovadoDoIndicado(contaId, mpPaymentId, agora);
    await aplicarPendentesDoTeste(contaId, agora);
    await enviarEventoMeta({ nome: "Subscribe", idEvento: `assinatura-${mpPaymentId}`, userId: contaId, valorCentavos: Math.round((pagamento.transaction_amount ?? 0) * 100) });
  }

  const pessoa = await dono(contaId);
  if (pessoa) {
    await enviarEmailSemFalhar({
      para: pessoa.email,
      modelo: "recibo-assinatura",
      dados: {
        plano: assinatura.plan ? NOME_PLANO[assinatura.plan] : "Skubo",
        valorCentavos: Math.round((pagamento.transaction_amount ?? 0) * 100),
        pagoEm: aprovadoEm,
        proximaCobranca: fimPeriodo,
      },
      chaveIdempotencia: `recibo-assinatura:${mpPaymentId}`,
      userId: pessoa.id,
      contaId,
    });
  }
  return "APROVADO";
}

export const linhaSkubo: LinhaDeCobranca = {
  linha: "skubo",
  tipo: "ASSINATURA",
  contaDaReferencia: async (ref) => contaPorId(ref.id),
  aoAprovar,
  aoPendente: async () => "PENDENTE",
  aoRecusar,
  aoCancelar: aoRecusar,
  aoEstornar: (contexto) => estorno(contexto, "Pagamento estornado durante a carência."),
  aoContestar: (contexto) => estorno(contexto, "Pagamento contestado no cartão durante a carência."),
};

export async function aoCancelar(assinatura: Pick<Subscription, "id" | "userId" | "currentPeriodEnd">): Promise<void> {
  await registrarEvento(assinatura.userId, "CANCELOU");
  const pessoa = await dono(assinatura.userId);
  if (!pessoa) return;
  await dispararAutomacao({
    chave: "cancelou",
    contaId: assinatura.userId,
    destinatario: { id: pessoa.id, email: pessoa.email },
    chaveIdempotencia: `cancelou:${assinatura.id}:${assinatura.currentPeriodEnd?.toISOString() ?? "sem-periodo"}`,
    variaveis: {
      data_renovacao: assinatura.currentPeriodEnd ? dataBR(assinatura.currentPeriodEnd) : "o fim do período pago",
      pesquisa: linksPesquisaCancelamento(assinatura.userId)
        .map((link) => `- [${link.rotulo}](${link.url})`)
        .join("\n"),
    },
  });
}

async function alertarAssinaturaSemVinculo(preapproval: MercadoPagoPreapproval): Promise<string> {
  const ref = lerReferencia(preapproval.external_reference);
  const conta = ref?.linha === "skubo" ? await contaPorId(ref.id) : null;
  await registrarAlerta({
    tipo: "ASSINATURA_SEM_VINCULO",
    chave: `assinatura-sem-vinculo:${preapproval.id}`,
    mpPaymentId: preapproval.id,
    referencia: preapproval.external_reference,
    contaId: conta?.existe ? conta.contaId : null,
    detalhe: { preapprovalId: preapproval.id, valor: preapproval.auto_recurring.transaction_amount },
  });
  return "ASSINATURA_SEM_VINCULO";
}

export async function tratarPreapprovalDoSkubo(preapproval: MercadoPagoPreapproval, agora: Date): Promise<string> {
  const assinatura = await prisma.subscription.findUnique({ where: { mpPreapprovalId: preapproval.id } });
  if (!assinatura) {
    const legadoIa = await prisma.subscription.findUnique({ where: { mpPreapprovalIaId: preapproval.id }, select: { id: true } });
    if (legadoIa || preapproval.external_reference?.startsWith("ia:")) return "IGNORADO_ADDON_LEGADO";
    return preapproval.status === "authorized" ? alertarAssinaturaSemVinculo(preapproval) : "SEM_ASSINATURA";
  }

  if (preapproval.status === "authorized") {
    if (assinatura.pausadaAte) return "PAUSA_EM_ANDAMENTO";
    const inicioCobranca = preapproval.auto_recurring.start_date ? new Date(preapproval.auto_recurring.start_date) : null;
    const periodo = periodoAoAutorizar(inicioCobranca, agora, assinatura.plan);
    const primeiraVez = assinatura.status !== "ACTIVE";
    await prisma.subscription.update({
      where: { id: assinatura.id },
      data: {
        status: "ACTIVE",
        currentPeriodStart: assinatura.status === "ACTIVE" ? assinatura.currentPeriodStart : periodo.inicio,
        currentPeriodEnd: assinatura.status === "ACTIVE" && assinatura.currentPeriodEnd ? assinatura.currentPeriodEnd : periodo.fim,
        proximaCobrancaEm: preapproval.next_payment_date ? new Date(preapproval.next_payment_date) : periodo.inicio,
      },
    });
    invalidarSituacaoConta(assinatura.userId);
    if (primeiraVez) {
      await registrarEvento(assinatura.userId, "ASSINOU", { propriedades: { plano: assinatura.plan } });
      await enviarEventoMeta({ nome: "StartTrial", idEvento: `assinou-${assinatura.id}`, userId: assinatura.userId });
    }
    return "ATIVA";
  }

  if (preapproval.status === "cancelled") {
    if (assinatura.status === "CANCELED") return "JA_CANCELADA";
    if (assinatura.status === "TRIALING") {
      await prisma.subscription.update({ where: { id: assinatura.id }, data: { mpPreapprovalId: null } });
      invalidarSituacaoConta(assinatura.userId);
      return "CHECKOUT_DESCARTADO";
    }
    const usaAte = fimDoAcessoAoCancelar(assinatura, agora);
    await prisma.subscription.update({ where: { id: assinatura.id }, data: { status: "CANCELED", currentPeriodEnd: usaAte } });
    invalidarSituacaoConta(assinatura.userId);
    await aoCancelar({ ...assinatura, currentPeriodEnd: usaAte });
    return "CANCELADA";
  }

  return "SEM_MUDANCA";
}
