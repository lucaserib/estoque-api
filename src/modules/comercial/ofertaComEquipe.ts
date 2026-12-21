import { equipeVemNaAssinatura } from "@/modules/equipeIa/acesso";
import { equipeNaOfertaPublica } from "@/modules/equipeIa/config";
import { equipeIncluida } from "@/modules/equipeIa/incluido";
import { FRASE_DO_PRODUTO, fraseDoPreco, frentesDoProduto, passoSeguinteDaEquipe, type FrenteDoProduto } from "./comunicacao";
import { obterConfiguracaoComercial, type DadosConfiguracaoComercial } from "./configuracao";

export interface OfertaComEquipe {
  frase: string;
  preco: string;
  incluida: string;
  nomes: string;
  plural: boolean;
  creditosMes: number;
  gastoResposta: number;
  gastoOrdem: number;
  frentes: FrenteDoProduto[];
  passoSeguinte: string | null;
}

export function ofertaComEquipe(configuracao: Pick<DadosConfiguracaoComercial, "precoMensalCentavos" | "equipeIa">, ligada: boolean): OfertaComEquipe | null {
  if (!ligada) return null;
  const incluida = equipeIncluida(configuracao.equipeIa);
  if (!incluida) return null;
  return {
    frase: FRASE_DO_PRODUTO,
    preco: fraseDoPreco(configuracao.precoMensalCentavos),
    incluida: incluida.frase,
    nomes: incluida.nomes,
    plural: incluida.plural,
    creditosMes: incluida.creditosMes,
    gastoResposta: configuracao.equipeIa.gastoPorTrabalho.resposta,
    gastoOrdem: configuracao.equipeIa.gastoPorTrabalho.ordem,
    frentes: frentesDoProduto(incluida),
    passoSeguinte: passoSeguinteDaEquipe(incluida),
  };
}

export async function obterOfertaComEquipe(): Promise<OfertaComEquipe | null> {
  if (!equipeNaOfertaPublica()) return null;
  try {
    return ofertaComEquipe(await obterConfiguracaoComercial(), true);
  } catch {
    return null;
  }
}

export async function obterOfertaComEquipeDaConta(contaId: string, agora: Date = new Date()): Promise<OfertaComEquipe | null> {
  const [vem, configuracao] = await Promise.all([equipeVemNaAssinatura(contaId, agora), obterConfiguracaoComercial()]);
  return ofertaComEquipe(configuracao, vem);
}
