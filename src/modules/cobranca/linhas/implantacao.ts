import { prisma } from "@/lib/prisma";
import { registrarEvento } from "@/modules/clientes/eventos";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { urlDoApp } from "@/modules/email/config";
import { avisarAdminsDaImplantacao, pedirImplantacao } from "@/modules/equipeIa/implantacao";
import { MercadoPagoService, centavosParaReais, isMercadoPagoConfigured } from "@/services/mercadoPagoService";
import { montarReferencia } from "../referencia";
import { contaPorId, type ContextoPagamento, type LinhaDeCobranca } from "./tipos";

export class ImplantacaoIndisponivelError extends Error {
  readonly status = 409;
  readonly codigo = "IMPLANTACAO_INDISPONIVEL";

  constructor() {
    super("A implantação assistida não está disponível agora.");
    this.name = "ImplantacaoIndisponivelError";
  }
}

export type ResultadoPedidoImplantacao = { tipo: "CHECKOUT"; checkoutUrl: string; pedidoId: string } | { tipo: "PEDIDO"; pedidoId: string };

export async function pedirImplantacaoPaga(entrada: {
  usuario: { id: string; contaId: string; email: string };
  contato: string;
  melhorHorario?: string | null;
  observacao?: string | null;
}): Promise<ResultadoPedidoImplantacao> {
  const { implantacao } = (await obterConfiguracaoComercial()).equipeIa;
  if (!implantacao.ativo) throw new ImplantacaoIndisponivelError();
  const base = { contaId: entrada.usuario.contaId, autorId: entrada.usuario.id, contato: entrada.contato, melhorHorario: entrada.melhorHorario ?? null, observacao: entrada.observacao ?? null };
  if (!isMercadoPagoConfigured() || implantacao.precoCentavos <= 0) {
    const pedido = await pedirImplantacao(base);
    return { tipo: "PEDIDO", pedidoId: pedido.id };
  }
  const pedido = await pedirImplantacao({ ...base, situacao: "AGUARDANDO_PAGAMENTO", valorCentavos: implantacao.precoCentavos });
  const url = urlDoApp();
  const volta = `${url}/equipe-ia/planos?implantacao=ok`;
  const preferencia = await MercadoPagoService.criarPreferencia({
    items: [{ id: "implantacao-equipe-ia", title: "Skubo: implantação da Equipe IA", quantity: 1, unit_price: centavosParaReais(implantacao.precoCentavos), currency_id: "BRL" }],
    external_reference: montarReferencia("implantacao", pedido.id),
    notification_url: `${url}/api/mercadopago/webhook`,
    back_urls: { success: volta, pending: volta, failure: volta },
    auto_return: "approved",
    payer: { email: entrada.usuario.email },
    statement_descriptor: "SKUBO",
    metadata: { pedido_id: pedido.id, conta_id: entrada.usuario.contaId },
  });
  return { tipo: "CHECKOUT", checkoutUrl: preferencia.init_point, pedidoId: pedido.id };
}

async function pedidoDo(contexto: ContextoPagamento) {
  return prisma.pedidoImplantacao.findUnique({ where: { id: contexto.ref.id } });
}

async function aoAprovar(contexto: ContextoPagamento): Promise<string> {
  const pedido = await pedidoDo(contexto);
  if (!pedido) return "PEDIDO_DESCONHECIDO";
  const mpPaymentId = String(contexto.pagamento.id);
  if (contexto.anterior?.status === "approved" || pedido.mpPaymentId === mpPaymentId) return "REPETIDO";
  const valorCentavos = Math.round((contexto.pagamento.transaction_amount ?? 0) * 100);
  const atualizado = await prisma.pedidoImplantacao.updateMany({
    where: { id: pedido.id, situacao: { in: ["AGUARDANDO_PAGAMENTO", "NOVO"] } },
    data: { situacao: "PAGO", pagoEm: contexto.agora, mpPaymentId, valorCentavos: pedido.valorCentavos ?? valorCentavos },
  });
  if (atualizado.count === 0) return "REPETIDO";
  const dono = await prisma.user.findUnique({ where: { id: pedido.contaId }, select: { id: true, name: true, email: true } });
  if (dono) {
    await enviarEmailSemFalhar({
      para: dono.email,
      modelo: "implantacao-paga",
      dados: { nome: dono.name, valorCentavos: pedido.valorCentavos ?? valorCentavos, contato: pedido.contato },
      chaveIdempotencia: `implantacao-paga:${pedido.id}`,
      userId: dono.id,
      contaId: pedido.contaId,
    });
  }
  await avisarAdminsDaImplantacao(pedido, true);
  await registrarEvento(pedido.contaId, "EQUIPE_IMPLANTACAO_PAGA", { propriedades: { valorCentavos: pedido.valorCentavos ?? valorCentavos } });
  return "APROVADO";
}

async function aoEstornar(contexto: ContextoPagamento): Promise<string> {
  const pedido = await pedidoDo(contexto);
  if (!pedido) return "PEDIDO_DESCONHECIDO";
  await prisma.pedidoImplantacao.update({ where: { id: pedido.id }, data: { situacao: "ESTORNADO" } });
  return "ESTORNADO";
}

export const linhaImplantacao: LinhaDeCobranca = {
  linha: "implantacao",
  tipo: "IMPLANTACAO",
  contaDaReferencia: async (ref) => {
    const pedido = await prisma.pedidoImplantacao.findUnique({ where: { id: ref.id }, select: { contaId: true } });
    return pedido ? contaPorId(pedido.contaId) : null;
  },
  aoAprovar,
  aoPendente: async () => "PENDENTE",
  aoRecusar: async () => "RECUSADO",
  aoCancelar: async () => "RECUSADO",
  aoEstornar,
  aoContestar: aoEstornar,
};
