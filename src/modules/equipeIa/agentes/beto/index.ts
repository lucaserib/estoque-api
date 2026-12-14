import type { Agente } from "../contrato";
import { processarEstoque, processarPedidoDoFornecedor } from "../../beto/processadores";
import { diaEmSaoPaulo, TODO_DIA } from "../../rotinas/agenda";

export const BETO: Agente = {
  id: "beto",
  gatilhos: [],
  rotinas: [
    {
      chave: "estoque",
      tipo: "estoque_e_full",
      titulo: "Conferir estoque, Full e compras",
      faixa: "NORMAL",
      urgente: false,
      quando: { dias: TODO_DIA, horaMin: 7 * 60 },
      prioridade: 3,
      chaveDoTrabalho: (slot) => `estoque:${diaEmSaoPaulo(slot)}`,
    },
  ],
  trabalhos: {
    estoque_e_full: (trabalho) => processarEstoque(trabalho),
    fornecedor_com_problema: (trabalho) => processarPedidoDoFornecedor(trabalho),
  },
  aoSinal: () => null,
  aoPedido: (pedido) =>
    pedido.tipo === "FORNECEDOR_COM_PROBLEMA"
      ? {
          tipo: "fornecedor_com_problema",
          origem: "SISTEMA",
          chave: `pedido:${pedido.id}`,
          titulo: `Conferir o fornecedor: ${String(pedido.dados.motivo).slice(0, 120)}`,
          referenciaTipo: "PRODUTO",
          referenciaId: String(pedido.dados.produtoId),
          instrucao: JSON.stringify({ tipo: pedido.tipo, dados: pedido.dados }),
          faixa: "NORMAL",
        }
      : null,
  limitesPadrao: { porDia: null, porAnuncioPorSemana: null },
  nunca: ["ENVIAR_PEDIDO_FORNECEDOR"],
  pedidosQueAceita: ["FORNECEDOR_COM_PROBLEMA"],
  metricaDeLucro: { nome: "Ruptura evitada", descricao: "Produtos que acabariam e voltaram a ter estoque antes de zerar, com a venda diária de cada um." },
};
