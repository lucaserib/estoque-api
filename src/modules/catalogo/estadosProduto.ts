export type EstadoProduto = "NOVO" | "ATIVO" | "PARADO" | "SEM_ANUNCIO" | "FORA_DE_LINHA";

export const ESTADOS_PRODUTO: EstadoProduto[] = ["NOVO", "ATIVO", "PARADO", "SEM_ANUNCIO", "FORA_DE_LINHA"];

export const ROTULO_ESTADO: Record<EstadoProduto, string> = {
  NOVO: "Novo",
  ATIVO: "Ativo",
  PARADO: "Parado",
  SEM_ANUNCIO: "Sem anúncio",
  FORA_DE_LINHA: "Fora de linha",
};
