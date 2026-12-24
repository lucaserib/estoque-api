export type Dia = string;

const DIA_MS = 86_400_000;
const FORMATO_DIA = /^(\d{4})-(\d{2})-(\d{2})$/;
const SEMANA_CURTA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const SEMANA_LONGA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const formatadorSp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

function instante(dia: Dia): number {
  const partes = FORMATO_DIA.exec(dia);
  if (!partes) throw new Error(`Dia inválido: ${dia}`);
  return Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
}

export function ehDia(valor: unknown): valor is Dia {
  if (typeof valor !== "string" || !FORMATO_DIA.test(valor)) return false;
  return new Date(instante(valor)).toISOString().slice(0, 10) === valor;
}

export function diaDe(agora: Date): Dia {
  return formatadorSp.format(agora);
}

export function somarDias(dia: Dia, quantidade: number): Dia {
  return new Date(instante(dia) + Math.round(quantidade) * DIA_MS).toISOString().slice(0, 10);
}

export function diasEntre(de: Dia, ate: Dia): number {
  return Math.round((instante(ate) - instante(de)) / DIA_MS);
}

export function diaDaSemana(dia: Dia): number {
  return new Date(instante(dia)).getUTCDay();
}

export function menorDia(a: Dia, b: Dia): Dia {
  return a <= b ? a : b;
}

export function maiorDia(a: Dia, b: Dia): Dia {
  return a >= b ? a : b;
}

function temDespacho(diasDeDespacho: number[]): boolean {
  return diasDeDespacho.some((d) => d >= 0 && d <= 6);
}

export function recuarParaDespacho(dia: Dia, diasDeDespacho: number[]): Dia {
  if (!temDespacho(diasDeDespacho)) return dia;
  let atual = dia;
  while (!diasDeDespacho.includes(diaDaSemana(atual))) atual = somarDias(atual, -1);
  return atual;
}

export function avancarParaDespacho(dia: Dia, diasDeDespacho: number[]): Dia {
  if (!temDespacho(diasDeDespacho)) return dia;
  let atual = dia;
  while (!diasDeDespacho.includes(diaDaSemana(atual))) atual = somarDias(atual, 1);
  return atual;
}

export function diaCurto(dia: Dia): string {
  return `${dia.slice(8, 10)}/${dia.slice(5, 7)}`;
}

export function diaComSemana(dia: Dia, forma: "curta" | "longa" = "curta"): string {
  const nome = (forma === "curta" ? SEMANA_CURTA : SEMANA_LONGA)[diaDaSemana(dia)];
  return `${nome}, ${diaCurto(dia)}`;
}

export function inicioDoDiaSp(dia: Dia): Date {
  return new Date(`${dia}T00:00:00-03:00`);
}

export function fimDoDiaSp(dia: Dia): Date {
  return new Date(`${dia}T23:59:59.999-03:00`);
}
