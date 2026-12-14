import { prisma } from "@/lib/prisma";
import { processarPagamentoCreditos } from "@/modules/ia/compraCreditos";
import { contaPorId, type ContextoPagamento, type LinhaDeCobranca } from "./tipos";

const processar = async (contexto: ContextoPagamento) => processarPagamentoCreditos(contexto.pagamento, contexto.agora);

export const linhaCreditos: LinhaDeCobranca = {
  linha: "creditos",
  tipo: "CREDITO_IA",
  contaDaReferencia: async (ref) => {
    const compra = await prisma.compraCreditoIa.findUnique({ where: { id: ref.id }, select: { contaId: true } });
    return compra ? contaPorId(compra.contaId) : null;
  },
  aoAprovar: processar,
  aoPendente: processar,
  aoRecusar: processar,
  aoCancelar: processar,
  aoEstornar: processar,
  aoContestar: processar,
};
