import {
  CobrancaPagamentoNormalizada,
  ClasseCobrancaPagamento,
  PagamentoNormalizado,
} from "../tipos";

export interface ChargeDetailBruto {
  name?: string;
  type?: string;
  accounts?: { from?: string; to?: string };
  amounts?: { original?: number; refunded?: number };
  metadata?: Record<string, unknown>;
  reserve_id?: number | string;
}

export interface PagamentoBruto {
  id?: number | string;
  status?: string;
  money_release_date?: string | null;
  money_release_status?: string | null;
  shipping_amount?: number | null;
  transaction_details?: { net_received_amount?: number; total_paid_amount?: number };
  charges_details?: ChargeDetailBruto[];
}

const NOMES_TARIFA = new Set(["ml_sale_fee", "mp_processing_fee"]);
const ORIGEM_VENDEDOR = "collector";

function ehTarifa(nome: string): boolean {
  return NOMES_TARIFA.has(nome) || nome.startsWith("mp_financing");
}

function ehFrete(nome: string, tipo: string): boolean {
  return tipo === "shipping" || nome.startsWith("shp_");
}

function ehRetencaoDeDivida(detalhe: ChargeDetailBruto): boolean {
  return (
    detalhe.name === "fee_spl" ||
    detalhe.reserve_id != null ||
    detalhe.metadata?.source === "direct-charges"
  );
}

export function pagaPeloVendedor(origem: string | null): boolean {
  return origem == null || origem === "" || origem === ORIGEM_VENDEDOR;
}

export function classificarCobranca(detalhe: ChargeDetailBruto): ClasseCobrancaPagamento {
  const nome = detalhe.name ?? "";
  const tipo = detalhe.type ?? "";
  const origem = detalhe.accounts?.from ?? null;
  if (!pagaPeloVendedor(origem)) return origem === "payer" ? "COMPRADOR" : "OUTRA_PARTE";
  if (ehTarifa(nome)) return "TARIFA";
  if (ehRetencaoDeDivida(detalhe)) return "RETENCAO";
  if (ehFrete(nome, tipo)) return "FRETE";
  return "OUTRA_TARIFA";
}

export function mapearPagamento(bruto: PagamentoBruto): PagamentoNormalizado {
  let tarifaVenda = 0;
  let freteVendedor = 0;
  let retencaoDividas = 0;
  let outrasTarifas = 0;
  const porChave = new Map<string, CobrancaPagamentoNormalizada>();
  const desconhecidos: string[] = [];

  const detalhes = (bruto.charges_details ?? []).map((detalhe) => {
    const original = typeof detalhe.amounts?.original === "number" ? detalhe.amounts.original : 0;
    const refunded = typeof detalhe.amounts?.refunded === "number" ? detalhe.amounts.refunded : 0;
    const valorOriginal = Math.round(original * 100);
    const valorEstornado = Math.round(refunded * 100);
    return { detalhe, valorOriginal, valorEstornado, valorLiquido: valorOriginal - valorEstornado, classe: classificarCobranca(detalhe) };
  });
  let repasseDoComprador = detalhes
    .filter((d) => d.classe === "COMPRADOR" && d.detalhe.accounts?.to === ORIGEM_VENDEDOR)
    .reduce((soma, d) => soma + Math.max(0, d.valorLiquido), 0);

  for (const item of detalhes) {
    const { detalhe, valorOriginal, valorEstornado, valorLiquido } = item;
    const nome = detalhe.name ?? "";
    const tipo = detalhe.type ?? "";
    const origem = detalhe.accounts?.from ?? "";
    if (item.classe === "OUTRA_TARIFA" && repasseDoComprador > 0) {
      const abatido = Math.min(Math.max(0, valorLiquido), repasseDoComprador);
      repasseDoComprador -= abatido;
      if (abatido === valorLiquido) item.classe = "REPASSE_COMPRADOR";
      else {
        outrasTarifas += valorLiquido - abatido;
        desconhecidos.push(nome);
      }
    } else if (item.classe === "TARIFA") tarifaVenda += valorLiquido;
    else if (item.classe === "RETENCAO") retencaoDividas += valorLiquido;
    else if (item.classe === "FRETE") freteVendedor += valorLiquido;
    else if (item.classe === "OUTRA_TARIFA") {
      outrasTarifas += valorLiquido;
      desconhecidos.push(nome);
    }
    const classe = item.classe;

    const chave = `${nome}|${origem}`;
    const existente = porChave.get(chave);
    if (existente) {
      existente.valor += valorOriginal;
      existente.estornado += valorEstornado;
    } else {
      porChave.set(chave, {
        nome,
        tipo,
        valor: valorOriginal,
        estornado: valorEstornado,
        destino: detalhe.accounts?.to ?? null,
        origem,
        classe,
        metadata: detalhe.metadata ?? null,
      });
    }
  }

  const netReceivedAmount = bruto.transaction_details?.net_received_amount;

  return {
    pagamentoExternoId: String(bruto.id ?? ""),
    tarifaVenda,
    freteVendedor,
    freteCompradorNoPagamento:
      typeof bruto.shipping_amount === "number" ? Math.round(bruto.shipping_amount * 100) : null,
    outrasTarifas,
    retencaoDividas,
    valorLiquidoReceber: typeof netReceivedAmount === "number" ? Math.round(netReceivedAmount * 100) : null,
    dataLiberacao: bruto.money_release_date ? new Date(bruto.money_release_date) : null,
    statusLiberacao: bruto.money_release_status ?? null,
    cobrancas: [...porChave.values()],
    desconhecidos: [...new Set(desconhecidos)],
  };
}
