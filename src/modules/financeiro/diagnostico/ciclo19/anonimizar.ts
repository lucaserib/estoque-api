type Bruto = Record<string, unknown>;

function objeto(valor: unknown): Bruto | null {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Bruto) : null;
}

function lista(valor: unknown): Bruto[] {
  return Array.isArray(valor) ? valor.map(objeto).filter((v): v is Bruto => v !== null) : [];
}

function escolher(origem: Bruto | null, campos: readonly string[]): Bruto {
  const destino: Bruto = {};
  if (!origem) return destino;
  for (const campo of campos) {
    if (origem[campo] !== undefined) destino[campo] = origem[campo];
  }
  return destino;
}

const CAMPOS_PEDIDO = [
  "id",
  "pack_id",
  "status",
  "status_detail",
  "date_created",
  "date_closed",
  "last_updated",
  "total_amount",
  "paid_amount",
  "currency_id",
  "tags",
] as const;

const CAMPOS_ITEM_PEDIDO = ["quantity", "unit_price", "full_unit_price", "sale_fee", "listing_type_id"] as const;
const CAMPOS_ITEM_ANUNCIO = ["id", "variation_id", "seller_sku", "category_id"] as const;

const CAMPOS_PAGAMENTO_PEDIDO = [
  "id",
  "status",
  "status_detail",
  "installments",
  "transaction_amount",
  "total_paid_amount",
  "shipping_cost",
  "transaction_amount_refunded",
  "coupon_amount",
  "overpaid_amount",
  "taxes_amount",
  "marketplace_fee",
  "date_approved",
  "money_release_date",
  "operation_type",
  "payment_type",
] as const;

export function anonimizarPedido(bruto: unknown): Bruto {
  const pedido = objeto(bruto);
  const resultado = escolher(pedido, CAMPOS_PEDIDO);
  resultado.order_items = lista(pedido?.order_items).map((item) => ({
    ...escolher(item, CAMPOS_ITEM_PEDIDO),
    item: escolher(objeto(item.item), CAMPOS_ITEM_ANUNCIO),
  }));
  resultado.payments = lista(pedido?.payments).map((p) => escolher(p, CAMPOS_PAGAMENTO_PEDIDO));
  const envio = objeto(pedido?.shipping);
  resultado.shipping = envio ? escolher(envio, ["id", "logistic_type"]) : {};
  const cancelamento = objeto(pedido?.cancel_detail);
  if (cancelamento) resultado.cancel_detail = escolher(cancelamento, ["date", "code", "group", "requested_by"]);
  const pedidoRetorno = objeto(pedido?.order_request);
  if (pedidoRetorno) resultado.order_request = escolher(pedidoRetorno, ["return", "change"]);
  return resultado;
}

const CAMPOS_PAGAMENTO = [
  "id",
  "status",
  "status_detail",
  "date_created",
  "date_approved",
  "money_release_date",
  "money_release_status",
  "installments",
  "transaction_amount",
  "transaction_amount_refunded",
  "shipping_amount",
  "coupon_amount",
  "taxes_amount",
  "operation_type",
  "payment_type_id",
  "currency_id",
] as const;

const CAMPOS_DETALHE_TRANSACAO = [
  "net_received_amount",
  "total_paid_amount",
  "installment_amount",
  "overpaid_amount",
] as const;

export function anonimizarCobranca(bruto: Bruto): Bruto {
  const contas = objeto(bruto.accounts);
  const valores = objeto(bruto.amounts);
  const metadata = objeto(bruto.metadata);
  const resultado: Bruto = {
    name: bruto.name,
    type: bruto.type,
    accounts: escolher(contas, ["from", "to"]),
    amounts: escolher(valores, ["original", "refunded"]),
  };
  if (metadata?.source !== undefined) resultado.metadata = { source: metadata.source };
  if (bruto.reserve_id != null) resultado.reserve_id = "presente";
  return resultado;
}

export function anonimizarPagamento(bruto: unknown): Bruto {
  const pagamento = objeto(bruto);
  const resultado = escolher(pagamento, CAMPOS_PAGAMENTO);
  resultado.transaction_details = escolher(objeto(pagamento?.transaction_details), CAMPOS_DETALHE_TRANSACAO);
  resultado.charges_details = lista(pagamento?.charges_details).map(anonimizarCobranca);
  resultado.fee_details = lista(pagamento?.fee_details).map((f) => escolher(f, ["type", "amount", "fee_payer"]));
  const pedido = objeto(pagamento?.order);
  if (pedido) resultado.order = escolher(pedido, ["id", "type"]);
  return resultado;
}

function anonimizarRemetente(bruto: Bruto, mlUserIdVendedor: string): Bruto {
  return {
    ...escolher(bruto, ["cost", "compensation", "compensations", "save", "discounts", "charges"]),
    eh_vendedor: bruto.user_id != null && String(bruto.user_id) === mlUserIdVendedor,
  };
}

export function anonimizarCustosEnvio(bruto: unknown, mlUserIdVendedor: string): Bruto {
  const custos = objeto(bruto);
  const destinatario = objeto(custos?.receiver);
  return {
    gross_amount: custos?.gross_amount,
    receiver: escolher(destinatario, ["cost", "compensation", "compensations", "save", "discounts", "cost_details"]),
    senders: lista(custos?.senders).map((s) => anonimizarRemetente(s, mlUserIdVendedor)),
  };
}

const CHAVES_SENSIVEIS = /token|access|refresh|secret|password|email|e-mail|cpf|cnpj|doc_number|identification|phone|telefone|address|endereco|street|zip|nickname|first_name|last_name/i;

const SEGREDOS_EM_TEXTO: Array<[RegExp, string]> = [
  [/access_token=[^&'"\s]+/gi, "access_token=[removido]"],
  [/refresh_token=[^&'"\s]+/gi, "refresh_token=[removido]"],
  [/\b(APP_USR|TG)-[A-Za-z0-9-]{10,}/g, "[token removido]"],
  [/Bearer\s+[A-Za-z0-9._-]+/g, "Bearer [removido]"],
];

export function removerSegredosDoTexto(texto: string): string {
  return SEGREDOS_EM_TEXTO.reduce((atual, [padrao, troca]) => atual.replace(padrao, troca), texto);
}

export function removerChavesSensiveis(valor: unknown, profundidade = 0): unknown {
  if (typeof valor === "string") return removerSegredosDoTexto(valor);
  if (profundidade > 8) return "[profundo]";
  if (Array.isArray(valor)) return valor.slice(0, 5).map((v) => removerChavesSensiveis(v, profundidade + 1));
  const obj = objeto(valor);
  if (!obj) return valor;
  const resultado: Bruto = {};
  for (const [chave, v] of Object.entries(obj)) {
    resultado[chave] = CHAVES_SENSIVEIS.test(chave) ? "[removido]" : removerChavesSensiveis(v, profundidade + 1);
  }
  return resultado;
}
