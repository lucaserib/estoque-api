import type { Agente } from "../contrato";
import { janelaDeQuinzeMinutos } from "../../nina/entrada";
import { processarBusca, processarMensagem, processarPergunta } from "../../nina/processadores";

export const NINA: Agente = {
  id: "nina",
  gatilhos: [],
  rotinas: [
    {
      chave: "buscar",
      tipo: "buscar_perguntas",
      titulo: "Conferir perguntas sem resposta",
      faixa: "URGENTE",
      urgente: true,
      quando: { aCadaMin: 15 },
      prioridade: 1,
      chaveDoTrabalho: (slot) => `buscar:${janelaDeQuinzeMinutos(slot)}`,
    },
  ],
  trabalhos: {
    responder_pergunta: (trabalho) => processarPergunta(trabalho),
    responder_mensagem: (trabalho) => processarMensagem(trabalho),
    buscar_perguntas: (trabalho) => processarBusca(trabalho),
  },
  aoSinal: () => null,
  aoPedido: (pedido) =>
    pedido.tipo === "DELEGAR"
      ? {
          tipo: "buscar_perguntas",
          origem: "ORDEM",
          chave: `pedido:${pedido.id}`,
          titulo: "Responder as perguntas em aberto",
          instrucao: String(pedido.dados.instrucao ?? ""),
          prioridade: 2,
        }
      : null,
  limitesPadrao: { porDia: null, porAnuncioPorSemana: null },
  nunca: ["REEMBOLSO", "DEVOLUCAO", "MEDIACAO", "PROMETER_DESCONTO", "PRAZO_FORA_DO_ANUNCIO", "CONTATO_FORA_DO_ML"],
  pedidosQueAceita: ["DELEGAR"],
  metricaDeLucro: { nome: "Tempo até a resposta", descricao: "Perguntas respondidas em menos de 1 hora e as que viraram venda em 48 horas (estimado)." },
};
