import { fetchMlWithBackoff } from "@/lib/mlFetch";
import type { CampanhaAdsNormalizada, GastoAdsNormalizado } from "../tipos";
import {
  listaDeResultados,
  mapearCampanhaAds,
  mapearGastoAds,
  type CampanhaAdsBruta,
  type GastoAdsBruto,
} from "./mapeadorAds";

const BASE_URL = "https://api.mercadolibre.com";
const LIMITE = 100;
const MAXIMO_PAGINAS = 20;

export const METRICAS_ADS = [
  "clicks",
  "prints",
  "cost",
  "acos",
  "roas",
  "direct_amount",
  "indirect_amount",
  "total_amount",
  "direct_items_quantity",
  "indirect_items_quantity",
  "direct_units_quantity",
  "indirect_units_quantity",
  "organic_units_quantity",
  "advertising_items_quantity",
].join(",");

export class ErroLeituraAds extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroLeituraAds";
  }
}

export interface Anunciante {
  advertiserId: string;
  siteId: string;
}

interface Resposta {
  status: number;
  corpo: unknown;
}

async function obter(url: string, token: string, apiVersion: string): Promise<Resposta> {
  const resposta = await fetchMlWithBackoff(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", "Api-Version": apiVersion },
  });
  const texto = await resposta.text();
  try {
    return { status: resposta.status, corpo: JSON.parse(texto) };
  } catch {
    return { status: resposta.status, corpo: null };
  }
}

export async function obterAnunciante(token: string, siteIdPadrao: string): Promise<Anunciante | null> {
  const r = await obter(`${BASE_URL}/advertising/advertisers?product_id=PADS`, token, "1");
  if (r.status === 404) return null;
  if (r.status !== 200) throw new ErroLeituraAds(`O Mercado Livre recusou a leitura do anunciante (HTTP ${r.status}).`);
  const anunciantes = (r.corpo as { advertisers?: Array<{ advertiser_id?: unknown; site_id?: unknown }> } | null)?.advertisers ?? [];
  const primeiro = anunciantes[0];
  if (!primeiro || primeiro.advertiser_id == null) return null;
  return {
    advertiserId: String(primeiro.advertiser_id),
    siteId: typeof primeiro.site_id === "string" ? primeiro.site_id : siteIdPadrao,
  };
}

export function caminhosDeAnuncios(anunciante: Anunciante): string[] {
  const { advertiserId, siteId } = anunciante;
  return [
    `/advertising/${siteId}/advertisers/${advertiserId}/product_ads/ads/search`,
    `/marketplace/advertising/${siteId}/advertisers/${advertiserId}/product_ads/ads/search`,
    `/advertising/advertisers/${advertiserId}/product_ads/ads/search`,
  ];
}

export function caminhosDeCampanhas(anunciante: Anunciante): string[] {
  const { advertiserId, siteId } = anunciante;
  return [
    `/advertising/${siteId}/advertisers/${advertiserId}/product_ads/campaigns/search`,
    `/marketplace/advertising/${siteId}/advertisers/${advertiserId}/product_ads/campaigns/search`,
    `/advertising/advertisers/${advertiserId}/product_ads/campaigns/search`,
  ];
}

const caminhoQueFuncionou = new Map<string, string>();

async function paginar(
  caminho: string,
  parametros: URLSearchParams,
  token: string
): Promise<{ status: number; itens: unknown[] | null }> {
  const itens: unknown[] = [];
  for (let pagina = 0; pagina < MAXIMO_PAGINAS; pagina++) {
    const p = new URLSearchParams(parametros);
    p.set("limit", String(LIMITE));
    p.set("offset", String(pagina * LIMITE));
    const r = await obter(`${BASE_URL}${caminho}?${p.toString()}`, token, "2");
    if (r.status !== 200) return { status: r.status, itens: pagina === 0 ? null : itens };
    const lista = listaDeResultados(r.corpo);
    if (!lista) return { status: r.status, itens: pagina === 0 ? null : itens };
    itens.push(...lista);
    const total = (r.corpo as { paging?: { total?: number } } | null)?.paging?.total;
    if (lista.length < LIMITE || (typeof total === "number" && itens.length >= total)) break;
  }
  return { status: 200, itens };
}

async function lerComCandidatos(
  chave: string,
  candidatos: string[],
  parametros: URLSearchParams,
  token: string
): Promise<unknown[]> {
  const preferido = caminhoQueFuncionou.get(chave);
  const ordem = preferido ? [preferido, ...candidatos.filter((c) => c !== preferido)] : candidatos;
  const falhas: string[] = [];
  for (const caminho of ordem) {
    const r = await paginar(caminho, parametros, token);
    if (r.itens) {
      caminhoQueFuncionou.set(chave, caminho);
      return r.itens;
    }
    falhas.push(`${caminho.split("/product_ads/")[1] ?? caminho}: HTTP ${r.status}`);
  }
  throw new ErroLeituraAds(`Nenhum endereço de Mercado Ads respondeu (${falhas.join("; ")}).`);
}

function dia(data: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(data);
}

export async function lerGastosDoDia(token: string, anunciante: Anunciante, data: Date): Promise<GastoAdsNormalizado[]> {
  const parametros = new URLSearchParams({ date_from: dia(data), date_to: dia(data), metrics: METRICAS_ADS });
  try {
    const itens = await lerComCandidatos(`ads:${anunciante.advertiserId}`, caminhosDeAnuncios(anunciante), parametros, token);
    return (itens as GastoAdsBruto[]).map(mapearGastoAds).filter((g) => g.anuncioExternoId);
  } catch (erro) {
    const legado = await obter(
      `${BASE_URL}/advertising/product_ads/ads?advertiser_id=${anunciante.advertiserId}&date_from=${dia(data)}&date_to=${dia(data)}`,
      token,
      "2"
    );
    const lista = legado.status === 200 ? listaDeResultados(legado.corpo) : null;
    if (lista) return (lista as GastoAdsBruto[]).map(mapearGastoAds);
    throw erro;
  }
}

export async function lerCampanhas(token: string, anunciante: Anunciante, agora: Date): Promise<CampanhaAdsNormalizada[]> {
  const inicio = new Date(agora.getTime() - 30 * 24 * 60 * 60 * 1000);
  const parametros = new URLSearchParams({ date_from: dia(inicio), date_to: dia(agora), metrics: METRICAS_ADS });
  const itens = await lerComCandidatos(`campanhas:${anunciante.advertiserId}`, caminhosDeCampanhas(anunciante), parametros, token);
  return (itens as CampanhaAdsBruta[]).map(mapearCampanhaAds).filter((c): c is CampanhaAdsNormalizada => c !== null);
}

export function esquecerCaminhosDeAds(): void {
  caminhoQueFuncionou.clear();
}
