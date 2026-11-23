export type OrigemAliquotaInformada = "CONTADOR" | "CALCULADA";
export type OrigemAliquotaUsada = OrigemAliquotaInformada | "MES_ANTERIOR" | "CONFIGURACAO";

export interface AliquotaInformada {
  aliquota: number;
  origem: OrigemAliquotaInformada;
}

export interface TabelaAliquotas {
  porCompetencia: Record<string, AliquotaInformada>;
  padrao: number;
}

export interface AliquotaResolvida {
  aliquota: number;
  origem: OrigemAliquotaUsada;
  competencia: string;
  competenciaFonte: string | null;
  estimada: boolean;
}

const COMPETENCIA_SP = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" });

export function competenciaDe(data: Date): string {
  return COMPETENCIA_SP.format(data).slice(0, 7);
}

export function competenciaAnterior(competencia: string, meses = 1): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const total = ano * 12 + (mes - 1) - meses;
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, "0")}`;
}

export function resolverAliquota(competencia: string, tabela: TabelaAliquotas): AliquotaResolvida {
  const doMes = tabela.porCompetencia[competencia];
  if (doMes) {
    return { aliquota: doMes.aliquota, origem: doMes.origem, competencia, competenciaFonte: competencia, estimada: false };
  }
  const anteriores = Object.keys(tabela.porCompetencia)
    .filter((c) => c < competencia)
    .sort();
  const ultima = anteriores[anteriores.length - 1];
  if (ultima) {
    return {
      aliquota: tabela.porCompetencia[ultima].aliquota,
      origem: "MES_ANTERIOR",
      competencia,
      competenciaFonte: ultima,
      estimada: true,
    };
  }
  return { aliquota: tabela.padrao, origem: "CONFIGURACAO", competencia, competenciaFonte: null, estimada: true };
}

export function baseDoImposto(faturamento: number, freteComprador: number, notaIncluiFrete: boolean): number {
  return faturamento + (notaIncluiFrete ? freteComprador : 0);
}

export interface MemoriaImposto {
  base: number;
  aliquota: AliquotaResolvida;
  valor: number;
}

export function calcularImposto(
  faturamento: number,
  freteComprador: number,
  notaIncluiFrete: boolean,
  aliquota: AliquotaResolvida
): MemoriaImposto {
  const base = baseDoImposto(faturamento, freteComprador, notaIncluiFrete);
  return { base, aliquota, valor: Math.round(base * aliquota.aliquota) };
}

export const TRIBUTOS = ["pis", "cofins", "icms", "irpj", "csll"] as const;
export type Tributo = (typeof TRIBUTOS)[number];
export type AliquotasPorTributo = Partial<Record<Tributo, number>>;

export function lerAliquotasPorTributo(valor: unknown): AliquotasPorTributo {
  if (!valor || typeof valor !== "object") return {};
  const resultado: AliquotasPorTributo = {};
  for (const tributo of TRIBUTOS) {
    const v = (valor as Record<string, unknown>)[tributo];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0 && v < 1) resultado[tributo] = v;
  }
  return resultado;
}

export function somarTributos(aliquotas: AliquotasPorTributo): number {
  const soma = TRIBUTOS.reduce((s, t) => s + (aliquotas[t] ?? 0), 0);
  return Math.round(soma * 1_000_000) / 1_000_000;
}

export function chaveTabelaAliquotas(tabela: TabelaAliquotas, notaIncluiFrete: boolean): string {
  const meses = Object.entries(tabela.porCompetencia)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([c, a]) => `${c}=${a.aliquota}`)
    .join(",");
  return `${tabela.padrao}|${notaIncluiFrete ? 1 : 0}|${meses}`;
}
