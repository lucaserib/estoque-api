import type { TipoPagamentoPlataforma } from "@prisma/client";
import type { LinhaReceita } from "@/modules/comercial/linhas";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";
import type { ReferenciaLida } from "../referencia";

export interface ContextoPagamento {
  pagamento: PagamentoMercadoPago;
  ref: ReferenciaLida;
  contaId: string;
  anterior: { status: string } | null;
  agora: Date;
}

export interface ContaDaReferencia {
  contaId: string;
  existe: boolean;
}

export type GanchoDePagamento = (contexto: ContextoPagamento) => Promise<string>;

export interface LinhaDeCobranca {
  linha: LinhaReceita;
  tipo: TipoPagamentoPlataforma;
  contaDaReferencia(ref: ReferenciaLida): Promise<ContaDaReferencia | null>;
  aoAprovar: GanchoDePagamento;
  aoPendente?: GanchoDePagamento;
  aoRecusar?: GanchoDePagamento;
  aoCancelar?: GanchoDePagamento;
  aoEstornar?: GanchoDePagamento;
  aoContestar?: GanchoDePagamento;
  aoPausar?: GanchoDePagamento;
}

export async function contaPorId(contaId: string): Promise<ContaDaReferencia> {
  const { prisma } = await import("@/lib/prisma");
  const existe = Boolean(await prisma.user.findUnique({ where: { id: contaId }, select: { id: true } }));
  return { contaId, existe };
}
