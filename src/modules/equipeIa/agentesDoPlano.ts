import { AGENTES, IDS_AGENTES, type IdAgente } from "./agentes";
import type { OfertaEquipeIa } from "./oferta";

const PADRAO_POR_PLANO: Record<string, IdAgente[]> = {
  degustacao: ["kubo", "nina"],
  essencial: ["kubo", "nina"],
  profissional: ["kubo", "nina", "caio", "beto", "lia"],
  escala: [...IDS_AGENTES],
  teste: [...IDS_AGENTES],
  "chave-propria": [...IDS_AGENTES],
};

export class PlanoNaoIncluiError extends Error {
  readonly code = "PLANO_NAO_INCLUI";

  constructor(nome: string) {
    super(`${nome} não vem no plano da loja. Veja em Planos qual plano inclui.`);
    this.name = "PlanoNaoIncluiError";
  }
}

export function agentesDoPlanoId(oferta: Pick<OfertaEquipeIa, "planos">, planoId: string): IdAgente[] {
  if (planoId === "nenhum") return [];
  const plano = oferta.planos.find((p) => p.id === planoId);
  const lista = plano?.agentes ?? PADRAO_POR_PLANO[planoId] ?? ["kubo", "nina"];
  const comKubo = new Set<IdAgente>(["kubo", ...lista]);
  return IDS_AGENTES.filter((id) => comKubo.has(id));
}

export interface MembroDoPlano {
  id: IdAgente;
  nome: string;
  papel: string;
  cor: string;
}

export function equipeDoPlano(oferta: Pick<OfertaEquipeIa, "planos">, planoId: string): MembroDoPlano[] {
  return agentesDoPlanoId(oferta, planoId).map((id) => ({ id, nome: AGENTES[id].nome, papel: AGENTES[id].papel, cor: AGENTES[id].cor }));
}

export function planoQueInclui(oferta: Pick<OfertaEquipeIa, "planos">, agente: IdAgente): string | null {
  return oferta.planos.find((p) => p.ativo && agentesDoPlanoId(oferta, p.id).includes(agente))?.nome ?? null;
}
