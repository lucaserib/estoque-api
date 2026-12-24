import type { OpcaoDeSegmento } from "@/components/ui/segmentos";
import type { ItemDaReposicao, SituacaoDoPrazo } from "./tipos";

export type FiltroDeSituacao = "PRECISA_AGIR" | SituacaoDoPrazo | "TODOS";

export const FILTRO_INICIAL: FiltroDeSituacao = "PRECISA_AGIR";

export const TOM_DA_SITUACAO: Record<SituacaoDoPrazo, "critical" | "warning" | "info" | "neutral"> = {
  ATRASADO: "critical",
  AGIR_HOJE: "warning",
  ESTA_SEMANA: "info",
  EM_DIA: "neutral",
};

const FILTROS: ReadonlyArray<{ valor: FiltroDeSituacao; rotulo: string }> = [
  { valor: "PRECISA_AGIR", rotulo: "Precisa agir" },
  { valor: "ATRASADO", rotulo: "Atrasado" },
  { valor: "AGIR_HOJE", rotulo: "Agir hoje" },
  { valor: "ESTA_SEMANA", rotulo: "Esta semana" },
  { valor: "EM_DIA", rotulo: "Em dia" },
  { valor: "TODOS", rotulo: "Todos" },
];

export function passaNoFiltro(item: ItemDaReposicao, filtro: FiltroDeSituacao): boolean {
  if (filtro === "TODOS") return true;
  const situacao = item.prazo?.situacao ?? null;
  if (filtro === "PRECISA_AGIR") {
    return situacao === "ATRASADO" || situacao === "AGIR_HOJE" || situacao === "ESTA_SEMANA" || item.statusGeral !== "ok";
  }
  return situacao === filtro;
}

export function contarPorFiltro(itens: ItemDaReposicao[]): Record<FiltroDeSituacao, number> {
  const contagens: Record<FiltroDeSituacao, number> = { PRECISA_AGIR: 0, ATRASADO: 0, AGIR_HOJE: 0, ESTA_SEMANA: 0, EM_DIA: 0, TODOS: 0 };
  for (const item of itens) {
    for (const { valor } of FILTROS) if (passaNoFiltro(item, valor)) contagens[valor]++;
  }
  return contagens;
}

export function opcoesDoFiltro(contagens: Record<FiltroDeSituacao, number>): Array<OpcaoDeSegmento<FiltroDeSituacao>> {
  return FILTROS.map(({ valor, rotulo }) => ({ valor, rotulo: `${rotulo} (${contagens[valor]})` }));
}
