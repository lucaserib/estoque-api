export type FonteDoFato = "ANUNCIO" | "PRODUTO" | "ESTOQUE" | "FRETE" | "POLITICA" | "RESPOSTA_APROVADA" | "REGRA_ML";

export interface Fato {
  id: string;
  rotulo: string;
  valor: string;
  fonte: FonteDoFato;
}

export interface Trecho {
  id: string;
  camada: "MEMORIA_LOJA" | "REGRA_ML" | "BASE_SKUBO";
  origemTipo: string;
  origemId: string;
  titulo: string;
  texto: string;
  nota: number;
}
