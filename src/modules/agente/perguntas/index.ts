import type { ChaveTipoPergunta, TipoPergunta } from "../tipos";
import {
  tipoConectarBling,
  tipoConectarMercadoLivre,
  tipoEstoqueDivergente,
  tipoSincronizarAnuncios,
  tipoVendaIncompleta,
} from "./acoes";
import { tipoCusto } from "./custo";
import { tipoDespesasFixas } from "./despesasFixas";
import { tipoEan } from "./ean";
import { tipoFornecedor } from "./fornecedor";
import { tipoFornecedorLote } from "./fornecedorLote";
import { tipoImpostos } from "./impostos";
import { tipoMargemNegativa } from "./margemNegativa";
import { tipoMeta } from "./meta";
import { tipoPrazo } from "./prazo";
import { tipoPrazoPadrao } from "./prazoPadrao";
import { tipoPreco } from "./preco";
import { tipoPrincipal } from "./principal";
import { tipoProdutoFaltando } from "./produtoFaltando";
import { tipoVinculo } from "./vinculo";
import { tipoVinculoNfe } from "./vinculoNfe";
import { tipoCustoLote } from "./custoLote";
import { tipoAberturaAliquota, tipoAberturaFornecedores, tipoAberturaNota } from "./abertura";

export const TIPOS_PERGUNTA: Record<ChaveTipoPergunta, TipoPergunta> = {
  impostos: tipoImpostos,
  custo: tipoCusto,
  fornecedor: tipoFornecedor,
  "fornecedor-lote": tipoFornecedorLote,
  principal: tipoPrincipal,
  prazo: tipoPrazo,
  preco: tipoPreco,
  ean: tipoEan,
  vinculo: tipoVinculo,
  "produto-faltando": tipoProdutoFaltando,
  "prazo-padrao": tipoPrazoPadrao,
  "despesas-fixas": tipoDespesasFixas,
  meta: tipoMeta,
  "margem-negativa": tipoMargemNegativa,
  "sincronizar-anuncios": tipoSincronizarAnuncios,
  "estoque-divergente": tipoEstoqueDivergente,
  "conectar-mercado-livre": tipoConectarMercadoLivre,
  "conectar-bling": tipoConectarBling,
  "venda-incompleta": tipoVendaIncompleta,
  "vinculo-nfe": tipoVinculoNfe,
  "custo-lote": tipoCustoLote,
  "abertura-fornecedores": tipoAberturaFornecedores,
  "abertura-nota": tipoAberturaNota,
  "abertura-aliquota": tipoAberturaAliquota,
};

export function tipoDaPergunta(chave: string): TipoPergunta | null {
  return (TIPOS_PERGUNTA as Record<string, TipoPergunta>)[chave] ?? null;
}

export function tipoDaChavePergunta(perguntaChave: string): TipoPergunta | null {
  return tipoDaPergunta(perguntaChave.split(":")[0]);
}
