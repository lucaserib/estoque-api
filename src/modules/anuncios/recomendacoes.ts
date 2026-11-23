export interface RegrasAnuncios {
  lucroMinimoPercentual: number;
  diasAvaliacao: number;
  coberturaMinimaDias: number;
  coberturaCandidatoDias: number;
  margemBoaPercentual: number;
}

export const REGRAS_PADRAO: RegrasAnuncios = {
  lucroMinimoPercentual: 0.05,
  diasAvaliacao: 14,
  coberturaMinimaDias: 10,
  coberturaCandidatoDias: 30,
  margemBoaPercentual: 0.15,
};

export function lerRegrasAnuncios(valor: unknown): RegrasAnuncios {
  const regras = { ...REGRAS_PADRAO };
  if (!valor || typeof valor !== "object") return regras;
  for (const chave of Object.keys(REGRAS_PADRAO) as Array<keyof RegrasAnuncios>) {
    const v = (valor as Record<string, unknown>)[chave];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) regras[chave] = v;
  }
  return regras;
}

export type TipoRecomendacao =
  | "PAUSAR_ATE_REPOR"
  | "PREJUIZO"
  | "ALVO_ACEITA_PREJUIZO"
  | "SEM_MARGEM"
  | "BOM_CANDIDATO"
  | "OK"
  | "SEM_DADOS";

export interface EntradaRecomendacao {
  margemAntesAdsPercentual: number | null;
  temAds: boolean;
  gastoNaJanela: number;
  vendasAdsNaJanela: number;
  roasAlvo: number | null;
  coberturaDias: number | null;
}

export interface Recomendacao {
  tipo: TipoRecomendacao;
  mensagem: string;
  roasEquilibrio: number | null;
  roasAlvoSugerido: number | null;
  roasReal: number | null;
}

function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

function formatarRoas(valor: number): string {
  return valor.toFixed(2).replace(".", ",");
}

export function roasDeEquilibrio(margemAntesAdsPercentual: number | null): number | null {
  if (margemAntesAdsPercentual == null || margemAntesAdsPercentual <= 0) return null;
  return arredondar(1 / margemAntesAdsPercentual);
}

export function roasAlvoParaLucro(margemAntesAdsPercentual: number | null, lucroMinimo: number): number | null {
  if (margemAntesAdsPercentual == null || margemAntesAdsPercentual <= lucroMinimo) return null;
  return arredondar(1 / (margemAntesAdsPercentual - lucroMinimo));
}

export function recomendar(entrada: EntradaRecomendacao, regras: RegrasAnuncios = REGRAS_PADRAO): Recomendacao {
  const m = entrada.margemAntesAdsPercentual;
  const roasEquilibrio = roasDeEquilibrio(m);
  const roasAlvoSugerido = roasAlvoParaLucro(m, regras.lucroMinimoPercentual);
  const roasReal = entrada.gastoNaJanela > 0 ? arredondar(entrada.vendasAdsNaJanela / entrada.gastoNaJanela) : null;
  const base = { roasEquilibrio, roasAlvoSugerido, roasReal };

  if (entrada.temAds && entrada.coberturaDias != null && entrada.coberturaDias < regras.coberturaMinimaDias) {
    return {
      ...base,
      tipo: "PAUSAR_ATE_REPOR",
      mensagem: `O estoque dá para menos de ${regras.coberturaMinimaDias} dias: pause ou baixe o orçamento até repor.`,
    };
  }
  if (m == null) {
    return { ...base, tipo: "SEM_DADOS", mensagem: "Falta custo, tarifa ou frete para saber se o anúncio dá lucro." };
  }
  if (entrada.temAds && m <= 0) {
    return { ...base, tipo: "SEM_MARGEM", mensagem: "Dá prejuízo antes mesmo do anúncio: tire da campanha e revise preço ou custo." };
  }
  if (entrada.temAds && roasReal != null && roasEquilibrio != null && roasReal < roasEquilibrio) {
    return {
      ...base,
      tipo: "PREJUIZO",
      mensagem: roasAlvoSugerido
        ? `Está dando prejuízo nos últimos ${regras.diasAvaliacao} dias: suba o ROAS alvo para ${formatarRoas(roasAlvoSugerido)} ou tire da campanha.`
        : `Está dando prejuízo nos últimos ${regras.diasAvaliacao} dias: tire da campanha.`,
    };
  }
  if (entrada.temAds && entrada.roasAlvo != null && roasEquilibrio != null && entrada.roasAlvo < roasEquilibrio) {
    return {
      ...base,
      tipo: "ALVO_ACEITA_PREJUIZO",
      mensagem: `O alvo atual (${formatarRoas(entrada.roasAlvo)}) aceita prejuízo: suba para ${formatarRoas(roasAlvoSugerido ?? roasEquilibrio)}.`,
    };
  }
  if (
    !entrada.temAds &&
    m >= regras.margemBoaPercentual &&
    entrada.coberturaDias != null &&
    entrada.coberturaDias >= regras.coberturaCandidatoDias
  ) {
    return { ...base, tipo: "BOM_CANDIDATO", mensagem: "Margem boa e estoque para mais de 30 dias: bom candidato para anunciar." };
  }
  return { ...base, tipo: "OK", mensagem: entrada.temAds ? "Dentro do lucro esperado." : "Sem ação agora." };
}
