import type { QuandoRotina } from "../agentes/contrato";

const FUSO = "America/Sao_Paulo";
const MINUTO_MS = 60_000;
const DIAS_DA_SEMANA: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

export const TODO_DIA = [0, 1, 2, 3, 4, 5, 6];

interface PartesSp {
  ano: number;
  mes: number;
  dia: number;
  minutos: number;
  diaSemana: number;
}

const formatador = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  weekday: "short",
});

function partesSp(data: Date): PartesSp {
  const partes = Object.fromEntries(formatador.formatToParts(data).map((p) => [p.type, p.value]));
  return {
    ano: Number(partes.year),
    mes: Number(partes.month),
    dia: Number(partes.day),
    minutos: (Number(partes.hour) % 24) * 60 + Number(partes.minute),
    diaSemana: DIAS_DA_SEMANA[partes.weekday] ?? 0,
  };
}

function dataSp(ano: number, mes: number, dia: number, minutos: number): Date {
  const palpite = Date.UTC(ano, mes - 1, dia, 0, minutos);
  const local = partesSp(new Date(palpite));
  const deslocamento = Date.UTC(local.ano, local.mes - 1, local.dia, 0, local.minutos) - palpite;
  return new Date(palpite - deslocamento);
}

export function diaEmSaoPaulo(data: Date): string {
  const { ano, mes, dia } = partesSp(data);
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

export function proximoSlot(quando: QuandoRotina, depoisDe: Date): Date {
  if ("aCadaMin" in quando) {
    const passo = quando.aCadaMin * MINUTO_MS;
    return new Date((Math.floor(depoisDe.getTime() / passo) + 1) * passo);
  }
  const hoje = partesSp(depoisDe);
  for (let k = 0; k <= 7; k++) {
    const candidato = dataSp(hoje.ano, hoje.mes, hoje.dia + k, quando.horaMin);
    if (candidato.getTime() > depoisDe.getTime() && quando.dias.includes(partesSp(candidato).diaSemana)) return candidato;
  }
  return dataSp(hoje.ano, hoje.mes, hoje.dia + 8, quando.horaMin);
}

export interface Silencio {
  silencioInicioMin: number | null;
  silencioFimMin: number | null;
}

export function emSilencio(config: Silencio, agora: Date): boolean {
  if (config.silencioInicioMin === null || config.silencioFimMin === null) return false;
  const atual = partesSp(agora).minutos;
  const { silencioInicioMin: inicio, silencioFimMin: fim } = config;
  return inicio <= fim ? atual >= inicio && atual < fim : atual >= inicio || atual < fim;
}

export function fimDoSilencio(config: Silencio, agora: Date): Date | null {
  if (!emSilencio(config, agora) || config.silencioFimMin === null) return null;
  const hoje = partesSp(agora);
  const diaDoFim = hoje.minutos < config.silencioFimMin ? hoje.dia : hoje.dia + 1;
  return dataSp(hoje.ano, hoje.mes, diaDoFim, config.silencioFimMin);
}

export type DecisaoDaRotina = { acao: "ENFILEIRAR" } | { acao: "ADIAR"; ate: Date };

export function decidirRotina(rotina: { urgente: boolean }, agora: Date, silencio: Silencio): DecisaoDaRotina {
  if (rotina.urgente) return { acao: "ENFILEIRAR" };
  const ate = fimDoSilencio(silencio, agora);
  return ate ? { acao: "ADIAR", ate } : { acao: "ENFILEIRAR" };
}

export function segundaDaSemana(agora: Date): string {
  const hoje = diaEmSaoPaulo(agora);
  const meioDia = new Date(`${hoje}T15:00:00Z`);
  const deslocamento = (meioDia.getUTCDay() + 6) % 7;
  return diaEmSaoPaulo(new Date(meioDia.getTime() - deslocamento * 86_400_000));
}
