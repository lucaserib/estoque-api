type Bruto = Record<string, unknown>;

export type Faixa = "ABAIXO_19" | "DE_19_A_78" | "A_PARTIR_DE_79";
export type GrupoLogistica = "FULL" | "FLEX" | "COLETA_AGENCIA" | "OUTRA";
export type ClasseAtual = "TARIFA" | "RETENCAO" | "FRETE" | "DESCARTADA";
export type SituacaoHipotese = "CONFIRMADA" | "REFUTADA" | "SEM_DADOS";

export const ROTULO_FAIXA: Record<Faixa, string> = {
  ABAIXO_19: "abaixo de R$ 19",
  DE_19_A_78: "R$ 19 a R$ 78,99",
  A_PARTIR_DE_79: "R$ 79 ou mais",
};

export const ROTULO_LOGISTICA: Record<GrupoLogistica, string> = {
  FULL: "Full",
  FLEX: "Flex",
  COLETA_AGENCIA: "Coleta ou agência",
  OUTRA: "Outra",
};

export const INICIO_TARIFA_POR_UNIDADE = new Date("2026-03-02T03:00:00.000Z");
const TOLERANCIA_CENTAVOS = 2;

function objeto(valor: unknown): Bruto | null {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Bruto) : null;
}

function lista(valor: unknown): Bruto[] {
  return Array.isArray(valor) ? valor.map(objeto).filter((v): v is Bruto => v !== null) : [];
}

function centavos(valor: unknown): number | null {
  return typeof valor === "number" && Number.isFinite(valor) ? Math.round(valor * 100) : null;
}

export function faixaDoPreco(precoUnitario: number): Faixa {
  if (precoUnitario < 1900) return "ABAIXO_19";
  if (precoUnitario < 7900) return "DE_19_A_78";
  return "A_PARTIR_DE_79";
}

export function grupoLogistica(logistica: string | null | undefined): GrupoLogistica {
  if (logistica === "fulfillment") return "FULL";
  if (logistica === "self_service") return "FLEX";
  if (logistica === "cross_docking" || logistica === "xd_drop_off" || logistica === "drop_off") return "COLETA_AGENCIA";
  return "OUTRA";
}

export interface CobrancaLida {
  nome: string;
  tipo: string;
  de: string | null;
  para: string | null;
  original: number;
  estornado: number;
  valor: number;
  origemMetadata: string | null;
  temReserva: boolean;
}

export function lerCobrancas(pagamento: unknown): CobrancaLida[] {
  return lista(objeto(pagamento)?.charges_details).map((c) => {
    const contas = objeto(c.accounts);
    const valores = objeto(c.amounts);
    const original = centavos(valores?.original) ?? 0;
    const estornado = centavos(valores?.refunded) ?? 0;
    const metadata = objeto(c.metadata);
    return {
      nome: typeof c.name === "string" ? c.name : "",
      tipo: typeof c.type === "string" ? c.type : "",
      de: typeof contas?.from === "string" ? contas.from : null,
      para: typeof contas?.to === "string" ? contas.to : null,
      original,
      estornado,
      valor: original - estornado,
      origemMetadata: typeof metadata?.source === "string" ? metadata.source : null,
      temReserva: c.reserve_id != null,
    };
  });
}

export function classificarComoHoje(cobranca: Pick<CobrancaLida, "nome" | "tipo" | "origemMetadata" | "temReserva">): ClasseAtual {
  const { nome, tipo } = cobranca;
  if (nome === "ml_sale_fee" || nome === "mp_processing_fee" || nome.startsWith("mp_financing")) return "TARIFA";
  if (nome === "fee_spl" || cobranca.temReserva || cobranca.origemMetadata === "direct-charges") return "RETENCAO";
  if (tipo === "shipping" || nome.startsWith("shp_")) return "FRETE";
  return "DESCARTADA";
}

export interface CustosLidos {
  bruto: number | null;
  comprador: number | null;
  vendedor: number | null;
  vendedorIdentificado: boolean;
}

function somaCompensacoes(remetente: Bruto): number {
  if (Array.isArray(remetente.compensations)) {
    return lista(remetente.compensations).reduce((soma, c) => soma + (centavos(c.amount) ?? 0), 0);
  }
  return centavos(remetente.compensation) ?? 0;
}

export function lerCustosEnvio(custos: unknown): CustosLidos {
  const raiz = objeto(custos);
  if (!raiz) return { bruto: null, comprador: null, vendedor: null, vendedorIdentificado: false };
  const remetentes = lista(raiz.senders);
  const doVendedor = remetentes.find((r) => r.eh_vendedor === true);
  const remetente = doVendedor ?? remetentes[0] ?? null;
  const custoRemetente = remetente ? centavos(remetente.cost) : null;
  return {
    bruto: centavos(raiz.gross_amount),
    comprador: centavos(objeto(raiz.receiver)?.cost),
    vendedor: remetente && custoRemetente != null ? custoRemetente - somaCompensacoes(remetente) : null,
    vendedorIdentificado: doVendedor != null,
  };
}

export interface PedidoLido {
  total: number | null;
  pago: number | null;
  parcelasMax: number;
  totalPagoPagamentos: number | null;
  fretePagamentos: number | null;
}

export function lerPedido(pedido: unknown): PedidoLido {
  const raiz = objeto(pedido);
  const pagamentos = lista(raiz?.payments);
  const parcelas = pagamentos.map((p) => (typeof p.installments === "number" ? p.installments : 1));
  const totais = pagamentos.map((p) => centavos(p.total_paid_amount));
  const fretes = pagamentos.map((p) => centavos(p.shipping_cost));
  return {
    total: centavos(raiz?.total_amount),
    pago: centavos(raiz?.paid_amount),
    parcelasMax: parcelas.length ? Math.max(...parcelas) : 1,
    totalPagoPagamentos: totais.some((t) => t != null) ? totais.reduce<number>((s, t) => s + (t ?? 0), 0) : null,
    fretePagamentos: fretes.some((f) => f != null) ? fretes.reduce<number>((s, f) => s + (f ?? 0), 0) : null,
  };
}

export interface ItemGravado {
  anuncioExternoId: string;
  quantidade: number;
  precoUnitario: number;
  produtoId: string | null;
  custoUnitario: number | null;
}

export interface CobrancaGravada {
  nome: string;
  tipo: string;
  valor: number;
  estornado: number;
  destino: string | null;
}

export interface VendaGravada {
  pedidoExternoId: string;
  pacoteExternoId: string | null;
  dataVenda: string;
  status: string;
  logistica: string | null;
  faturamentoBruto: number;
  valorEstornado: number;
  tarifaVenda: number;
  freteVendedor: number | null;
  freteComprador: number;
  freteOrigem: string;
  cmv: number | null;
  adsAtribuido: number;
  margemHoje: number;
  itens: ItemGravado[];
  cobrancas: CobrancaGravada[];
}

export interface AmostraVenda {
  gravada: VendaGravada;
  pedido: Bruto | null;
  pagamento: Bruto | null;
  custos: Bruto | null;
  erros: string[];
}

export interface LinhaVenda {
  pedido: string;
  data: string;
  status: string;
  faixa: Faixa;
  logistica: GrupoLogistica;
  pacote: boolean;
  parcelas: number;
  unidades: number;
  precoUnitario: number;
  freteVendedorGravado: number | null;
  freteVendedorReal: number | null;
  freteCompradorGravado: number;
  freteCompradorReal: number | null;
  freteBruto: number | null;
  subsidioMl: number | null;
  freteVendedorPeloPagamento: number;
  fretePagoPeloCompradorNoPagamento: number;
  diferencaPagoTotal: number | null;
  descartadasDoVendedor: number;
  nomesDescartados: string[];
  excessoFreteComprador: number;
  excessoFreteOutro: number;
}

export function primeiroPreco(venda: VendaGravada): number {
  return venda.itens[0]?.precoUnitario ?? 0;
}

const DE_VENDEDOR = new Set(["collector"]);
const DE_COMPRADOR = new Set(["payer"]);

export function analisarVenda(amostra: AmostraVenda): LinhaVenda {
  const { gravada } = amostra;
  const cobrancas = lerCobrancas(amostra.pagamento);
  const custos = lerCustosEnvio(amostra.custos);
  const pedido = lerPedido(amostra.pedido);
  const fretesNoPagamento = cobrancas.filter((c) => classificarComoHoje(c) === "FRETE");
  const freteVendedorPeloPagamento = fretesNoPagamento
    .filter((c) => c.de == null || DE_VENDEDOR.has(c.de))
    .reduce((s, c) => s + c.valor, 0);
  const fretePagoPeloCompradorNoPagamento = fretesNoPagamento
    .filter((c) => c.de != null && DE_COMPRADOR.has(c.de))
    .reduce((s, c) => s + c.valor, 0);
  const descartadas = descartadasLiquidasDoVendedor(cobrancas);

  const subsidioMl =
    custos.bruto != null && custos.comprador != null && custos.vendedor != null
      ? Math.max(0, custos.bruto - custos.comprador - custos.vendedor)
      : null;

  const gravadoVendedor = gravada.freteVendedor;
  const excesso = gravadoVendedor != null && custos.vendedor != null ? gravadoVendedor - custos.vendedor : 0;
  const comprador = custos.comprador ?? 0;
  const excessoFreteComprador = excesso > TOLERANCIA_CENTAVOS && comprador > 0 ? Math.min(excesso, comprador) : 0;
  const excessoFreteOutro = custos.vendedor != null && gravadoVendedor != null ? excesso - excessoFreteComprador : 0;

  return {
    pedido: gravada.pedidoExternoId,
    data: gravada.dataVenda,
    status: gravada.status,
    faixa: faixaDoPreco(primeiroPreco(gravada)),
    logistica: grupoLogistica(gravada.logistica),
    pacote: gravada.pacoteExternoId != null,
    parcelas: pedido.parcelasMax,
    unidades: gravada.itens.reduce((s, i) => s + i.quantidade, 0),
    precoUnitario: primeiroPreco(gravada),
    freteVendedorGravado: gravadoVendedor,
    freteVendedorReal: custos.vendedor,
    freteCompradorGravado: gravada.freteComprador,
    freteCompradorReal: custos.comprador,
    freteBruto: custos.bruto,
    subsidioMl,
    freteVendedorPeloPagamento,
    fretePagoPeloCompradorNoPagamento,
    diferencaPagoTotal: pedido.pago != null && pedido.total != null ? pedido.pago - pedido.total : null,
    descartadasDoVendedor: descartadas.reduce((s, c) => s + c.valor, 0),
    nomesDescartados: [...new Set(descartadas.map((c) => c.nome))],
    excessoFreteComprador,
    excessoFreteOutro,
  };
}

export interface LinhaTabelaCobranca {
  nome: string;
  tipo: string;
  de: string;
  para: string;
  vezes: number;
  soma: number;
  classeHoje: ClasseAtual;
}

export function tabelaDeCobrancas(amostras: AmostraVenda[]): LinhaTabelaCobranca[] {
  const mapa = new Map<string, LinhaTabelaCobranca>();
  for (const amostra of amostras) {
    for (const c of lerCobrancas(amostra.pagamento)) {
      const chave = [c.nome, c.tipo, c.de ?? "-", c.para ?? "-", classificarComoHoje(c)].join("|");
      const atual = mapa.get(chave) ?? {
        nome: c.nome,
        tipo: c.tipo,
        de: c.de ?? "-",
        para: c.para ?? "-",
        vezes: 0,
        soma: 0,
        classeHoje: classificarComoHoje(c),
      };
      atual.vezes += 1;
      atual.soma += c.valor;
      mapa.set(chave, atual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.soma - a.soma);
}

export interface TotalFrete {
  chave: string;
  vendas: number;
  vendedorGravado: number;
  vendedorReal: number;
  compradorGravado: number;
  compradorReal: number;
  subsidioMl: number;
  comparaveis: number;
}

function totalVazio(chave: string): TotalFrete {
  return { chave, vendas: 0, vendedorGravado: 0, vendedorReal: 0, compradorGravado: 0, compradorReal: 0, subsidioMl: 0, comparaveis: 0 };
}

export function totaisDeFrete(linhas: LinhaVenda[], agrupar: (l: LinhaVenda) => string): TotalFrete[] {
  const mapa = new Map<string, TotalFrete>();
  for (const l of linhas) {
    const chave = agrupar(l);
    const t = mapa.get(chave) ?? totalVazio(chave);
    t.vendas += 1;
    if (l.freteVendedorReal != null && l.freteCompradorReal != null) {
      t.comparaveis += 1;
      t.vendedorGravado += l.freteVendedorGravado ?? 0;
      t.vendedorReal += l.freteVendedorReal;
      t.compradorGravado += l.freteCompradorGravado;
      t.compradorReal += l.freteCompradorReal;
      t.subsidioMl += l.subsidioMl ?? 0;
    }
    mapa.set(chave, t);
  }
  return [...mapa.values()].sort((a, b) => a.chave.localeCompare(b.chave));
}

export interface ResultadoHipotese {
  situacao: SituacaoHipotese;
  vendasAfetadas: number;
  vendasAnalisadas: number;
  valor: number;
  exemplos: string[];
  detalhe: string;
}

export function hipotese1(linhas: LinhaVenda[]): ResultadoHipotese {
  const comparaveis = linhas.filter((l) => l.freteVendedorReal != null && l.freteVendedorGravado != null);
  const afetadas = comparaveis.filter((l) => l.excessoFreteComprador > 0);
  const exemplos = afetadas.slice(0, 3).map(
    (l) =>
      `Pedido ${l.pedido} (${ROTULO_FAIXA[l.faixa]}, ${ROTULO_LOGISTICA[l.logistica]}): frete do vendedor gravado ${reais(
        l.freteVendedorGravado ?? 0
      )}, custo real do envio para o vendedor ${reais(l.freteVendedorReal ?? 0)}, comprador pagou ${reais(l.freteCompradorReal ?? 0)}.`
  );
  return {
    situacao: comparaveis.length === 0 ? "SEM_DADOS" : afetadas.length > 0 ? "CONFIRMADA" : "REFUTADA",
    vendasAfetadas: afetadas.length,
    vendasAnalisadas: comparaveis.length,
    valor: afetadas.reduce((s, l) => s + l.excessoFreteComprador, 0),
    exemplos,
    detalhe: "Frete do vendedor gravado acima do custo real do envio, com a diferença coberta pelo que o comprador pagou.",
  };
}

export interface CobrancaDescartada {
  nome: string;
  tipo: string;
  vezes: number;
  soma: number;
  vezesAbaixoDe79DepoisDeMarco: number;
  somaAbaixoDe79DepoisDeMarco: number;
}

export function descartadasLiquidasDoVendedor(cobrancas: CobrancaLida[]): CobrancaLida[] {
  let repasseDoComprador = cobrancas
    .filter((c) => c.de === "payer" && c.para != null && DE_VENDEDOR.has(c.para))
    .reduce((soma, c) => soma + Math.max(0, c.valor), 0);
  const resultado: CobrancaLida[] = [];
  for (const cobranca of cobrancas) {
    if (classificarComoHoje(cobranca) !== "DESCARTADA" || cobranca.de == null || !DE_VENDEDOR.has(cobranca.de) || cobranca.valor === 0) continue;
    const abatido = Math.min(Math.max(0, cobranca.valor), repasseDoComprador);
    repasseDoComprador -= abatido;
    if (cobranca.valor - abatido !== 0) resultado.push({ ...cobranca, valor: cobranca.valor - abatido });
  }
  return resultado;
}

export function cobrancasDescartadasDoVendedor(amostras: AmostraVenda[]): CobrancaDescartada[] {
  const mapa = new Map<string, CobrancaDescartada>();
  for (const amostra of amostras) {
    const preco = primeiroPreco(amostra.gravada);
    const depoisDeMarco = new Date(amostra.gravada.dataVenda) >= INICIO_TARIFA_POR_UNIDADE;
    for (const c of descartadasLiquidasDoVendedor(lerCobrancas(amostra.pagamento))) {
      const chave = `${c.nome}|${c.tipo}`;
      const atual = mapa.get(chave) ?? {
        nome: c.nome,
        tipo: c.tipo,
        vezes: 0,
        soma: 0,
        vezesAbaixoDe79DepoisDeMarco: 0,
        somaAbaixoDe79DepoisDeMarco: 0,
      };
      atual.vezes += 1;
      atual.soma += c.valor;
      if (preco < 7900 && depoisDeMarco) {
        atual.vezesAbaixoDe79DepoisDeMarco += 1;
        atual.somaAbaixoDe79DepoisDeMarco += c.valor;
      }
      mapa.set(chave, atual);
    }
  }
  return [...mapa.values()].sort((a, b) => b.soma - a.soma);
}

export function hipotese3(amostras: AmostraVenda[]): ResultadoHipotese {
  const comPagamento = amostras.filter((a) => a.pagamento != null);
  const descartadas = cobrancasDescartadasDoVendedor(amostras);
  const vendasAfetadas = comPagamento.filter((a) => descartadasLiquidasDoVendedor(lerCobrancas(a.pagamento)).length > 0).length;
  return {
    situacao: comPagamento.length === 0 ? "SEM_DADOS" : vendasAfetadas > 0 ? "CONFIRMADA" : "REFUTADA",
    vendasAfetadas,
    vendasAnalisadas: comPagamento.length,
    valor: descartadas.reduce((s, d) => s + d.soma, 0),
    exemplos: descartadas.slice(0, 3).map((d) => `${d.nome} (${d.tipo}): ${d.vezes} vezes, ${reais(d.soma)}`),
    detalhe: "Cobranças pagas pelo vendedor que a regra atual não classifica como tarifa, frete ou retenção e por isso ficam fora da margem.",
  };
}

export function hipotese5(linhas: LinhaVenda[]): ResultadoHipotese {
  const parceladas = linhas.filter((l) => l.parcelas > 1 && l.diferencaPagoTotal != null && l.freteCompradorReal != null);
  const afetadas = parceladas.filter(
    (l) => Math.abs((l.diferencaPagoTotal ?? 0) - (l.freteCompradorReal ?? 0)) > TOLERANCIA_CENTAVOS
  );
  return {
    situacao: parceladas.length === 0 ? "SEM_DADOS" : afetadas.length > 0 ? "CONFIRMADA" : "REFUTADA",
    vendasAfetadas: afetadas.length,
    vendasAnalisadas: parceladas.length,
    valor: afetadas.reduce((s, l) => s + ((l.diferencaPagoTotal ?? 0) - (l.freteCompradorReal ?? 0)), 0),
    exemplos: afetadas.slice(0, 3).map(
      (l) =>
        `Pedido ${l.pedido}: ${l.parcelas} parcelas, pago menos total ${reais(l.diferencaPagoTotal ?? 0)}, comprador pagou de frete ${reais(
          l.freteCompradorReal ?? 0
        )}, gravado ${reais(l.freteCompradorGravado)}.`
    ),
    detalhe: "Em venda parcelada, paid_amount menos total_amount inclui juros e não é o frete pago pelo comprador.",
  };
}

export interface AnuncioDoProduto {
  mlItemId: string;
  mlStatus: string;
  mlPrice: number;
  mlTarifaVenda: number | null;
  mlCustoFrete: number | null;
  mlFreeShipping: boolean;
  mlListingType: string;
}

export interface ProdutoDiagnostico {
  id: string;
  sku: string;
  nome: string;
  isKit: boolean;
  custoMedio: number | null;
  custoEmbalagem: number | null;
  componentes: Array<{ quantidade: number; custoMedio: number | null }>;
  anuncios: AnuncioDoProduto[];
}

export interface FreteMedioDoAnuncio {
  vendedorPorUnidade: number;
  compradorPorUnidade: number;
  vendas: number;
}

export function freteMedioPorAnuncio(linhas: LinhaVenda[], amostras: AmostraVenda[]): Map<string, FreteMedioDoAnuncio> {
  const somas = new Map<string, { vendedor: number; comprador: number; unidades: number; vendas: number }>();
  amostras.forEach((amostra, i) => {
    const linha = linhas[i];
    if (amostra.gravada.itens.length !== 1 || linha.freteVendedorReal == null) return;
    const item = amostra.gravada.itens[0];
    if (item.quantidade <= 0) return;
    const atual = somas.get(item.anuncioExternoId) ?? { vendedor: 0, comprador: 0, unidades: 0, vendas: 0 };
    atual.vendedor += linha.freteVendedorReal;
    atual.comprador += linha.freteCompradorReal ?? 0;
    atual.unidades += item.quantidade;
    atual.vendas += 1;
    somas.set(item.anuncioExternoId, atual);
  });
  const resultado = new Map<string, FreteMedioDoAnuncio>();
  for (const [anuncio, s] of somas) {
    resultado.set(anuncio, {
      vendedorPorUnidade: Math.round(s.vendedor / s.unidades),
      compradorPorUnidade: Math.round(s.comprador / s.unidades),
      vendas: s.vendas,
    });
  }
  return resultado;
}

export interface MargemProdutoDiagnostico {
  sku: string;
  nome: string;
  anuncio: string;
  tipoAnuncio: string;
  preco: number;
  margemHoje: number;
  margemRecalculada: number | null;
  freteUsadoHoje: number;
  freteRealMedio: number | null;
  imposto: number;
  custoHoje: number;
  custoRecalculado: number | null;
  observacao: string;
}

function custoComoHoje(produto: ProdutoDiagnostico): number | null {
  if (!produto.isKit) return produto.custoMedio;
  if (produto.componentes.some((c) => c.custoMedio == null)) return null;
  return produto.componentes.reduce((s, c) => s + (c.custoMedio ?? 0), 0);
}

function custoCorreto(produto: ProdutoDiagnostico): number | null {
  const base = produto.isKit
    ? produto.componentes.some((c) => c.custoMedio == null) || produto.componentes.length === 0
      ? null
      : produto.componentes.reduce((s, c) => s + (c.custoMedio ?? 0) * c.quantidade, 0)
    : produto.custoMedio;
  return base == null ? null : base + (produto.custoEmbalagem ?? 0);
}

export function margensDeProduto(
  produtos: ProdutoDiagnostico[],
  fretes: Map<string, FreteMedioDoAnuncio>,
  aliquota: number,
  notaIncluiFrete: boolean
): MargemProdutoDiagnostico[] {
  const resultado: MargemProdutoDiagnostico[] = [];
  for (const produto of produtos) {
    const ativos = produto.anuncios.filter((a) => a.mlStatus === "active");
    const primeiro = ativos[0];
    const custoHoje = custoComoHoje(produto);
    if (!primeiro || custoHoje == null || primeiro.mlTarifaVenda == null || primeiro.mlCustoFrete == null) continue;
    const margemHoje = primeiro.mlPrice - primeiro.mlTarifaVenda - primeiro.mlCustoFrete - custoHoje;
    if (margemHoje >= 0) continue;

    for (const anuncio of ativos) {
      const frete = fretes.get(anuncio.mlItemId) ?? null;
      const custo = custoCorreto(produto);
      const freteVendedor = frete ? frete.vendedorPorUnidade : anuncio.mlCustoFrete;
      const base = anuncio.mlPrice + (notaIncluiFrete && frete ? frete.compradorPorUnidade : 0);
      const imposto = Math.round(base * aliquota);
      const margemRecalculada =
        custo == null || anuncio.mlTarifaVenda == null || freteVendedor == null
          ? null
          : anuncio.mlPrice - anuncio.mlTarifaVenda - freteVendedor - imposto - custo;
      const observacoes: string[] = [];
      if (anuncio !== primeiro) observacoes.push("outro anúncio do mesmo produto");
      if (produto.isKit && produto.componentes.some((c) => c.quantidade > 1)) observacoes.push("kit com quantidade");
      if (!frete) observacoes.push("sem venda na amostra, frete do anúncio");
      resultado.push({
        sku: produto.sku,
        nome: produto.nome,
        anuncio: anuncio.mlItemId,
        tipoAnuncio: anuncio.mlListingType,
        preco: anuncio.mlPrice,
        margemHoje: anuncio === primeiro ? margemHoje : anuncio.mlPrice - (anuncio.mlTarifaVenda ?? 0) - (anuncio.mlCustoFrete ?? 0) - custoHoje,
        margemRecalculada,
        freteUsadoHoje: anuncio.mlCustoFrete ?? 0,
        freteRealMedio: frete?.vendedorPorUnidade ?? null,
        imposto,
        custoHoje,
        custoRecalculado: custo,
        observacao: observacoes.join("; ") || "-",
      });
    }
  }
  return resultado;
}

export interface ListCostDiagnostico {
  anuncio: string;
  freteGravado: number;
  freteRealMedio: number;
  vendas: number;
  diferenca: number;
}

export function listCostContraFreteReal(
  produtos: ProdutoDiagnostico[],
  fretes: Map<string, FreteMedioDoAnuncio>
): ListCostDiagnostico[] {
  const resultado: ListCostDiagnostico[] = [];
  const vistos = new Set<string>();
  for (const produto of produtos) {
    for (const anuncio of produto.anuncios) {
      if (!anuncio.mlFreeShipping || anuncio.mlCustoFrete == null || vistos.has(anuncio.mlItemId)) continue;
      const frete = fretes.get(anuncio.mlItemId);
      if (!frete) continue;
      vistos.add(anuncio.mlItemId);
      resultado.push({
        anuncio: anuncio.mlItemId,
        freteGravado: anuncio.mlCustoFrete,
        freteRealMedio: frete.vendedorPorUnidade,
        vendas: frete.vendas,
        diferenca: anuncio.mlCustoFrete - frete.vendedorPorUnidade,
      });
    }
  }
  return resultado.sort((a, b) => Math.abs(b.diferenca) - Math.abs(a.diferenca));
}

export interface SondaAds {
  nome: string;
  caminho: string;
  apiVersion: string | null;
  status: number | null;
  chaves: string[];
  amostra: string;
}

export interface MesBase {
  competencia: string;
  vendas: number;
  faturamento: number;
  margemHoje: number;
  freteCompradorValidas: number;
  vendasPorBalde: Record<string, number>;
  cobrancasDescartadas: Record<string, number>;
}

export interface ImpactoMes {
  competencia: string;
  vendas: number;
  faturamento: number;
  margemHoje: number;
  freteDoComprador: number;
  freteDoVendedorDiferente: number;
  cobrancasDescartadas: number;
  impostoSobreFrete: number;
  margemCorrigida: number;
}

export function chaveBalde(faixa: Faixa, logistica: GrupoLogistica): string {
  return `${faixa}|${logistica}`;
}

export function impactoPorMes(meses: MesBase[], linhas: LinhaVenda[], amostras: AmostraVenda[], aliquota: number): ImpactoMes[] {
  const porBalde = new Map<string, { vendas: number; comprador: number; outro: number }>();
  for (const l of linhas) {
    if (l.freteVendedorReal == null) continue;
    const chave = chaveBalde(l.faixa, l.logistica);
    const atual = porBalde.get(chave) ?? { vendas: 0, comprador: 0, outro: 0 };
    atual.vendas += 1;
    atual.comprador += l.excessoFreteComprador;
    atual.outro += l.excessoFreteOutro;
    porBalde.set(chave, atual);
  }

  const fracaoDoVendedor = new Map<string, number>();
  const totaisPorChave = new Map<string, { vendedor: number; total: number }>();
  for (const amostra of amostras) {
    const cobrancas = lerCobrancas(amostra.pagamento);
    for (const c of cobrancas) {
      if (classificarComoHoje(c) !== "DESCARTADA") continue;
      const chave = `${c.nome}|${c.tipo}`;
      const atual = totaisPorChave.get(chave) ?? { vendedor: 0, total: 0 };
      atual.total += Math.abs(c.valor);
      totaisPorChave.set(chave, atual);
    }
    for (const c of descartadasLiquidasDoVendedor(cobrancas)) {
      const atual = totaisPorChave.get(`${c.nome}|${c.tipo}`);
      if (atual) atual.vendedor += Math.abs(c.valor);
    }
  }
  for (const [chave, t] of totaisPorChave) fracaoDoVendedor.set(chave, t.total === 0 ? 0 : t.vendedor / t.total);

  const comparaveis = linhas.filter((l) => l.freteCompradorReal != null);
  const somaGravado = comparaveis.reduce((s, l) => s + l.freteCompradorGravado, 0);
  const somaReal = comparaveis.reduce((s, l) => s + (l.freteCompradorReal ?? 0), 0);
  const fatorComprador = somaGravado === 0 ? 1 : somaReal / somaGravado;

  return meses.map((mes) => {
    let freteDoComprador = 0;
    let freteDoVendedorDiferente = 0;
    for (const [chave, quantidade] of Object.entries(mes.vendasPorBalde)) {
      const balde = porBalde.get(chave);
      if (!balde || balde.vendas === 0) continue;
      freteDoComprador += Math.round((balde.comprador / balde.vendas) * quantidade);
      freteDoVendedorDiferente += Math.round((balde.outro / balde.vendas) * quantidade);
    }
    const cobrancasDescartadas = Object.entries(mes.cobrancasDescartadas).reduce(
      (s, [chave, valor]) => s + Math.round(valor * (fracaoDoVendedor.get(chave) ?? 0)),
      0
    );
    const impostoSobreFrete = Math.round(mes.freteCompradorValidas * fatorComprador * aliquota);
    return {
      competencia: mes.competencia,
      vendas: mes.vendas,
      faturamento: mes.faturamento,
      margemHoje: mes.margemHoje,
      freteDoComprador,
      freteDoVendedorDiferente,
      cobrancasDescartadas,
      impostoSobreFrete,
      margemCorrigida: mes.margemHoje + freteDoComprador + freteDoVendedorDiferente - cobrancasDescartadas - impostoSobreFrete,
    };
  });
}

export function reais(centavosValor: number): string {
  const sinal = centavosValor < 0 ? "-" : "";
  const absoluto = Math.abs(centavosValor) / 100;
  return `${sinal}R$ ${absoluto.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
