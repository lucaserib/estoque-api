import type { Agente } from "../contrato";
import { processarDossie, processarPrazos } from "../../caio/processadores";
import { diaEmSaoPaulo, TODO_DIA } from "../../rotinas/agenda";

const turno = (slot: Date) => (slot.getUTCHours() < 15 ? "manha" : "tarde");

export const CAIO: Agente = {
  id: "caio",
  gatilhos: [],
  rotinas: [
    {
      chave: "prazos-manha",
      tipo: "prazos_reclamacoes",
      titulo: "Conferir prazos das reclamações (manhã)",
      faixa: "URGENTE",
      urgente: true,
      quando: { dias: TODO_DIA, horaMin: 8 * 60 },
      prioridade: 8,
      chaveDoTrabalho: (slot) => `prazos:${diaEmSaoPaulo(slot)}:${turno(slot)}`,
    },
    {
      chave: "prazos-tarde",
      tipo: "prazos_reclamacoes",
      titulo: "Conferir prazos das reclamações (tarde)",
      faixa: "URGENTE",
      urgente: true,
      quando: { dias: TODO_DIA, horaMin: 16 * 60 },
      prioridade: 8,
      chaveDoTrabalho: (slot) => `prazos:${diaEmSaoPaulo(slot)}:${turno(slot)}`,
    },
  ],
  trabalhos: {
    dossie_reclamacao: (trabalho) => processarDossie(trabalho),
    prazos_reclamacoes: (trabalho) => processarPrazos(trabalho),
  },
  aoSinal: () => null,
  aoPedido: () => null,
  limitesPadrao: { porDia: null, porAnuncioPorSemana: null },
  nunca: ["REEMBOLSO", "DEVOLUCAO", "MEDIACAO"],
  pedidosQueAceita: [],
  metricaDeLucro: { nome: "Prazo cumprido", descricao: "Reclamações respondidas dentro do prazo do Mercado Livre, que é o que pesa na reputação." },
};
