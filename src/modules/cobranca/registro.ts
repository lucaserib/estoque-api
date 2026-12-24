import { Prisma, type TipoPagamentoPlataforma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import type { LinhaReceita } from "@/modules/comercial/linhas";
import { compraDaReferencia } from "@/modules/ia/compraCreditos";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";

export type RegistrarPagamento = (pagamento: PagamentoMercadoPago, contaId: string, tipo: TipoPagamentoPlataforma, linha: LinhaReceita) => Promise<void>;

export const registrarPagamentoPlataforma: RegistrarPagamento = async (pagamento, contaId, tipo, linha) => {
  const bruto = {
    id: pagamento.id,
    status: pagamento.status,
    status_detail: pagamento.status_detail ?? null,
    external_reference: pagamento.external_reference,
    transaction_amount: pagamento.transaction_amount ?? null,
    payment_method_id: pagamento.payment_method_id ?? null,
    payment_type_id: pagamento.payment_type_id ?? null,
    date_created: pagamento.date_created ?? null,
    date_approved: pagamento.date_approved ?? null,
  };
  const dados = {
    contaId,
    tipo,
    linha,
    valorCentavos: Math.round((pagamento.transaction_amount ?? 0) * 100),
    status: pagamento.status,
    metodo: pagamento.payment_type_id ?? pagamento.payment_method_id ?? null,
    aprovadoEm: pagamento.date_approved ? new Date(pagamento.date_approved) : null,
    referencia: pagamento.external_reference,
    compraId: compraDaReferencia(pagamento.external_reference),
    emailPagador: pagamento.payer?.email?.toLowerCase() ?? null,
    bruto: bruto as Prisma.InputJsonValue,
  };
  await prisma.pagamentoPlataforma.upsert({
    where: { mpPaymentId: String(pagamento.id) },
    update: dados,
    create: { mpPaymentId: String(pagamento.id), ...dados },
  });
};

export type TipoAlertaCobranca =
  | "SEM_REFERENCIA"
  | "REFERENCIA_DESCONHECIDA"
  | "CONTA_INEXISTENTE"
  | "COMPRA_DESCONHECIDA"
  | "SEM_ASSINATURA"
  | "ASSINATURA_SEM_VINCULO"
  | "GRAVACAO_FALHOU"
  | "ESTORNO_DE_SUBIDA"
  | "DIVERGENCIA";

export async function registrarAlerta(alerta: { tipo: TipoAlertaCobranca; chave: string; mpPaymentId?: string | null; referencia?: string | null; contaId?: string | null; detalhe?: Record<string, unknown> }): Promise<boolean> {
  try {
    await prisma.alertaCobranca.create({
      data: {
        chave: alerta.chave.slice(0, 300),
        tipo: alerta.tipo,
        mpPaymentId: alerta.mpPaymentId ?? null,
        referencia: alerta.referencia?.slice(0, 300) ?? null,
        contaId: alerta.contaId ?? null,
        detalhe: (alerta.detalhe ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
  const admins = await prisma.user.findMany({ where: { email: { in: emailsAdminPlataforma(), mode: "insensitive" } }, select: { id: true } });
  if (admins.length > 0) {
    await prisma.notification.createMany({
      data: admins.map((admin) => ({
        userId: admin.id,
        type: "SOLICITACAO_PLATAFORMA" as const,
        title: "Alerta de cobrança",
        body: `${alerta.tipo}${alerta.mpPaymentId ? ` no pagamento ${alerta.mpPaymentId}` : ""}. Confira em Admin, Receita.`,
        link: "/admin/receita",
      })),
    });
  }
  return true;
}
