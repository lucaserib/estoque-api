import type { DadosDaReuniao } from "./reuniao";

export interface TextoDoCartao {
  titulo: string;
  periodo: string;
  linhas: string[];
  destaque: string | null;
  rodape: string;
}

function tempo(minutos: number): string {
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return minutos % 60 ? `${horas} h ${minutos % 60} min` : `${horas} h`;
}

function data(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

export function textoDoCartao(reuniao: DadosDaReuniao, loja: string | null, linkIndicacao: string | null): TextoDoCartao {
  const poupado = reuniao.feito.reduce((total, f) => total + f.minutosPoupados, 0);
  return {
    titulo: `A semana da ${loja?.trim() || "loja"}`,
    periodo: `De ${data(reuniao.semana)} a ${data(reuniao.ate)}`,
    linhas: reuniao.feito.filter((f) => f.feitos > 0).slice(0, 7).map((f) => `${f.nome}: ${f.feitos} ${f.feitos === 1 ? "trabalho" : "trabalhos"}`),
    destaque: poupado > 0 ? `${tempo(poupado)} de trabalho poupado` : null,
    rodape: linkIndicacao ? `Equipe IA do Skubo. Conheça: ${linkIndicacao.replace(/^https?:\/\//, "")}` : "Equipe IA do Skubo",
  };
}
