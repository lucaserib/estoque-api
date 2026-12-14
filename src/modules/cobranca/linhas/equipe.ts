import { aplicarSubidaDaEquipe, estornarSubidaDaEquipe, tratarPagamentoDaEquipe } from "@/modules/equipeIa/assinatura";
import { contaPorId, type ContextoPagamento, type LinhaDeCobranca } from "./tipos";

export interface ReferenciaDaEquipe {
  contaId: string;
  plano: string;
  subida: boolean;
}

export function lerIdDaEquipe(id: string): ReferenciaDaEquipe | null {
  const [contaId, plano, marcador] = id.split(":");
  if (!contaId || !plano) return null;
  return { contaId, plano, subida: marcador === "subir" };
}

function equipeDoContexto(contexto: ContextoPagamento): ReferenciaDaEquipe {
  return lerIdDaEquipe(contexto.ref.id) ?? { contaId: contexto.contaId, plano: "", subida: false };
}

const assinatura = async (contexto: ContextoPagamento) => {
  const equipe = equipeDoContexto(contexto);
  return tratarPagamentoDaEquipe(contexto.pagamento, contexto.agora, { contaId: equipe.contaId, plano: equipe.plano });
};

export const linhaEquipe: LinhaDeCobranca = {
  linha: "equipe",
  tipo: "EQUIPE_IA",
  contaDaReferencia: async (ref) => {
    const equipe = lerIdDaEquipe(ref.id);
    return equipe ? contaPorId(equipe.contaId) : null;
  },
  aoAprovar: async (contexto) => {
    const equipe = equipeDoContexto(contexto);
    if (equipe.subida && contexto.anterior?.status === "approved") return "REPETIDO";
    if (equipe.subida) return aplicarSubidaDaEquipe({ contaId: equipe.contaId, planoId: equipe.plano, pagamento: contexto.pagamento, agora: contexto.agora });
    return assinatura(contexto);
  },
  aoPendente: async () => "PENDENTE",
  aoRecusar: async (contexto) => (equipeDoContexto(contexto).subida ? "RECUSADO" : assinatura(contexto)),
  aoCancelar: async (contexto) => (equipeDoContexto(contexto).subida ? "RECUSADO" : assinatura(contexto)),
  aoEstornar: async (contexto) => (equipeDoContexto(contexto).subida ? estornarSubidaDaEquipe(contexto.pagamento, contexto.agora) : assinatura(contexto)),
  aoContestar: async (contexto) => (equipeDoContexto(contexto).subida ? estornarSubidaDaEquipe(contexto.pagamento, contexto.agora) : assinatura(contexto)),
};
