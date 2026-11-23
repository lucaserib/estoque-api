import { RateioCustoFixo } from "@prisma/client";
import { ratear } from "./dinheiro";

export interface ItemVendaEntrada {
  produtoId: string | null;
  quantidade: number;
  precoUnitario: number;
  tarifaTotal: number | null;
  descontoVendedorTotal: number;
  custoUnitario: number | null;
}

export interface VendaEntrada {
  freteTotal: number | null;
  adsAtribuido: number;
  outrasTarifas?: number;
}

export interface ContextoCalculoVenda {
  aliquotaImposto: number;
}

export interface ItemVendaResultado {
  produtoId: string | null;
  quantidade: number;
  faturamentoBruto: number;
  descontoVendedor: number;
  imposto: number;
  tarifa: number | null;
  outrasTarifas: number;
  freteRateado: number | null;
  adsRateado: number;
  cmv: number | null;
  margemContribuicao: number | null;
  completo: boolean;
  faltando: string[];
}

export interface ResultadoVenda {
  faturamentoBruto: number;
  descontoVendedor: number;
  imposto: number;
  tarifa: number | null;
  outrasTarifas: number;
  freteVendedor: number | null;
  adsAtribuido: number;
  cmv: number | null;
  margemContribuicao: number | null;
  completo: boolean;
  faltando: string[];
  itens: ItemVendaResultado[];
}

export function ratearCustoVendaPorItem(
  totalCentavos: number,
  itens: Array<{ precoUnitario: number; quantidade: number }>
): number[] {
  const pesos = itens.map((item) => item.precoUnitario * item.quantidade);
  return ratear(totalCentavos, pesos);
}

export interface ComponentesMargem {
  faturamentoBruto: number;
  descontoVendedor: number;
  imposto: number;
  tarifa: number;
  frete: number;
  ads: number;
  cmv: number;
}

export function calcularMargemContribuicao(componentes: ComponentesMargem): number {
  return (
    componentes.faturamentoBruto -
    componentes.imposto -
    componentes.tarifa -
    componentes.frete -
    componentes.ads -
    componentes.cmv
  );
}

export function calcularPontoEquilibrio(
  despesasFixas: number,
  margemContribuicaoPercentual: number
): number | null {
  if (margemContribuicaoPercentual <= 0) return null;
  return Math.round(despesasFixas / margemContribuicaoPercentual);
}

export interface ProdutoParaRateioCustoFixo {
  produtoId: string;
  faturamento: number;
  unidadesVendidas: number;
}

export function ratearCustoFixoPorProduto(
  despesasFixasTotais: number,
  produtos: ProdutoParaRateioCustoFixo[],
  metodo: RateioCustoFixo
): Record<string, number> {
  if (produtos.length === 0) return {};

  if (metodo === "NENHUM") {
    return Object.fromEntries(produtos.map((p) => [p.produtoId, 0]));
  }

  const pesos =
    metodo === "UNIDADE"
      ? produtos.map((p) => p.unidadesVendidas)
      : produtos.map((p) => p.faturamento);

  const partes = ratear(despesasFixasTotais, pesos);
  return Object.fromEntries(produtos.map((p, i) => [p.produtoId, partes[i]]));
}

function calcularItem(
  item: ItemVendaEntrada,
  contexto: ContextoCalculoVenda,
  freteRateado: number | null,
  adsRateado: number,
  outrasTarifasRateadas: number
): ItemVendaResultado {
  const faturamentoBruto = item.precoUnitario * item.quantidade;
  const descontoVendedor = item.descontoVendedorTotal;
  const imposto = Math.round(faturamentoBruto * contexto.aliquotaImposto);
  const cmv = item.custoUnitario == null ? null : item.custoUnitario * item.quantidade;
  const tarifa = item.tarifaTotal;

  const faltando: string[] = [];
  if (item.tarifaTotal == null) faltando.push("SEM_TARIFA");
  if (freteRateado == null) faltando.push("SEM_FRETE");
  if (cmv == null) faltando.push("SEM_CUSTO");

  const completo = faltando.length === 0;
  const margemContribuicao = completo
    ? calcularMargemContribuicao({
        faturamentoBruto,
        descontoVendedor,
        imposto,
        tarifa: (tarifa as number) + outrasTarifasRateadas,
        frete: freteRateado as number,
        ads: adsRateado,
        cmv: cmv as number,
      })
    : null;

  return {
    produtoId: item.produtoId,
    quantidade: item.quantidade,
    faturamentoBruto,
    descontoVendedor,
    imposto,
    tarifa,
    outrasTarifas: outrasTarifasRateadas,
    freteRateado,
    adsRateado,
    cmv,
    margemContribuicao,
    completo,
    faltando,
  };
}

export function calcularResultadoVenda(
  venda: VendaEntrada,
  itens: ItemVendaEntrada[],
  contexto: ContextoCalculoVenda
): ResultadoVenda {
  const freteRateadoPorItem =
    venda.freteTotal == null
      ? itens.map(() => null)
      : ratearCustoVendaPorItem(venda.freteTotal, itens);
  const adsRateadoPorItem = ratearCustoVendaPorItem(venda.adsAtribuido, itens);
  const outrasTarifasPorItem = ratearCustoVendaPorItem(venda.outrasTarifas ?? 0, itens);

  const itensResultado = itens.map((item, i) =>
    calcularItem(item, contexto, freteRateadoPorItem[i], adsRateadoPorItem[i], outrasTarifasPorItem[i])
  );

  const completo = itensResultado.every((i) => i.completo);
  const faltando = [...new Set(itensResultado.flatMap((i) => i.faltando))];

  const algumTarifaFaltando = itensResultado.some((i) => i.tarifa == null);
  const algumCustoFaltando = itensResultado.some((i) => i.cmv == null);

  return {
    faturamentoBruto: itensResultado.reduce((s, i) => s + i.faturamentoBruto, 0),
    descontoVendedor: itensResultado.reduce((s, i) => s + i.descontoVendedor, 0),
    imposto: itensResultado.reduce((s, i) => s + i.imposto, 0),
    tarifa: algumTarifaFaltando
      ? null
      : itensResultado.reduce((s, i) => s + (i.tarifa as number), 0),
    outrasTarifas: venda.outrasTarifas ?? 0,
    freteVendedor: venda.freteTotal,
    adsAtribuido: venda.adsAtribuido,
    cmv: algumCustoFaltando
      ? null
      : itensResultado.reduce((s, i) => s + (i.cmv as number), 0),
    margemContribuicao: completo
      ? itensResultado.reduce((s, i) => s + (i.margemContribuicao as number), 0)
      : null,
    completo,
    faltando,
    itens: itensResultado,
  };
}
