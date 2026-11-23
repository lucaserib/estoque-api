import { Confianca, OrigemFreteComprador } from "@prisma/client";

export interface CustosEnvioLidos {
  bruto: number | null;
  comprador: number | null;
  vendedor: number | null;
  vendedorIdentificado: boolean;
}

export interface PagamentoParaFrete {
  freteVendedor: number;
  freteCompradorNoPagamento: number | null;
}

export interface PedidoParaFrete {
  freteComprador: number;
  freteCompradorOrigem: OrigemFreteComprador;
}

export type OrigemDecomposicao = "CUSTOS_ENVIO" | "PAGAMENTO" | "PEDIDO" | "DESCONHECIDO";

export interface FreteDecomposto {
  compradorPagou: number | null;
  vendedorPagou: number | null;
  subsidioMl: number;
  origem: OrigemDecomposicao;
  origemComprador: OrigemFreteComprador;
  confianca: Confianca;
  diferencaPagamento: number | null;
}

type Bruto = Record<string, unknown>;

function objeto(valor: unknown): Bruto | null {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Bruto) : null;
}

function centavos(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? Math.round(valor * 100) : null;
}

function compensacoes(remetente: Bruto): number {
  if (Array.isArray(remetente.compensations)) {
    return remetente.compensations.reduce<number>((soma, c) => soma + (centavos(objeto(c)?.amount) ?? 0), 0);
  }
  return centavos(remetente.compensation) ?? 0;
}

export function lerCustosEnvio(bruto: unknown, mlUserIdVendedor?: string | null): CustosEnvioLidos {
  const raiz = objeto(bruto);
  if (!raiz) return { bruto: null, comprador: null, vendedor: null, vendedorIdentificado: false };
  const remetentes = Array.isArray(raiz.senders) ? raiz.senders.map(objeto).filter((r): r is Bruto => r !== null) : [];
  const doVendedor = remetentes.find(
    (r) => r.eh_vendedor === true || (mlUserIdVendedor != null && r.user_id != null && String(r.user_id) === mlUserIdVendedor)
  );
  const remetente = doVendedor ?? (remetentes.length === 1 ? remetentes[0] : null);
  const custo = remetente ? centavos(remetente.cost) : null;
  return {
    bruto: centavos(raiz.gross_amount),
    comprador: centavos(objeto(raiz.receiver)?.cost),
    vendedor: remetente && custo != null ? custo - compensacoes(remetente) : null,
    vendedorIdentificado: doVendedor != null,
  };
}

export function decomporFrete(
  custos: CustosEnvioLidos | null,
  pagamento: PagamentoParaFrete | null,
  pedido: PedidoParaFrete
): FreteDecomposto {
  if (custos && custos.vendedor != null) {
    const comprador = custos.comprador ?? 0;
    const subsidioMl = custos.bruto != null ? Math.max(0, custos.bruto - comprador - custos.vendedor) : 0;
    return {
      compradorPagou: comprador,
      vendedorPagou: custos.vendedor,
      subsidioMl,
      origem: "CUSTOS_ENVIO",
      origemComprador: custos.comprador != null ? OrigemFreteComprador.CUSTOS_ENVIO : pedido.freteCompradorOrigem,
      confianca: Confianca.CONFIRMADO,
      diferencaPagamento: pagamento ? pagamento.freteVendedor - custos.vendedor : null,
    };
  }

  if (pagamento) {
    const compradorNoPagamento = pagamento.freteCompradorNoPagamento;
    const comprador = compradorNoPagamento ?? pedido.freteComprador;
    return {
      compradorPagou: comprador,
      vendedorPagou: Math.max(0, pagamento.freteVendedor - (compradorNoPagamento ?? 0)),
      subsidioMl: 0,
      origem: "PAGAMENTO",
      origemComprador: compradorNoPagamento != null ? OrigemFreteComprador.PAGAMENTO : pedido.freteCompradorOrigem,
      confianca: compradorNoPagamento != null && compradorNoPagamento > 0 ? Confianca.ESTIMADO : Confianca.CONFIRMADO,
      diferencaPagamento: null,
    };
  }

  return {
    compradorPagou: pedido.freteComprador,
    vendedorPagou: null,
    subsidioMl: 0,
    origem: pedido.freteCompradorOrigem === OrigemFreteComprador.DESCONHECIDO ? "DESCONHECIDO" : "PEDIDO",
    origemComprador: pedido.freteCompradorOrigem,
    confianca: Confianca.ESTIMADO,
    diferencaPagamento: null,
  };
}

export function ratearFreteDecomposto(
  total: { compradorPagou: number; vendedorPagou: number; subsidioMl: number },
  pesos: number[],
  ratear: (valor: number, pesos: number[]) => number[]
): Array<{ compradorPagou: number; vendedorPagou: number; subsidioMl: number }> {
  const compradores = ratear(total.compradorPagou, pesos);
  const vendedores = ratear(total.vendedorPagou, pesos);
  const subsidios = ratear(total.subsidioMl, pesos);
  return pesos.map((_, i) => ({ compradorPagou: compradores[i], vendedorPagou: vendedores[i], subsidioMl: subsidios[i] }));
}
