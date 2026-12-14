import type { IdAgente } from "../agentes";
import type { NovoTrabalho, Processador } from "../fila";
import type { PedidoRecebido, SinalDaLoja, TipoPedido, TipoSinal } from "../quadro/catalogo";

export type Faixa = "URGENTE" | "NORMAL" | "LOTE";

export type QuandoRotina = { dias: number[]; horaMin: number } | { aCadaMin: number };

export interface RotinaPadrao {
  chave: string;
  tipo: string;
  titulo: string;
  faixa: Faixa;
  urgente: boolean;
  quando: QuandoRotina;
  prioridade: number;
  chaveDoTrabalho: (slot: Date) => string;
}

export interface LimitesDoAgente {
  porDia: number | null;
  porAnuncioPorSemana: number | null;
}

export interface MetricaDeLucro {
  nome: string;
  descricao: string;
}

export type TrabalhoDerivado = Omit<NovoTrabalho, "contaId" | "agente">;

export interface Agente {
  id: IdAgente;
  gatilhos: readonly TipoSinal[];
  rotinas: readonly RotinaPadrao[];
  trabalhos: Readonly<Record<string, Processador>>;
  aoSinal: (sinal: SinalDaLoja) => TrabalhoDerivado | null;
  aoPedido: (pedido: PedidoRecebido) => TrabalhoDerivado | null;
  limitesPadrao: LimitesDoAgente;
  nunca: readonly string[];
  pedidosQueAceita: readonly TipoPedido[];
  metricaDeLucro: MetricaDeLucro;
}
