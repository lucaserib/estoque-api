import type { Agente } from "../contrato";
import { processarPedidoFicha, processarRevisao } from "../../lia/processadores";
import { diaEmSaoPaulo } from "../../rotinas/agenda";

export const LIA: Agente = {
  id: "lia",
  gatilhos: [],
  rotinas: [
    {
      chave: "revisao",
      tipo: "revisao_fichas",
      titulo: "Revisar as fichas dos anúncios",
      faixa: "LOTE",
      urgente: false,
      quando: { dias: [0], horaMin: 22 * 60 },
      prioridade: 1,
      chaveDoTrabalho: (slot) => `revisao:${diaEmSaoPaulo(slot)}`,
    },
  ],
  trabalhos: {
    revisao_fichas: (trabalho) => processarRevisao(trabalho),
    ficha_pedida: (trabalho) => processarPedidoFicha(trabalho),
  },
  aoSinal: () => null,
  aoPedido: (pedido) =>
    pedido.tipo === "FICHA_INCOMPLETA" || pedido.tipo === "FICHA_PRECISA_AVISO"
      ? {
          tipo: "ficha_pedida",
          origem: "SISTEMA",
          chave: `pedido:${pedido.id}`,
          titulo: pedido.tipo === "FICHA_INCOMPLETA" ? `Completar a ficha do anúncio ${String(pedido.dados.mlItemId)}` : `Aviso na descrição do anúncio ${String(pedido.dados.mlItemId)}`,
          referenciaTipo: "ANUNCIO_ML",
          referenciaId: String(pedido.dados.mlItemId),
          instrucao: JSON.stringify({ tipo: pedido.tipo, dados: pedido.dados }),
          faixa: "NORMAL",
        }
      : null,
  limitesPadrao: { porDia: 20, porAnuncioPorSemana: 1 },
  nunca: ["CRIAR_ANUNCIO", "PAUSAR_ANUNCIO", "ENCERRAR_ANUNCIO"],
  pedidosQueAceita: ["FICHA_INCOMPLETA", "FICHA_PRECISA_AVISO"],
  metricaDeLucro: { nome: "Pergunta evitada", descricao: "Perguntas que paravam de chegar depois que a ficha ou a descrição passou a responder." },
};
