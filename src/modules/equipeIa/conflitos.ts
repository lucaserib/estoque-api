import type { AcaoPreco } from "./duda/decisao";
import type { AcaoAds } from "./teo/decisao";

export type Direcao = "SEGURAR_VENDA" | "PUXAR_VENDA";
export type MotivoDaDecisao = "PRAZO_ML" | "RUPTURA" | "MARGEM" | "CRESCIMENTO";

export const PRIORIDADE_DO_MOTIVO: Record<MotivoDaDecisao, number> = { PRAZO_ML: 4, RUPTURA: 3, MARGEM: 2, CRESCIMENTO: 1 };

export const NOME_DO_MOTIVO: Record<MotivoDaDecisao, string> = { PRAZO_ML: "prazo do Mercado Livre", RUPTURA: "estoque acabando", MARGEM: "margem", CRESCIMENTO: "vender mais" };

export interface Posicao {
  direcao: Direcao;
  motivo: MotivoDaDecisao;
}

export interface PosicaoDoAgente extends Posicao {
  agente: "duda" | "teo";
}

const DA_DUDA: Partial<Record<AcaoPreco, Posicao>> = {
  SUBIR_ABAIXO_DO_CUSTO: { direcao: "SEGURAR_VENDA", motivo: "MARGEM" },
  TESTAR_ALTA: { direcao: "SEGURAR_VENDA", motivo: "RUPTURA" },
  TESTAR_BAIXA: { direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" },
  PRECO_DE_SAIDA: { direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" },
};

const DO_TEO: Partial<Record<AcaoAds, Posicao>> = {
  PAUSAR_ATE_REPOR: { direcao: "SEGURAR_VENDA", motivo: "RUPTURA" },
  TIRAR_DA_CAMPANHA: { direcao: "SEGURAR_VENDA", motivo: "MARGEM" },
  SUBIR_ROAS_ALVO: { direcao: "SEGURAR_VENDA", motivo: "MARGEM" },
  ANUNCIAR: { direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" },
};

export function posicaoDaDuda(acao: AcaoPreco): Posicao | null {
  return DA_DUDA[acao] ?? null;
}

export function posicaoDoTeo(acao: AcaoAds): Posicao | null {
  return DO_TEO[acao] ?? null;
}

export function decidirConflito(a: PosicaoDoAgente, b: PosicaoDoAgente): { vence: PosicaoDoAgente; perde: PosicaoDoAgente } | null {
  if (a.direcao === b.direcao) return null;
  const diferenca = PRIORIDADE_DO_MOTIVO[a.motivo] - PRIORIDADE_DO_MOTIVO[b.motivo];
  if (diferenca > 0) return { vence: a, perde: b };
  if (diferenca < 0) return { vence: b, perde: a };
  return a.direcao === "SEGURAR_VENDA" ? { vence: a, perde: b } : { vence: b, perde: a };
}
