import { prisma } from "@/lib/prisma";
import { aprovarPagamentoDaChavePropria } from "@/modules/equipeIa/assinatura";
import { registrarAlerta } from "../registro";
import { contaPorId, type ContextoPagamento, type LinhaDeCobranca } from "./tipos";

async function aoRecusar(contexto: ContextoPagamento): Promise<string> {
  await prisma.assinaturaEquipeIa.updateMany({ where: { contaId: contexto.contaId, plano: "chave-propria", status: "ATIVA" }, data: { status: "INADIMPLENTE" } });
  return "RECUSADO";
}

async function aoEstornar(contexto: ContextoPagamento): Promise<string> {
  await registrarAlerta({ tipo: "ESTORNO_DE_SUBIDA", chave: `estorno-chave:${contexto.pagamento.id}`, mpPaymentId: String(contexto.pagamento.id), referencia: contexto.pagamento.external_reference, contaId: contexto.contaId, detalhe: { linha: "chave_propria", status: contexto.pagamento.status } }).catch(() => false);
  return "ESTORNADO";
}

export const linhaChavePropria: LinhaDeCobranca = {
  linha: "chave_propria",
  tipo: "CHAVE_PROPRIA",
  contaDaReferencia: async (ref) => contaPorId(ref.id),
  aoAprovar: async (contexto) => (contexto.anterior?.status === "approved" ? "REPETIDO" : aprovarPagamentoDaChavePropria(contexto.contaId, contexto.pagamento, contexto.agora)),
  aoPendente: async () => "PENDENTE",
  aoRecusar,
  aoCancelar: aoRecusar,
  aoEstornar,
  aoContestar: aoEstornar,
};
