import { IDS_AGENTES } from "./agentes";
import { equipeDoPlano, type MembroDoPlano } from "./agentesDoPlano";
import { creditosPorMes, listaDeNomes } from "./frases";
import { planoIncluido, type OfertaEquipeIa } from "./oferta";

export { listaDeNomes };

export interface EquipeIncluida {
  plano: string;
  creditosMes: number;
  agentes: MembroDoPlano[];
  nomes: string;
  plural: boolean;
  frase: string;
  foraDoIncluido: number;
}

export function equipeIncluida(oferta: Pick<OfertaEquipeIa, "planos">): EquipeIncluida | null {
  const plano = planoIncluido(oferta);
  if (!plano || plano.creditosMes <= 0) return null;
  const agentes = equipeDoPlano(oferta, plano.id);
  if (agentes.length === 0) return null;
  const nomes = listaDeNomes(agentes.map((a) => a.nome));
  const plural = agentes.length > 1;
  return {
    plano: plano.nome,
    creditosMes: plano.creditosMes,
    agentes,
    nomes,
    plural,
    frase: `${nomes} ${plural ? "incluídos" : "incluído"}, com ${creditosPorMes(plano.creditosMes)}`,
    foraDoIncluido: IDS_AGENTES.length - agentes.length,
  };
}
