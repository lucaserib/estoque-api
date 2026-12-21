import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";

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
