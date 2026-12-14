export interface PerguntaParaVolume {
  criadaEm: string;
  respondidaEm: string | null;
}

export interface VolumePerguntas {
  total: number;
  porDia: number;
  porHora: number[];
  semResposta: number;
  medianaMinutosAteResposta: number | null;
  p90MinutosAteResposta: number | null;
  foraDoHorarioComercial: number;
}

const FUSO = "America/Sao_Paulo";
const horaSp = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, hour: "numeric", hourCycle: "h23" });
const diaDaSemanaSp = new Intl.DateTimeFormat("en-US", { timeZone: FUSO, weekday: "short" });

export function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 1 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

function percentil(valores: number[], fracao: number): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  return ordenados[Math.min(ordenados.length - 1, Math.ceil(fracao * ordenados.length) - 1)];
}

export function horaEmSaoPaulo(data: Date): number {
  return Number(horaSp.format(data)) % 24;
}

export function emHorarioComercial(data: Date): boolean {
  const dia = diaDaSemanaSp.format(data);
  if (dia === "Sat" || dia === "Sun") return false;
  const hora = horaEmSaoPaulo(data);
  return hora >= 8 && hora < 18;
}

export function resumirVolumePerguntas(perguntas: PerguntaParaVolume[], dias: number): VolumePerguntas {
  const porHora = new Array<number>(24).fill(0);
  const minutos: number[] = [];
  let semResposta = 0;
  let foraDoHorarioComercial = 0;
  for (const pergunta of perguntas) {
    const criada = new Date(pergunta.criadaEm);
    porHora[horaEmSaoPaulo(criada)] += 1;
    if (!emHorarioComercial(criada)) foraDoHorarioComercial += 1;
    if (!pergunta.respondidaEm) {
      semResposta += 1;
      continue;
    }
    minutos.push(Math.max(0, (new Date(pergunta.respondidaEm).getTime() - criada.getTime()) / 60_000));
  }
  return {
    total: perguntas.length,
    porDia: Math.round((perguntas.length / Math.max(1, dias)) * 100) / 100,
    porHora,
    semResposta,
    medianaMinutosAteResposta: mediana(minutos),
    p90MinutosAteResposta: percentil(minutos, 0.9),
    foraDoHorarioComercial,
  };
}

export interface VolumeDaLoja {
  perguntasPorDia: number;
  mensagensPorDia: number;
  reclamacoesPorMes: number;
  ordensPorDia: number;
}

export interface GastoPorTrabalho {
  resposta: number;
  ordem: number;
  dossie: number;
}

export function creditosPrevistosNoMes(volume: VolumeDaLoja, gasto: GastoPorTrabalho): number {
  return Math.round(
    (volume.perguntasPorDia + volume.mensagensPorDia) * 30 * gasto.resposta +
      volume.reclamacoesPorMes * gasto.dossie +
      volume.ordensPorDia * 30 * gasto.ordem
  );
}
