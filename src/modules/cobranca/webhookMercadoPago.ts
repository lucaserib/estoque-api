import type { TipoPagamentoPlataforma } from "@prisma/client";
import { linhaDoPagamento } from "@/modules/comercial/linhas";
import type { MercadoPagoPreapproval, PagamentoMercadoPago } from "@/services/mercadoPagoService";
import { registrarPagamentoPlataforma as registrar } from "./registro";
import { rotearPagamento, rotearPreapproval } from "./roteador";

export { aoCancelar } from "./linhas/skubo";

export async function registrarPagamentoPlataforma(pagamento: PagamentoMercadoPago, contaId: string, tipo: TipoPagamentoPlataforma): Promise<void> {
  await registrar(pagamento, contaId, tipo, linhaDoPagamento({ tipo, referencia: pagamento.external_reference }));
}

export async function tratarPreapproval(preapproval: MercadoPagoPreapproval, agora: Date = new Date()): Promise<string> {
  return rotearPreapproval(preapproval, agora);
}

export async function tratarPagamento(pagamento: PagamentoMercadoPago, agora: Date = new Date()): Promise<string> {
  return rotearPagamento(pagamento, agora);
}

export async function tratarPagamentoAssinatura(pagamento: PagamentoMercadoPago, agora: Date = new Date()): Promise<string> {
  return rotearPagamento(pagamento, agora);
}
