import type { Agente } from "../contrato";
import { analiseSemanal, processarAds } from "../../teo/processadores";
import { diaEmSaoPaulo, TODO_DIA } from "../../rotinas/agenda";

export const TEO: Agente = {
  id: "teo",
  gatilhos: [],
  rotinas: [
    {
      chave: "ads",
      tipo: "ads_do_dia",
      titulo: "Conferir o Mercado Ads",
      faixa: "LOTE",
      urgente: false,
      quando: { dias: TODO_DIA, horaMin: 6 * 60 + 30 },
      prioridade: 2,
      chaveDoTrabalho: (slot) => `ads:${diaEmSaoPaulo(slot)}`,
    },
    {
      chave: "semanal",
      tipo: "ads_semanal",
      titulo: "Fechar a semana do Ads",
      faixa: "LOTE",
      urgente: false,
      quando: { dias: [1], horaMin: 7 * 60 },
      prioridade: 1,
      chaveDoTrabalho: (slot) => `ads-semanal:${diaEmSaoPaulo(slot)}`,
    },
  ],
  trabalhos: { ads_do_dia: (trabalho) => processarAds(trabalho), ads_semanal: (trabalho) => analiseSemanal(trabalho) },
  aoSinal: () => null,
  aoPedido: (pedido) =>
    pedido.tipo === "PAUSAR_ADS_POR_RUPTURA"
      ? { tipo: "ads_do_dia", origem: "SISTEMA", chave: `pedido:${pedido.id}`, titulo: `Pausar Ads do anúncio ${String(pedido.dados.mlItemId)}: estoque acaba`, referenciaTipo: "ANUNCIO_ML", referenciaId: String(pedido.dados.mlItemId), faixa: "NORMAL" }
      : null,
  limitesPadrao: { porDia: 5, porAnuncioPorSemana: 1 },
  nunca: ["AUMENTAR_ORCAMENTO_ADS", "CRIAR_CAMPANHA"],
  pedidosQueAceita: ["PAUSAR_ADS_POR_RUPTURA"],
  metricaDeLucro: { nome: "Gasto cortado sem queda de venda", descricao: "Ads pausado ou com alvo mais alto onde a venda se manteve nos 14 dias seguintes." },
};
