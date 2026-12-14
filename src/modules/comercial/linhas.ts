export const LINHAS = ["skubo", "equipe", "creditos", "chave_propria", "implantacao", "conector"] as const;

export type LinhaReceita = (typeof LINHAS)[number];

export const NOME_DA_LINHA: Record<LinhaReceita, string> = {
  skubo: "Skubo",
  equipe: "Equipe IA",
  creditos: "Créditos avulsos",
  chave_propria: "Chave própria",
  implantacao: "Implantação",
  conector: "Conector",
};

const LINHA_DO_TIPO: Record<string, LinhaReceita> = {
  ASSINATURA: "skubo",
  EQUIPE_IA: "equipe",
  CREDITO_IA: "creditos",
  IMPLANTACAO: "implantacao",
  CHAVE_PROPRIA: "chave_propria",
};

export function ehLinha(valor: unknown): valor is LinhaReceita {
  return typeof valor === "string" && (LINHAS as readonly string[]).includes(valor);
}

export function linhaDoPagamento(pagamento: { linha?: string | null; tipo: string; referencia?: string | null }): LinhaReceita {
  if (ehLinha(pagamento.linha)) return pagamento.linha;
  const v2 = pagamento.referencia?.match(/^skubo:v2:([a-z_]+):/);
  if (v2 && ehLinha(v2[1])) return v2[1];
  if (pagamento.referencia?.startsWith("credito-ia:")) return "creditos";
  if (pagamento.referencia?.startsWith("equipe-ia:")) return "equipe";
  return LINHA_DO_TIPO[pagamento.tipo] ?? "skubo";
}
