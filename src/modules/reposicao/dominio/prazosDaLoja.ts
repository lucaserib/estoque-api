import { PRAZOS_PADRAO, type ModoEnvio, type PrazosDaLoja } from "./dataLimite";

export const ENVIOS_PARA_APRENDER = 3;
export const AMOSTRAS_DO_APRENDIZADO = 5;
export const PASSO_MAXIMO_DO_APRENDIZADO = 2;

export const LIMITES_DOS_PRAZOS = {
  diasAgenda: { minimo: 0, maximo: 30 },
  diasTransporte: { minimo: 0, maximo: 30 },
  diasRecebimento: { minimo: 0, maximo: 30 },
  diasFolga: { minimo: 0, maximo: 30 },
  coberturaFullDias: { minimo: 7, maximo: 120 },
} as const;

export interface ColunasDosPrazos {
  reposicaoDiasAgenda: number;
  reposicaoDiasTransporte: number;
  reposicaoDiasRecebimento: number;
  reposicaoDiasFolga: number;
  reposicaoCoberturaFullDias: number;
  reposicaoDiasDespacho: number[];
  reposicaoModoEnvio: ModoEnvio;
  reposicaoTransitoAprendido: number | null;
  reposicaoAgendaAprendida: number | null;
  reposicaoEnviosAprendidos: number;
  reposicaoPrazosTravados: boolean;
}

export interface Aprendizado {
  transito: number | null;
  agenda: number | null;
  envios: number;
  travado: boolean;
  emUso: boolean;
}

export function prazosDigitados(colunas: Partial<ColunasDosPrazos> | null | undefined): PrazosDaLoja {
  if (!colunas) return PRAZOS_PADRAO;
  const dias = (colunas.reposicaoDiasDespacho ?? PRAZOS_PADRAO.diasDeDespacho).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6);
  return {
    diasAgenda: colunas.reposicaoDiasAgenda ?? PRAZOS_PADRAO.diasAgenda,
    diasTransporte: colunas.reposicaoDiasTransporte ?? PRAZOS_PADRAO.diasTransporte,
    diasRecebimento: colunas.reposicaoDiasRecebimento ?? PRAZOS_PADRAO.diasRecebimento,
    diasFolga: colunas.reposicaoDiasFolga ?? PRAZOS_PADRAO.diasFolga,
    coberturaFullDias: colunas.reposicaoCoberturaFullDias ?? PRAZOS_PADRAO.coberturaFullDias,
    diasDeDespacho: dias.length > 0 ? [...new Set(dias)].sort((a, b) => a - b) : PRAZOS_PADRAO.diasDeDespacho,
    modoEnvio: colunas.reposicaoModoEnvio ?? PRAZOS_PADRAO.modoEnvio,
  };
}

export function aprendizadoDe(colunas: Partial<ColunasDosPrazos> | null | undefined): Aprendizado {
  const envios = colunas?.reposicaoEnviosAprendidos ?? 0;
  const travado = colunas?.reposicaoPrazosTravados ?? false;
  return {
    transito: colunas?.reposicaoTransitoAprendido ?? null,
    agenda: colunas?.reposicaoAgendaAprendida ?? null,
    envios,
    travado,
    emUso: !travado && envios >= ENVIOS_PARA_APRENDER,
  };
}

export function prazosEfetivos(colunas: Partial<ColunasDosPrazos> | null | undefined): PrazosDaLoja {
  const digitados = prazosDigitados(colunas);
  const aprendizado = aprendizadoDe(colunas);
  if (!aprendizado.emUso) return digitados;
  const transito = aprendizado.transito;
  const transporte = transito === null ? digitados.diasTransporte : Math.min(digitados.diasTransporte, transito);
  return {
    ...digitados,
    diasAgenda: aprendizado.agenda ?? digitados.diasAgenda,
    diasTransporte: transporte,
    diasRecebimento: transito === null ? digitados.diasRecebimento : Math.max(0, transito - transporte),
  };
}

export function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

export function aprenderPrazo(atual: number, amostrasMaisRecentesPrimeiro: number[]): number | null {
  const amostras = amostrasMaisRecentesPrimeiro.filter((v) => Number.isFinite(v) && v >= 0).slice(0, AMOSTRAS_DO_APRENDIZADO);
  if (amostras.length < ENVIOS_PARA_APRENDER) return null;
  const alvo = Math.round(mediana(amostras) as number);
  const limitado = Math.min(atual + PASSO_MAXIMO_DO_APRENDIZADO, Math.max(atual - PASSO_MAXIMO_DO_APRENDIZADO, alvo));
  return Math.max(1, limitado);
}

export function mesmosPrazos(a: PrazosDaLoja, b: PrazosDaLoja): boolean {
  return (
    a.diasAgenda === b.diasAgenda &&
    a.diasTransporte === b.diasTransporte &&
    a.diasRecebimento === b.diasRecebimento &&
    a.diasFolga === b.diasFolga &&
    a.coberturaFullDias === b.coberturaFullDias &&
    a.modoEnvio === b.modoEnvio &&
    [...(a.diasDeDespacho ?? [])].sort().join(",") === [...(b.diasDeDespacho ?? [])].sort().join(",")
  );
}
