import type { CampanhaAdsNormalizada, GastoAdsNormalizado } from "../tipos";

export interface MetricasAdsBrutas {
  clicks?: number;
  prints?: number;
  cost?: number;
  direct_amount?: number;
  indirect_amount?: number;
  total_amount?: number;
  direct_items_quantity?: number;
  indirect_items_quantity?: number;
  direct_units_quantity?: number;
  indirect_units_quantity?: number;
  organic_units_quantity?: number;
  advertising_items_quantity?: number;
}

export interface GastoAdsBruto {
  id?: string | number;
  campaign_id?: string | number;
  item_id?: string;
  metrics?: MetricasAdsBrutas;
}

export interface CampanhaAdsBruta {
  id?: string | number;
  name?: string;
  status?: string;
  strategy?: string;
  roas_target?: number;
  acos_target?: number;
  budget?: number | { amount?: number };
  automatic_budget?: boolean;
  budget_type?: string;
}

function numero(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function centavos(valor: unknown): number | null {
  const n = numero(valor);
  return n == null ? null : Math.round(n * 100);
}

export function mapearGastoAds(bruto: GastoAdsBruto): GastoAdsNormalizado {
  const m = bruto.metrics ?? {};
  const anuncioExternoId = bruto.item_id ?? (bruto.id != null ? String(bruto.id) : null);
  const vendasDiretas = numero(m.direct_units_quantity) ?? numero(m.direct_items_quantity);
  const valorDireto = centavos(m.direct_amount);
  return {
    campanhaExternaId: bruto.campaign_id != null ? String(bruto.campaign_id) : null,
    anuncioExternoId,
    custo: centavos(m.cost) ?? 0,
    cliques: numero(m.clicks),
    impressoes: numero(m.prints),
    vendasAtribuidas: vendasDiretas,
    receitaAtribuida: valorDireto,
    vendasDiretas,
    vendasIndiretas: numero(m.indirect_units_quantity) ?? numero(m.indirect_items_quantity),
    valorDireto,
    valorIndireto: centavos(m.indirect_amount),
    unidadesOrganicas: numero(m.organic_units_quantity),
  };
}

export function mapearCampanhaAds(bruta: CampanhaAdsBruta): CampanhaAdsNormalizada | null {
  if (bruta.id == null) return null;
  const orcamento = typeof bruta.budget === "number" ? bruta.budget : numero(bruta.budget?.amount);
  const acos = numero(bruta.acos_target);
  const roas = numero(bruta.roas_target) ?? (acos && acos > 0 ? Math.round((100 / acos) * 100) / 100 : null);
  return {
    idExterno: String(bruta.id),
    nome: bruta.name ?? `Campanha ${bruta.id}`,
    status: bruta.status ?? "desconhecido",
    strategy: bruta.strategy ?? null,
    roasAlvo: roas,
    acosAlvo: acos,
    orcamento: orcamento == null ? null : Math.round(orcamento * 100),
    orcamentoAutomatico: bruta.automatic_budget === true || bruta.budget_type === "AUTOMATIC",
  };
}

export function listaDeResultados(corpo: unknown): unknown[] | null {
  if (!corpo || typeof corpo !== "object") return null;
  const o = corpo as Record<string, unknown>;
  for (const chave of ["results", "ads", "campaigns", "items"]) {
    if (Array.isArray(o[chave])) return o[chave] as unknown[];
  }
  return null;
}
