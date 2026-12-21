import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { obterOfertaComEquipe } from "@/modules/comercial/ofertaComEquipe";
import { avisoDoCartaoNaEntrada, cobrancaDoTeste } from "@/modules/comercial/textoDoTeste";
import { testeComCartaoLigado } from "@/modules/cobranca/testeComCartao";

export { fraseDoTeste } from "@/modules/comercial/textoDoTeste";

export async function diasDeTesteDaOferta(): Promise<number | null> {
  try {
    return (await obterConfiguracaoComercial()).diasTeste;
  } catch {
    return null;
  }
}

export async function avisoDoCartaoDaOferta(): Promise<string | null> {
  if (!testeComCartaoLigado()) return null;
  try {
    return avisoDoCartaoNaEntrada(cobrancaDoTeste(await obterConfiguracaoComercial()));
  } catch {
    return null;
  }
}

export interface OfertaNaEntrada {
  frase: string;
  preco: string;
}

export async function ofertaNaEntrada(): Promise<OfertaNaEntrada | null> {
  const oferta = await obterOfertaComEquipe();
  return oferta && { frase: oferta.frase, preco: oferta.preco };
}
