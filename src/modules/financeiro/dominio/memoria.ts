export type SeloMemoria = "confirmado" | "estimado" | "faltando";

export interface ParcelaMemoria {
  rotulo: string;
  valor: number;
  sinal: 1 | -1;
  fonte: string;
  selo: SeloMemoria;
}

export interface MemoriaCalculo {
  rotulo: string;
  valor: number;
  parcelas: ParcelaMemoria[];
  selo: SeloMemoria;
}

export function seloGeral(parcelas: ParcelaMemoria[]): SeloMemoria {
  if (parcelas.some((p) => p.selo === "faltando")) return "faltando";
  if (parcelas.some((p) => p.selo === "estimado")) return "estimado";
  return "confirmado";
}

export function montarMemoria(rotulo: string, parcelas: ParcelaMemoria[]): MemoriaCalculo {
  const valor = parcelas.reduce((s, p) => s + p.sinal * p.valor, 0);
  return { rotulo, valor, parcelas, selo: seloGeral(parcelas) };
}

export function somaConfere(memoria: MemoriaCalculo): boolean {
  return memoria.parcelas.reduce((s, p) => s + p.sinal * p.valor, 0) === memoria.valor;
}

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function textoDaMemoria(memoria: MemoriaCalculo): string {
  const partes = memoria.parcelas.map((p, i) => {
    const sinal = i === 0 && p.sinal === 1 ? "" : p.sinal === 1 ? "+ " : "- ";
    return `${sinal}${reais(p.valor)} ${p.rotulo} (${p.fonte})`;
  });
  return `${memoria.rotulo} R$ ${reais(memoria.valor)} = ${partes.join(" ")}`;
}

export const ROTULO_ORIGEM_FRETE: Record<string, { fonte: string; selo: SeloMemoria }> = {
  AJUSTE_MANUAL: { fonte: "ajustado por você", selo: "confirmado" },
  PAGAMENTO_CONFIRMADO: { fonte: "cobrança de frete no pagamento", selo: "confirmado" },
  CUSTO_ENVIO_CANAL: { fonte: "custos do envio no Mercado Livre", selo: "confirmado" },
  CUSTO_PRODUTO: { fonte: "frete cadastrado no produto", selo: "estimado" },
  PADRAO_LOGISTICA: { fonte: "regra da logística", selo: "estimado" },
  DESCONHECIDO: { fonte: "sem frete", selo: "faltando" },
};

export const ROTULO_ORIGEM_ALIQUOTA: Record<string, string> = {
  CONTADOR: "informado pelo contador",
  CALCULADA: "calculada e aceita por você",
  MES_ANTERIOR: "do último mês informado",
  CONFIGURACAO: "alíquota padrão",
};

export function rotuloCompetencia(competencia: string): string {
  const [ano, mes] = competencia.split("-");
  return `${mes}/${ano}`;
}
