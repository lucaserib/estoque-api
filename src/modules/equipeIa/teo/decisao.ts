import type { TipoRecomendacao } from "@/modules/anuncios/recomendacoes";

export type AcaoAds = "PAUSAR_ATE_REPOR" | "TIRAR_DA_CAMPANHA" | "SUBIR_ROAS_ALVO" | "ANUNCIAR" | "SEM_DADOS" | "MANTER";

export const COBERTURA_PARA_ANUNCIAR = 30;

export interface EntradaAds {
  tipo: TipoRecomendacao;
  temAds: boolean;
  gasto: number;
  roasAlvoSugerido: number | null;
  rupturaPedida: boolean;
  coberturaDias: number | null;
}

export interface DecisaoAds {
  acao: AcaoAds;
  reduzGasto: boolean;
  prioridade: number;
}

const decisao = (acao: AcaoAds, prioridade: number): DecisaoAds => ({ acao, prioridade, reduzGasto: acao === "PAUSAR_ATE_REPOR" || acao === "TIRAR_DA_CAMPANHA" || acao === "SUBIR_ROAS_ALVO" });

export function decidirAds(entrada: EntradaAds): DecisaoAds {
  const gastando = entrada.temAds && entrada.gasto > 0;
  if (entrada.rupturaPedida || entrada.tipo === "PAUSAR_ATE_REPOR") return entrada.temAds ? decisao("PAUSAR_ATE_REPOR", 1) : decisao("MANTER", 9);
  if (entrada.tipo === "SEM_MARGEM") return gastando ? decisao("TIRAR_DA_CAMPANHA", 2) : decisao("MANTER", 9);
  if (entrada.tipo === "PREJUIZO") return gastando ? decisao(entrada.roasAlvoSugerido !== null ? "SUBIR_ROAS_ALVO" : "TIRAR_DA_CAMPANHA", 3) : decisao("MANTER", 9);
  if (entrada.tipo === "ALVO_ACEITA_PREJUIZO") return entrada.temAds ? decisao("SUBIR_ROAS_ALVO", 4) : decisao("MANTER", 9);
  if (entrada.tipo === "BOM_CANDIDATO") return entrada.coberturaDias !== null && entrada.coberturaDias >= COBERTURA_PARA_ANUNCIAR ? decisao("ANUNCIAR", 6) : decisao("MANTER", 9);
  if (entrada.tipo === "SEM_DADOS") return gastando ? decisao("SEM_DADOS", 5) : decisao("MANTER", 9);
  return decisao("MANTER", 9);
}
