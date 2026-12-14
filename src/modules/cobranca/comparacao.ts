import type { TipoDivergencia } from "./conciliacao";

export interface PagamentoComparavel {
  id: string;
  status: string;
  valorCentavos: number;
}

export interface Comparacao {
  faltaNoSkubo: string[];
  valorDiferente: string[];
  situacaoDiferente: string[];
  iguais: number;
}

export function compararPagamentos(noMp: PagamentoComparavel[], noSkubo: PagamentoComparavel[]): Comparacao {
  const gravados = new Map(noSkubo.map((p) => [p.id, p]));
  const resultado: Comparacao = { faltaNoSkubo: [], valorDiferente: [], situacaoDiferente: [], iguais: 0 };
  for (const pagamento of noMp) {
    const gravado = gravados.get(pagamento.id);
    if (!gravado) resultado.faltaNoSkubo.push(pagamento.id);
    else if (gravado.valorCentavos !== pagamento.valorCentavos) resultado.valorDiferente.push(pagamento.id);
    else if (gravado.status !== pagamento.status) resultado.situacaoDiferente.push(pagamento.id);
    else resultado.iguais++;
  }
  return resultado;
}

export function tipoDaComparacao(chave: keyof Omit<Comparacao, "iguais">): TipoDivergencia {
  return chave === "faltaNoSkubo" ? "FALTA_NO_SKUBO" : chave === "valorDiferente" ? "VALOR_DIFERENTE" : "SITUACAO_DIFERENTE";
}
