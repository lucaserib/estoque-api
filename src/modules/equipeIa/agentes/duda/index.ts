import type { Agente } from "../contrato";
import { anotarPedidoDePreco, processarPrecos } from "../../duda/processadores";
import { diaEmSaoPaulo, TODO_DIA } from "../../rotinas/agenda";

export const DUDA: Agente = {
  id: "duda",
  gatilhos: [],
  rotinas: [
    {
      chave: "precos",
      tipo: "precos_do_dia",
      titulo: "Conferir os preços",
      faixa: "LOTE",
      urgente: false,
      quando: { dias: TODO_DIA, horaMin: 6 * 60 },
      prioridade: 2,
      chaveDoTrabalho: (slot) => `precos:${diaEmSaoPaulo(slot)}`,
    },
  ],
  trabalhos: { precos_do_dia: (trabalho) => processarPrecos(trabalho), anotar_pedido: (trabalho) => anotarPedidoDePreco(trabalho) },
  aoSinal: () => null,
  aoPedido: (pedido) =>
    pedido.tipo === "NAO_BAIXAR_PRECO"
      ? {
          tipo: "anotar_pedido",
          origem: "SISTEMA",
          chave: `pedido:${pedido.id}`,
          titulo: `não baixar o preço do anúncio ${String(pedido.dados.mlItemId)} enquanto o estoque estiver curto`,
          referenciaTipo: "ANUNCIO_ML",
          referenciaId: String(pedido.dados.mlItemId),
          faixa: "NORMAL",
        }
      : null,
  limitesPadrao: { porDia: 5, porAnuncioPorSemana: 1 },
  nunca: ["PRECO_ABAIXO_DA_MARGEM"],
  pedidosQueAceita: ["NAO_BAIXAR_PRECO"],
  metricaDeLucro: { nome: "Margem recuperada", descricao: "Diferença na sobra por venda dos anúncios em que a sugestão foi seguida, contada 14 dias depois." },
};
