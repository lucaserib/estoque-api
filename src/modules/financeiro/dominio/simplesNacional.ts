export interface FaixaSimples {
  ordem: number;
  ate: number;
  nominal: number;
  deduzir: number;
}

export const FAIXAS_ANEXO_I: FaixaSimples[] = [
  { ordem: 1, ate: 18_000_000, nominal: 0.04, deduzir: 0 },
  { ordem: 2, ate: 36_000_000, nominal: 0.073, deduzir: 594_000 },
  { ordem: 3, ate: 72_000_000, nominal: 0.095, deduzir: 1_386_000 },
  { ordem: 4, ate: 180_000_000, nominal: 0.107, deduzir: 2_250_000 },
  { ordem: 5, ate: 360_000_000, nominal: 0.143, deduzir: 8_730_000 },
  { ordem: 6, ate: 480_000_000, nominal: 0.19, deduzir: 37_800_000 },
];

export function faixaDoRbt12(rbt12: number): FaixaSimples | null {
  if (rbt12 <= 0) return FAIXAS_ANEXO_I[0];
  return FAIXAS_ANEXO_I.find((f) => rbt12 <= f.ate) ?? null;
}

export interface AliquotaEfetiva {
  aliquota: number;
  faixa: FaixaSimples;
  rbt12: number;
}

export function aliquotaEfetivaAnexoI(rbt12: number): AliquotaEfetiva | null {
  const faixa = faixaDoRbt12(rbt12);
  if (!faixa) return null;
  if (rbt12 <= 0) return { aliquota: faixa.nominal, faixa, rbt12: 0 };
  const efetiva = (rbt12 * faixa.nominal - faixa.deduzir) / rbt12;
  return { aliquota: Math.round(efetiva * 1_000_000) / 1_000_000, faixa, rbt12 };
}
