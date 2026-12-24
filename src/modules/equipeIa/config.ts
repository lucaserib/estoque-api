function texto(nome: string): string | null {
  const valor = process.env[nome]?.trim();
  return valor ? valor : null;
}

function ligado(nome: string): boolean {
  const valor = texto(nome)?.toLowerCase();
  return valor === "1" || valor === "true" || valor === "sim";
}

function inteiro(nome: string, padrao: number): number {
  const bruto = texto(nome);
  if (bruto === null) return padrao;
  const valor = Number(bruto.replace(",", "."));
  return Number.isFinite(valor) && valor >= 0 ? Math.round(valor) : padrao;
}

export const TETO_DIARIO_PADRAO_CENTAVOS = 5_000;
export const TETO_MENSAL_PADRAO_CENTAVOS = 50_000;

export function equipeIaLigadaNoServidor(): boolean {
  return ligado("EQUIPE_IA");
}

export function degustacaoGeralLigada(): boolean {
  return ligado("EQUIPE_IA_DEGUSTACAO_GERAL");
}

export function equipeNaOfertaPublica(): boolean {
  return equipeIaLigadaNoServidor() && degustacaoGeralLigada();
}

export function escritaNoMlLigada(): boolean {
  return ligado("EQUIPE_IA_ESCRITA");
}

export function audioDaEquipeLigado(): boolean {
  return ligado("EQUIPE_IA_AUDIO");
}

export function mlProvedorFalso(): boolean {
  return ligado("ML_PROVEDOR_FALSO") && process.env.VERCEL_ENV !== "production";
}

export function tetoDiarioPlataformaCentavos(): number {
  return inteiro("EQUIPE_IA_TETO_DIARIO_CENTAVOS", TETO_DIARIO_PADRAO_CENTAVOS);
}

export function tetoMensalPlataformaCentavos(): number {
  return inteiro("EQUIPE_IA_TETO_MENSAL_CENTAVOS", TETO_MENSAL_PADRAO_CENTAVOS);
}

export function contasLiberadasDaEquipe(): Set<string> {
  return new Set(
    (process.env.EQUIPE_IA_CONTAS_LIBERADAS ?? "")
      .split(",")
      .map((v) => v.trim().toLowerCase())
      .filter(Boolean)
  );
}

export const LIMITES_DE_AUDIO_DA_EQUIPE = { duracaoMaximaSegundos: 120, tamanhoMaximoBytes: 4 * 1024 * 1024 };
