import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { obterOfertaComEquipe } from "@/modules/comercial/ofertaComEquipe";

export async function diasDeTesteDaOferta(): Promise<number | null> {
  try {
    return (await obterConfiguracaoComercial()).diasTeste;
  } catch {
    return null;
  }
}

export function fraseDoTeste(dias: number | null): string | null {
  return dias ? `${dias} dias grátis, sem cartão.` : null;
}

export interface OfertaNaEntrada {
  frase: string;
  preco: string;
}

export async function ofertaNaEntrada(): Promise<OfertaNaEntrada | null> {
  const oferta = await obterOfertaComEquipe();
  return oferta && { frase: oferta.frase, preco: oferta.preco };
}
