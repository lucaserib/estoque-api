import { formatBRL } from "@/lib/format";
import { precoDoPlano, type ConfiguracaoComercial } from "./configuracao";

export interface CobrancaDoTeste {
  dias: number;
  primeiraCobrancaCentavos: number;
}

export function fraseDoTeste(dias: number | null): string | null {
  return dias ? `${dias} dias grátis.` : null;
}

export function cobrancaDoTeste(
  configuracao: Pick<ConfiguracaoComercial, "diasTeste" | "precoMensalCentavos" | "precoPrimeiroMesCentavos" | "precoAnualCentavos">
): CobrancaDoTeste {
  return { dias: configuracao.diasTeste, primeiraCobrancaCentavos: precoDoPlano(configuracao, "MONTHLY").primeiraCobrancaCentavos };
}

export function avisoDoCartaoNaEntrada(cobranca: CobrancaDoTeste): string {
  return `Depois do cadastro, pedimos um cartão no Mercado Pago. A primeira cobrança, de ${formatBRL(cobranca.primeiraCobrancaCentavos)} no plano mensal, só acontece ${cobranca.dias} dias depois, e dá para cancelar antes em Assinatura, sem pagar nada.`;
}
