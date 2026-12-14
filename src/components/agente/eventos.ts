export const EVENTO_ABRIR_KUBO = "skubo:abrir-kubo";
export const EVENTO_KUBO_ATUALIZOU = "skubo:kubo-atualizou";

export type AbaKubo = "configurar" | "ajuda" | "loja" | "equipe";

export interface DetalheAbrirKubo {
  aba?: AbaKubo;
  perguntaChave?: string | null;
  pergunta?: string;
  enviar?: boolean;
}

export function abrirKubo(detalhe: DetalheAbrirKubo = {}) {
  window.dispatchEvent(new CustomEvent<DetalheAbrirKubo>(EVENTO_ABRIR_KUBO, { detail: detalhe }));
}

export function avisarKuboAtualizou() {
  window.dispatchEvent(new Event(EVENTO_KUBO_ATUALIZOU));
}

const TIPO_POR_PENDENCIA: Record<string, string> = {
  SEM_CUSTO: "custo",
  SEM_FORNECEDOR: "fornecedor",
  SEM_FORNECEDOR_PRINCIPAL: "principal",
  SEM_PRECO: "preco",
  SEM_EAN: "ean",
  MARGEM_NEGATIVA: "margem-negativa",
};

export function chavePerguntaDaPendencia(codigo: string, produtoId: string): string | null {
  const tipo = TIPO_POR_PENDENCIA[codigo];
  return tipo ? `${tipo}:${produtoId}` : null;
}

export function kuboResolvePendencia(codigo: string): boolean {
  return codigo in TIPO_POR_PENDENCIA;
}
