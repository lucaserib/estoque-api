import type { Agente } from "../contrato";
import { processarResumo } from "../../kubo/resumo";
import { processarReuniao } from "../../reuniao";
import { processarRotinaDaLoja } from "../../rotinas/daLoja";
import { diaEmSaoPaulo, TODO_DIA } from "../../rotinas/agenda";

export const KUBO: Agente = {
  id: "kubo",
  gatilhos: [],
  rotinas: [
    {
      chave: "resumo",
      tipo: "resumo_do_dia",
      titulo: "Resumo do dia",
      faixa: "NORMAL",
      urgente: false,
      quando: { dias: TODO_DIA, horaMin: 8 * 60 },
      prioridade: 3,
      chaveDoTrabalho: (slot) => `resumo:${diaEmSaoPaulo(slot)}`,
    },
    {
      chave: "reuniao",
      tipo: "reuniao_da_semana",
      titulo: "Reunião da semana",
      faixa: "NORMAL",
      urgente: false,
      quando: { dias: [5], horaMin: 17 * 60 },
      prioridade: 2,
      chaveDoTrabalho: (slot) => `reuniao:${diaEmSaoPaulo(slot)}`,
    },
  ],
  trabalhos: {
    resumo_do_dia: (trabalho) => processarResumo(trabalho),
    rotina_da_loja: (trabalho) => processarRotinaDaLoja(trabalho),
    reuniao_da_semana: (trabalho) => processarReuniao(trabalho),
  },
  aoSinal: () => null,
  aoPedido: () => null,
  limitesPadrao: { porDia: null, porAnuncioPorSemana: null },
  nunca: ["MUDAR_LIMITES_DA_EQUIPE", "COMPRAR_CREDITOS", "FALAR_COM_FORNECEDOR"],
  pedidosQueAceita: [],
  metricaDeLucro: { nome: "Decisões resolvidas", descricao: "Decisões suas fechadas no dia, com o resumo das 8h e a reunião da semana." },
};
