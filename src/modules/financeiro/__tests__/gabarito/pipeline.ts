import fs from "node:fs";
import path from "node:path";
import { OrigemFreteComprador, StatusVendaCanal } from "@prisma/client";
import type { MLOrder } from "@/types/mercadolivre";
import { mapearCustoEnvio, mapearPedido } from "../../canais/mercadoLivre/mapeador";
import { mapearPagamento, type PagamentoBruto } from "../../canais/mercadoLivre/mapeadorPagamento";
import { decomporFrete } from "../../dominio/frete";
import { ratear } from "../../dominio/dinheiro";
import { calcularVenda, type ConfigRelatorio, type VendaParaCalculo } from "../../relatorios/motor";
import type { EsperadoVenda, PacoteDoGabarito } from "../../diagnostico/ciclo19/gabarito";
import type { VendaGravada } from "../../diagnostico/ciclo19/analise";

export const PASTA_VENDAS = path.join(__dirname, "vendas");

export interface VendaDoGabarito {
  chave: string;
  pedido: Record<string, unknown>;
  pagamento: Record<string, unknown> | null;
  custosEnvio: Record<string, unknown> | null;
  gravada: VendaGravada;
  contexto: { aliquota: number; pacote: PacoteDoGabarito | null };
  esperado: EsperadoVenda;
}

export function lerVendasDoGabarito(): VendaDoGabarito[] {
  if (!fs.existsSync(PASTA_VENDAS)) return [];
  return fs
    .readdirSync(PASTA_VENDAS)
    .filter((nome) => nome.endsWith(".json") && !nome.endsWith(".esperado.json"))
    .sort()
    .map((nome) => {
      const chave = nome.replace(/\.json$/, "");
      const bruto = JSON.parse(fs.readFileSync(path.join(PASTA_VENDAS, nome), "utf8"));
      const esperado = JSON.parse(fs.readFileSync(path.join(PASTA_VENDAS, `${chave}.esperado.json`), "utf8"));
      return { chave, ...bruto, esperado };
    });
}

function parte(valor: number, pacote: PacoteDoGabarito | null): number {
  if (!pacote || pacote.pesos.length < 2) return valor;
  return ratear(valor, pacote.pesos)[pacote.indice];
}

export interface ResultadoDoPipeline {
  faturamento: number;
  freteComprador: number;
  freteVendedor: number | null;
  subsidioMl: number;
  tarifaTotal: number;
  outrasTarifas: number;
  imposto: number;
  custo: number;
  ads: number;
  margemContribuicao: number;
  totalNota: number;
}

export function rodarPipeline(venda: VendaDoGabarito, config: ConfigRelatorio): ResultadoDoPipeline {
  const normalizado = mapearPedido(venda.pedido as unknown as MLOrder, null);
  const status = (normalizado?.status ?? venda.gravada.status) as StatusVendaCanal;
  const pagamento = venda.pagamento ? mapearPagamento(venda.pagamento as PagamentoBruto) : null;
  const custos = venda.custosEnvio ? mapearCustoEnvio(venda.custosEnvio) : null;
  const frete = decomporFrete(
    custos
      ? {
          bruto: custos.bruto ?? null,
          comprador: custos.comprador ?? null,
          vendedor: custos.valor,
          vendedorIdentificado: custos.vendedorIdentificado ?? false,
        }
      : null,
    pagamento ? { freteVendedor: pagamento.freteVendedor, freteCompradorNoPagamento: pagamento.freteCompradorNoPagamento } : null,
    {
      freteComprador: normalizado?.freteComprador ?? 0,
      freteCompradorOrigem: normalizado?.freteCompradorOrigem ?? OrigemFreteComprador.DESCONHECIDO,
    }
  );
  const pacote = venda.contexto.pacote;
  const itens = venda.gravada.itens;
  const faturamentoBruto = itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0);
  const cmv = itens.some((i) => i.custoUnitario == null)
    ? null
    : itens.reduce((s, i) => s + (i.custoUnitario ?? 0) * i.quantidade, 0);

  const paraCalculo: VendaParaCalculo = {
    id: venda.chave,
    pedidoExternoId: venda.gravada.pedidoExternoId,
    dataVenda: new Date(venda.gravada.dataVenda),
    status,
    logistica: venda.gravada.logistica,
    faturamentoBruto,
    valorEstornado: normalizado?.valorEstornado ?? venda.gravada.valorEstornado,
    descontoVendedor: 0,
    tarifaVenda: pagamento?.tarifaVenda ?? venda.gravada.tarifaVenda,
    outrasTarifasMl: pagamento?.outrasTarifas ?? 0,
    freteVendedor: frete.vendedorPagou == null ? null : parte(frete.vendedorPagou, pacote),
    freteComprador: parte(frete.compradorPagou ?? 0, pacote),
    freteOrigemComprador: frete.origemComprador,
    subsidioFreteMl: parte(frete.subsidioMl, pacote),
    adsAtribuido: venda.gravada.adsAtribuido,
    cmv,
    outrosCustos: 0,
    valorLiquidoReceber: null,
    retencaoDividas: 0,
    dataLiberacao: null,
    enriquecidoEm: new Date(venda.gravada.dataVenda),
    freteOrigem: "CUSTO_ENVIO_CANAL",
    faltando: [],
    itens: itens.map((i) => ({
      produtoId: i.produtoId,
      quantidade: i.quantidade,
      precoUnitario: i.precoUnitario,
      custoUnitario: i.custoUnitario,
      descontoCusteadoMl: 0,
    })),
  };
  const r = calcularVenda(paraCalculo, config);
  return {
    faturamento: r.faturamento,
    freteComprador: r.freteComprador,
    freteVendedor: paraCalculo.freteVendedor,
    subsidioMl: r.subsidioFreteMl,
    tarifaTotal: r.tarifa - r.outrasTarifas,
    outrasTarifas: r.outrasTarifas,
    imposto: r.imposto,
    custo: r.cmv,
    ads: r.valida ? r.ads : 0,
    margemContribuicao: r.margemContribuicao,
    totalNota: r.valida ? r.faturamento + r.freteComprador : 0,
  };
}
