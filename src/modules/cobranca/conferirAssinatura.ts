import type { Subscription } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { MercadoPagoService } from "@/services/mercadoPagoService";
import { rotearPreapproval } from "./roteador";

export function precisaConferir(assinatura: Pick<Subscription, "status" | "mpPreapprovalId">): boolean {
  return Boolean(assinatura.mpPreapprovalId) && (assinatura.status === "TRIALING" || assinatura.status === "CANCELED");
}

export async function conferirAssinaturaNoMercadoPago(contaId: string, agora: Date = new Date()): Promise<string> {
  const assinatura = await prisma.subscription.findUnique({ where: { userId: contaId }, select: { status: true, mpPreapprovalId: true } });
  if (!assinatura || !precisaConferir(assinatura)) return "NADA_A_CONFERIR";
  try {
    const preapproval = await MercadoPagoService.getPreapproval(assinatura.mpPreapprovalId!);
    if (preapproval.status !== "authorized" && preapproval.status !== "cancelled") return "PENDENTE";
    return await rotearPreapproval(preapproval, agora);
  } catch (error) {
    console.error("[COBRANCA] Não foi possível conferir a assinatura no Mercado Pago:", error instanceof Error ? error.message : error);
    return "FALHOU";
  }
}
