import { ratear } from "../../dominio/dinheiro";
import {
  analisarVenda,
  classificarComoHoje,
  lerCobrancas,
  lerCustosEnvio,
  type AmostraVenda,
  type LinhaVenda,
  descartadasLiquidasDoVendedor,
} from "./analise";

export type CategoriaGabarito =
  | "ABAIXO_19"
  | "DE_19_A_78"
  | "A_PARTIR_DE_79"
  | "FULL"
  | "FLEX"
  | "COLETA_AGENCIA"
  | "KIT"
  | "KIT_DE_QUANTIDADE"
  | "PACOTE"
  | "PARCELADA_COM_JUROS"
  | "CANCELADA"
  | "DEVOLVIDA_PARCIAL"
  | "COM_ADS";

export const CATEGORIAS_GABARITO: CategoriaGabarito[] = [
  "ABAIXO_19",
  "DE_19_A_78",
  "A_PARTIR_DE_79",
  "FULL",
  "FLEX",
  "COLETA_AGENCIA",
  "KIT",
  "KIT_DE_QUANTIDADE",
  "PACOTE",
  "PARCELADA_COM_JUROS",
  "CANCELADA",
  "DEVOLVIDA_PARCIAL",
  "COM_ADS",
];

export interface ItemContexto {
  ehKit: boolean;
  kitDeQuantidade: boolean;
}

export function categoriasDaVenda(
  amostra: AmostraVenda,
  linha: LinhaVenda,
  contextoItens: ItemContexto[],
  pacotesComDoisPedidos: Set<string>
): CategoriaGabarito[] {
  const categorias: CategoriaGabarito[] = [linha.faixa];
  if (linha.logistica !== "OUTRA") categorias.push(linha.logistica);
  if (contextoItens.some((i) => i.ehKit)) categorias.push("KIT");
  if (contextoItens.some((i) => i.kitDeQuantidade)) categorias.push("KIT_DE_QUANTIDADE");
  if (amostra.gravada.pacoteExternoId && pacotesComDoisPedidos.has(amostra.gravada.pacoteExternoId)) categorias.push("PACOTE");
  if (
    linha.parcelas > 1 &&
    linha.diferencaPagoTotal != null &&
    linha.freteCompradorReal != null &&
    linha.diferencaPagoTotal !== linha.freteCompradorReal
  ) {
    categorias.push("PARCELADA_COM_JUROS");
  }
  if (amostra.gravada.status === "CANCELADA" || amostra.gravada.status === "DEVOLVIDA") categorias.push("CANCELADA");
  if (amostra.gravada.status === "DEVOLVIDA_PARCIAL") categorias.push("DEVOLVIDA_PARCIAL");
  if (amostra.gravada.adsAtribuido > 0) categorias.push("COM_ADS");
  return categorias;
}

export interface Candidata {
  indice: number;
  categorias: CategoriaGabarito[];
}

function combinacaoDeCasos(candidata: Candidata): string {
  return [...candidata.categorias].sort().join("+");
}

export function escolherGabarito(candidatas: Candidata[], quantidade = 12): Candidata[] {
  const escolhidas: Candidata[] = [];
  const cobertas = new Set<CategoriaGabarito>();
  const restantes = candidatas.filter((c) => c.categorias.length > 0);
  while (escolhidas.length < quantidade && restantes.length > 0) {
    let melhor = -1;
    let ganhoMelhor = 0;
    restantes.forEach((c, i) => {
      const ganho = c.categorias.filter((cat) => !cobertas.has(cat)).length;
      if (ganho > ganhoMelhor) {
        ganhoMelhor = ganho;
        melhor = i;
      }
    });
    if (melhor < 0) {
      const combinacoesUsadas = new Set(escolhidas.map(combinacaoDeCasos));
      const nova = restantes.findIndex((c) => !combinacoesUsadas.has(combinacaoDeCasos(c)));
      melhor = nova >= 0 ? nova : 0;
    }
    const [escolhida] = restantes.splice(melhor, 1);
    escolhida.categorias.forEach((c) => cobertas.add(c));
    escolhidas.push(escolhida);
  }
  return escolhidas;
}

export interface EsperadoVenda {
  pedido: string;
  categorias: CategoriaGabarito[];
  status: string;
  faturamento: number;
  freteComprador: number | null;
  freteVendedor: number | null;
  subsidioMl: number | null;
  tarifas: Record<string, number>;
  tarifaTotal: number;
  cobrancasExtras: Record<string, number>;
  imposto: { aliquota: number; base: number; valor: number };
  custo: number | null;
  ads: number;
  margemContribuicao: number | null;
  totalNota: number;
  observacoes: string[];
}

const STATUS_VALIDOS = new Set(["PAGA", "DEVOLVIDA_PARCIAL", "EM_MEDIACAO"]);

function ehTarifaDaVenda(nome: string): boolean {
  return nome === "ml_sale_fee" || nome === "mp_processing_fee" || nome.startsWith("mp_financing");
}

export interface PacoteDoGabarito {
  pesos: number[];
  indice: number;
}

function parteDoPacote(valor: number | null, pacote: PacoteDoGabarito | null): number | null {
  if (valor == null || !pacote || pacote.pesos.length < 2) return valor;
  return ratear(valor, pacote.pesos)[pacote.indice];
}

export function calcularEsperado(
  amostra: AmostraVenda,
  categorias: CategoriaGabarito[],
  aliquota: number,
  pacote: PacoteDoGabarito | null = null
): EsperadoVenda {
  const { gravada } = amostra;
  const linha = analisarVenda(amostra);
  const lidos = lerCustosEnvio(amostra.custos);
  const custos = {
    ...lidos,
    comprador: parteDoPacote(lidos.comprador, pacote),
    vendedor: parteDoPacote(lidos.vendedor, pacote),
  };
  const subsidioDoEnvio = linha.subsidioMl;
  const valida = STATUS_VALIDOS.has(gravada.status);
  const observacoes: string[] = [];

  const bruto = gravada.itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0);
  const faturamento = valida ? bruto - Math.min(gravada.valorEstornado, bruto) : 0;

  const tarifas: Record<string, number> = {};
  const cobrancasExtras: Record<string, number> = {};
  const cobrancasLidas = lerCobrancas(amostra.pagamento);
  for (const c of cobrancasLidas) {
    if (c.de !== "collector") continue;
    const classe = classificarComoHoje(c);
    if (classe === "RETENCAO" || classe === "FRETE") continue;
    if (ehTarifaDaVenda(c.nome)) tarifas[c.nome] = (tarifas[c.nome] ?? 0) + c.valor;
  }
  for (const c of descartadasLiquidasDoVendedor(cobrancasLidas)) {
    if (!ehTarifaDaVenda(c.nome)) cobrancasExtras[c.nome] = (cobrancasExtras[c.nome] ?? 0) + c.valor;
  }
  if (!amostra.pagamento) observacoes.push("sem pagamento do Mercado Pago: tarifa pelo sale_fee do pedido");
  const tarifaTotal = amostra.pagamento
    ? Object.values(tarifas).reduce((s, v) => s + v, 0)
    : valida
      ? gravada.tarifaVenda
      : 0;
  const extras = Object.values(cobrancasExtras).reduce((s, v) => s + v, 0);

  const freteComprador = custos.comprador;
  const freteVendedor = custos.vendedor;
  if (freteVendedor == null) observacoes.push("sem custos do envio: frete do vendedor desconhecido");
  if (!custos.vendedorIdentificado && freteVendedor != null) observacoes.push("remetente sem user_id do vendedor: usado o primeiro");
  if (linha.logistica === "FLEX") observacoes.push("Flex: o custo da entrega própria não aparece no envio do Mercado Livre");

  const base = valida ? faturamento + (freteComprador ?? 0) : 0;
  const imposto = Math.round(base * aliquota);
  const custo = valida
    ? gravada.itens.some((i) => i.custoUnitario == null)
      ? null
      : gravada.itens.reduce((s, i) => s + (i.custoUnitario ?? 0) * i.quantidade, 0)
    : 0;
  if (custo == null) observacoes.push("item sem custo gravado");
  const ads = valida ? gravada.adsAtribuido : 0;

  const freteCusto = valida ? freteVendedor : freteVendedor ?? 0;
  const margemContribuicao =
    freteCusto == null || custo == null
      ? null
      : faturamento - imposto - tarifaTotal - freteCusto - extras - custo - ads;
  if (!valida) observacoes.push("venda cancelada: margem é o que ficou cobrado do vendedor; conferir");

  return {
    pedido: gravada.pedidoExternoId,
    categorias,
    status: gravada.status,
    faturamento,
    freteComprador,
    freteVendedor,
    subsidioMl: valida ? parteDoPacote(subsidioDoEnvio, pacote) : 0,
    tarifas,
    tarifaTotal,
    cobrancasExtras,
    imposto: { aliquota, base, valor: imposto },
    custo,
    ads,
    margemContribuicao,
    totalNota: valida ? faturamento + (freteComprador ?? 0) : 0,
    observacoes,
  };
}
