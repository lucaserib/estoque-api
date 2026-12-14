import { prisma } from "@/lib/prisma";
import type { LinhaReceita } from "@/modules/comercial/linhas";
import { tratarPreapprovalDaEquipe } from "@/modules/equipeIa/assinatura";
import { MercadoPagoService, type MercadoPagoPreapproval, type PagamentoMercadoPago } from "@/services/mercadoPagoService";
import { linhaChavePropria } from "./linhas/chavePropria";
import { linhaCreditos } from "./linhas/creditos";
import { linhaEquipe } from "./linhas/equipe";
import { linhaImplantacao } from "./linhas/implantacao";
import { linhaSkubo, tratarPreapprovalDoSkubo } from "./linhas/skubo";
import type { ContextoPagamento, GanchoDePagamento, LinhaDeCobranca } from "./linhas/tipos";
import { lancarPagamento } from "./livro";
import { cancelarNotaDoPagamento, emitirNotaDoPagamento, reemitirNotasPendentes } from "./notaServico";
import { lerReferencia } from "./referencia";
import { registrarAlerta, registrarPagamentoPlataforma, type RegistrarPagamento } from "./registro";

export const LINHAS_DE_COBRANCA: Partial<Record<LinhaReceita, LinhaDeCobranca>> = {
  skubo: linhaSkubo,
  equipe: linhaEquipe,
  creditos: linhaCreditos,
  implantacao: linhaImplantacao,
  chave_propria: linhaChavePropria,
};

export const MAX_TENTATIVAS_DE_GRAVACAO = 10;
const INTERVALO_DE_NOVA_TENTATIVA_MS = 10 * 60_000;

function ganchoDaSituacao(linha: LinhaDeCobranca, status: string): GanchoDePagamento | null {
  switch (status) {
    case "approved":
      return linha.aoAprovar;
    case "pending":
    case "in_process":
    case "in_mediation":
    case "authorized":
      return linha.aoPendente ?? null;
    case "rejected":
      return linha.aoRecusar ?? null;
    case "cancelled":
      return linha.aoCancelar ?? linha.aoRecusar ?? null;
    case "refunded":
      return linha.aoEstornar ?? null;
    case "charged_back":
      return linha.aoContestar ?? linha.aoEstornar ?? null;
    case "paused":
      return linha.aoPausar ?? null;
    default:
      return null;
  }
}

function textoDoErro(erro: unknown): string {
  return (erro instanceof Error ? erro.message : String(erro)).slice(0, 500);
}

export async function enfileirarAvisoPendente(topico: "payment" | "preapproval", recursoId: string, erro: unknown, agora: Date = new Date()): Promise<void> {
  await prisma.avisoPagamentoPendente.upsert({
    where: { topico_recursoId: { topico, recursoId } },
    create: { topico, recursoId, tentativas: 1, proximaEm: new Date(agora.getTime() + INTERVALO_DE_NOVA_TENTATIVA_MS), ultimoErro: textoDoErro(erro) },
    update: { tentativas: { increment: 1 }, proximaEm: new Date(agora.getTime() + INTERVALO_DE_NOVA_TENTATIVA_MS), ultimoErro: textoDoErro(erro), resolvidoEm: null },
  });
}

export interface OpcoesDoRoteador {
  registrar?: RegistrarPagamento;
}

export async function rotearPagamento(pagamento: PagamentoMercadoPago, agora: Date = new Date(), opcoes: OpcoesDoRoteador = {}): Promise<string> {
  const mpPaymentId = String(pagamento.id);
  const externa = pagamento.external_reference?.trim() ?? "";
  if (!externa) {
    await registrarAlerta({ tipo: "SEM_REFERENCIA", chave: `sem-referencia:${mpPaymentId}`, mpPaymentId }).catch(() => false);
    return "SEM_REFERENCIA";
  }
  if (externa.startsWith("ia:")) return "IGNORADO_ADDON_LEGADO";
  const ref = lerReferencia(externa);
  const linha = ref ? LINHAS_DE_COBRANCA[ref.linha] : undefined;
  if (!ref || !linha) {
    await registrarAlerta({ tipo: "REFERENCIA_DESCONHECIDA", chave: `referencia:${mpPaymentId}`, mpPaymentId, referencia: externa, detalhe: { status: pagamento.status } });
    return "REFERENCIA_DESCONHECIDA";
  }
  const conta = await linha.contaDaReferencia(ref);
  if (!conta) {
    const tipo = ref.linha === "creditos" ? "COMPRA_DESCONHECIDA" : "REFERENCIA_DESCONHECIDA";
    await registrarAlerta({ tipo, chave: `referencia:${mpPaymentId}`, mpPaymentId, referencia: externa, detalhe: { status: pagamento.status } }).catch(() => false);
    return tipo;
  }

  const lido = await prisma.pagamentoPlataforma.findUnique({ where: { mpPaymentId }, select: { status: true, processadoEm: true } });
  const anterior = lido?.processadoEm ? { status: lido.status } : null;
  try {
    await (opcoes.registrar ?? registrarPagamentoPlataforma)(pagamento, conta.contaId, linha.tipo, linha.linha);
  } catch (erro) {
    await enfileirarAvisoPendente("payment", mpPaymentId, erro, agora);
    return "GRAVACAO_PENDENTE";
  }

  await lancarPagamento(pagamento, conta.contaId, linha.linha, agora).catch((erro) => console.error("[COBRANCA] Falha ao lançar no livro", textoDoErro(erro)));

  if (!conta.existe) {
    await registrarAlerta({ tipo: "CONTA_INEXISTENTE", chave: `conta-inexistente:${mpPaymentId}`, mpPaymentId, referencia: externa, contaId: conta.contaId, detalhe: { status: pagamento.status } });
    return "CONTA_INEXISTENTE";
  }

  const gancho = ganchoDaSituacao(linha, pagamento.status);
  const contexto: ContextoPagamento = { pagamento, ref, contaId: conta.contaId, anterior, agora };
  let resultado = "SEM_MUDANCA";
  try {
    if (gancho) resultado = await gancho(contexto);
  } catch (erro) {
    await enfileirarAvisoPendente("payment", mpPaymentId, erro, agora).catch(() => undefined);
    throw erro;
  }
  await prisma.pagamentoPlataforma.updateMany({ where: { mpPaymentId }, data: { processadoEm: agora } });
  if (pagamento.status === "approved") await emitirNotaDoPagamento(pagamento, conta.contaId, linha.linha, agora).catch((erro) => console.error("[COBRANCA] Falha na nota fiscal", textoDoErro(erro)));
  if (pagamento.status === "refunded" || pagamento.status === "charged_back") await cancelarNotaDoPagamento(pagamento, "Pagamento estornado", agora).catch((erro) => console.error("[COBRANCA] Falha ao cancelar a nota fiscal", textoDoErro(erro)));
  return resultado;
}

export async function rotearPreapproval(preapproval: MercadoPagoPreapproval, agora: Date = new Date()): Promise<string> {
  const daEquipe = await tratarPreapprovalDaEquipe(preapproval, agora);
  if (daEquipe) return daEquipe;
  return tratarPreapprovalDoSkubo(preapproval, agora);
}

export async function reprocessarCobranca(agora: Date = new Date()) {
  const avisos = await reprocessarAvisosPendentes(agora);
  const notas = await reemitirNotasPendentes(agora);
  return { ...avisos, notasEmitidas: notas.emitidas, notasComFalha: notas.falharam };
}

export async function reprocessarAvisosPendentes(agora: Date = new Date(), limite = 50): Promise<{ resolvidos: number; falharam: number; alertas: number }> {
  const pendentes = await prisma.avisoPagamentoPendente.findMany({
    where: { resolvidoEm: null, proximaEm: { lte: agora }, tentativas: { lt: MAX_TENTATIVAS_DE_GRAVACAO } },
    orderBy: { proximaEm: "asc" },
    take: limite,
  });
  let resolvidos = 0;
  let falharam = 0;
  let alertas = 0;
  for (const aviso of pendentes) {
    try {
      const resultado =
        aviso.topico === "preapproval"
          ? await rotearPreapproval(await MercadoPagoService.getPreapproval(aviso.recursoId), agora)
          : await rotearPagamento(await MercadoPagoService.getPayment(aviso.recursoId), agora);
      if (resultado === "GRAVACAO_PENDENTE") throw new Error("A gravação falhou de novo.");
      await prisma.avisoPagamentoPendente.update({ where: { id: aviso.id }, data: { resolvidoEm: agora, ultimoErro: null } });
      resolvidos++;
    } catch (erro) {
      falharam++;
      const tentativas = aviso.tentativas + 1;
      await prisma.avisoPagamentoPendente.update({
        where: { id: aviso.id },
        data: { tentativas, proximaEm: new Date(agora.getTime() + INTERVALO_DE_NOVA_TENTATIVA_MS), ultimoErro: textoDoErro(erro) },
      });
      if (tentativas >= MAX_TENTATIVAS_DE_GRAVACAO) {
        const novo = await registrarAlerta({ tipo: "GRAVACAO_FALHOU", chave: `gravacao:${aviso.topico}:${aviso.recursoId}`, mpPaymentId: aviso.recursoId, detalhe: { topico: aviso.topico, erro: textoDoErro(erro) } });
        if (novo) alertas++;
      }
    }
  }
  return { resolvidos, falharam, alertas };
}
