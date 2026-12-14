export type AcaoPreco = "NAO_SUGERE_FALTA_DADO" | "ESPERAR" | "SUBIR_ABAIXO_DO_CUSTO" | "TESTAR_ALTA" | "TESTAR_BAIXA" | "PRECO_DE_SAIDA" | "MANTER";

export const PASSO_MAXIMO = 0.05;
export const PASSO_MINIMO = 0.02;
export const COBERTURA_MINIMA_PARA_BAIXAR = 10;
export const MARGEM_MINIMA_PADRAO = 0.1;

export interface EntradaPreco {
  precoCentavos: number;
  margemPercentual: number | null;
  completo: boolean;
  faltando: string[];
  coberturaDias: number | null;
  vendas14: number;
  vendas30: number;
  parado: boolean;
  estoque: number;
  coberturaCurta: boolean;
  mudouNosUltimos7Dias: boolean;
  margemMinima: number;
}

export interface DecisaoPreco {
  acao: AcaoPreco;
  motivo: string;
  precoSugeridoCentavos: number | null;
  margemDepois: number | null;
  sobraAntesCentavos: number | null;
  sobraDepoisCentavos: number | null;
  vendasParaEmpatar: number | null;
}

const nada = (acao: AcaoPreco, motivo: string): DecisaoPreco => ({ acao, motivo, precoSugeridoCentavos: null, margemDepois: null, sobraAntesCentavos: null, sobraDepoisCentavos: null, vendasParaEmpatar: null });

function comPasso(entrada: EntradaPreco, acao: AcaoPreco, passo: number, motivo: string): DecisaoPreco {
  const m = entrada.margemPercentual ?? 0;
  const p = entrada.precoCentavos;
  const novoPreco = Math.round(p * (1 + passo));
  const margemDepois = (m + passo) / (1 + passo);
  const sobraAntes = Math.round(m * p);
  const sobraDepois = Math.round(sobraAntes + p * passo);
  const empatar = passo < 0 && sobraDepois > 0 && entrada.vendas14 > 0 ? Math.ceil((entrada.vendas14 * sobraAntes) / sobraDepois) - entrada.vendas14 : null;
  return { acao, motivo, precoSugeridoCentavos: novoPreco, margemDepois, sobraAntesCentavos: sobraAntes, sobraDepoisCentavos: sobraDepois, vendasParaEmpatar: empatar };
}

function passoQueGuardaAMinima(margem: number, minima: number): number {
  return (margem - minima) / (1 - minima);
}

export function decidirPreco(entrada: EntradaPreco): DecisaoPreco {
  if (!entrada.completo || entrada.margemPercentual === null) return nada("NAO_SUGERE_FALTA_DADO", `Falta ${entrada.faltando.join(", ") || "custo, tarifa ou frete"} para saber a margem.`);
  if (entrada.mudouNosUltimos7Dias) return nada("ESPERAR", "O preço mudou há menos de 7 dias. Uma mudança por anúncio a cada 7 dias.");
  const m = entrada.margemPercentual;
  if (m <= 0) return comPasso(entrada, "SUBIR_ABAIXO_DO_CUSTO", PASSO_MAXIMO, "Cada venda dá prejuízo. Subir 5% por vez até voltar à margem mínima.");

  const curto = entrada.coberturaCurta || (entrada.coberturaDias !== null && entrada.coberturaDias < COBERTURA_MINIMA_PARA_BAIXAR);
  const demandaAlta = entrada.vendas14 > 0 && entrada.vendas14 * 2 >= entrada.vendas30;
  if (curto) return demandaAlta ? comPasso(entrada, "TESTAR_ALTA", PASSO_MAXIMO, "Estoque curto e venda forte: testar 5% a mais enquanto repõe.") : nada("MANTER", "Estoque curto: a Duda não baixa preço até repor.");

  if (entrada.parado) {
    if (entrada.estoque <= 0) return nada("MANTER", "Parado e sem estoque: nada a fazer no preço.");
    const passo = Math.min(PASSO_MAXIMO, passoQueGuardaAMinima(m, entrada.margemMinima));
    if (passo < PASSO_MINIMO) return nada("MANTER", "Parado, mas a margem já está perto da mínima.");
    return comPasso(entrada, "PRECO_DE_SAIDA", -passo, "Produto parado com estoque: preço de saída sem passar da margem mínima.");
  }

  const caindo = entrada.vendas30 > 0 && entrada.vendas14 * 2 < entrada.vendas30 * 0.7;
  if (caindo && passoQueGuardaAMinima(m, entrada.margemMinima) >= PASSO_MAXIMO) return comPasso(entrada, "TESTAR_BAIXA", -PASSO_MAXIMO, "Venda caiu nas últimas 2 semanas e a margem tem folga: testar 5% a menos por 14 dias.");
  return nada("MANTER", "Preço dentro do esperado.");
}
