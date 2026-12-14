import type { IdAgente } from "../agentes";

export const ITENS_DA_ROTINA = ["parados", "acabando", "margem_negativa", "sem_resposta", "reclamacoes", "ads_sem_lucro"] as const;
export type ItemDaRotina = (typeof ITENS_DA_ROTINA)[number];

export const MAX_ROTINAS_DA_LOJA = 10;

export interface DefinicaoDoItem {
  agente: IdAgente;
  titulo: (parametro: number | null) => string;
  parametroPadrao: number | null;
}

export const ITENS: Record<ItemDaRotina, DefinicaoDoItem> = {
  parados: { agente: "beto", parametroPadrao: 60, titulo: (p) => `Produtos parados há ${p ?? 60} dias ou mais` },
  acabando: { agente: "beto", parametroPadrao: 7, titulo: (p) => `Produtos que acabam em até ${p ?? 7} dias` },
  margem_negativa: { agente: "duda", parametroPadrao: null, titulo: () => "Anúncios com margem negativa" },
  sem_resposta: { agente: "nina", parametroPadrao: null, titulo: () => "Perguntas sem resposta" },
  reclamacoes: { agente: "caio", parametroPadrao: null, titulo: () => "Reclamações abertas e o prazo mais curto" },
  ads_sem_lucro: { agente: "teo", parametroPadrao: null, titulo: () => "Anúncios com Ads sem lucro" },
};

export interface RotinaEntendida {
  item: ItemDaRotina;
  parametro: number | null;
  dias: number[];
  horaMin: number;
  agente: IdAgente;
  titulo: string;
}

const NOMES_DOS_DIAS: Array<[RegExp, number]> = [
  [/\bdomingos?\b/, 0],
  [/\bsegundas?\b/, 1],
  [/\bter[cç]as?\b/, 2],
  [/\bquartas?\b/, 3],
  [/\bquintas?\b/, 4],
  [/\bsextas?\b/, 5],
  [/\bs[aá]bados?\b/, 6],
];

const TODO_DIA = [0, 1, 2, 3, 4, 5, 6];

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

function diasDoTexto(texto: string): number[] {
  if (/todo dia|todos os dias|diariamente|cada dia/.test(texto)) return TODO_DIA;
  if (/dias uteis|segunda a sexta|de seg a sex/.test(texto)) return [1, 2, 3, 4, 5];
  const dias = NOMES_DOS_DIAS.filter(([padrao]) => padrao.test(texto)).map(([, dia]) => dia);
  return dias.length > 0 ? dias : [1];
}

function horaDoTexto(texto: string): number {
  const exata = texto.match(/\b(\d{1,2})(?::(\d{2})|h(\d{2})?)\b/);
  if (exata) {
    const hora = Number(exata[1]);
    const minuto = Number(exata[2] ?? exata[3] ?? 0);
    if (hora <= 23 && minuto <= 59) return hora * 60 + minuto;
  }
  if (/de tarde|a tarde|pela tarde/.test(texto)) return 14 * 60;
  if (/de noite|a noite|pela noite/.test(texto)) return 19 * 60;
  return 8 * 60;
}

function itemDoTexto(texto: string): ItemDaRotina | null {
  if (/parad|sem venda|nao vende/.test(texto)) return "parados";
  if (/acab|ruptura|sem estoque|vai faltar|falta de estoque/.test(texto)) return "acabando";
  if (/\bads\b|patrocin|campanha/.test(texto)) return "ads_sem_lucro";
  if (/margem|prejuizo|abaixo do custo/.test(texto)) return "margem_negativa";
  if (/pergunta/.test(texto)) return "sem_resposta";
  if (/reclama/.test(texto)) return "reclamacoes";
  return null;
}

function parametroDoTexto(texto: string, item: ItemDaRotina): number | null {
  const padrao = ITENS[item].parametroPadrao;
  if (padrao === null) return null;
  const numero = texto.match(/(\d{1,3})\s*dias?/);
  const valor = numero ? Number(numero[1]) : padrao;
  return Math.min(365, Math.max(1, valor));
}

export function interpretarRotina(texto: string): RotinaEntendida | null {
  const normal = semAcento(texto ?? "").trim();
  if (!normal) return null;
  const item = itemDoTexto(normal);
  if (!item) return null;
  const parametro = parametroDoTexto(normal, item);
  return { item, parametro, dias: diasDoTexto(normal), horaMin: horaDoTexto(normal), agente: ITENS[item].agente, titulo: ITENS[item].titulo(parametro) };
}

export function execucoesNoMes(dias: number[]): number {
  return Math.min(31, Math.ceil((new Set(dias).size * 31) / 7));
}
