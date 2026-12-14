import type { IdAgente } from "./agentes";

const POR_AREA: Record<string, IdAgente | null> = {
  estoque: "beto",
  anuncios: "lia",
  financeiro: "duda",
  cadastro: "kubo",
  integracoes: null,
};

export function agenteResponsavel(item: { area: string }): IdAgente | null {
  return POR_AREA[item.area] ?? null;
}
