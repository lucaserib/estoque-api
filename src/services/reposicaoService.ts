import { CanalVenda, StatusVendaCanal } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularEstadosDaConta, estaVivo, type EstadoProduto } from "@/modules/catalogo/cicloDeVida";
import {
  calcularPrazosDaConta,
  chegadaDoEnvio,
  PRAZOS_PADRAO,
  projetarSaldo,
  type Chegada,
  type DataLimite,
  type ProdutoParaPrazo,
} from "@/modules/reposicao/dominio/dataLimite";
import { diaDe, maiorDia, somarDias, type Dia } from "@/modules/reposicao/dominio/dias";
import { prazosEfetivos } from "@/modules/reposicao/dominio/prazosDaLoja";

export interface ConfigReposicao {
  avgDeliveryDays: number;
  fullReleaseDays: number;
  safetyStock: number;
  minCoverageDays: number;
  analysisPeriodDays: number;
}

export interface FornecedorPrincipalInfo {
  fornecedorId: string;
  fornecedorNome: string;
  prazoEntregaDias: number | null;
  quantidadeMinima: number | null;
  multiplicador: number;
}

export interface DadosProdutoReposicao {
  produtoId: string;
  nome: string;
  sku: string;
  custoMedio: number | null;
  vendas30Dias: number;
  vendasPeriodoAnteriorDias: number;
  estoqueLocal: number;
  estoqueFullDisponivel: number;
  estoqueFullEmTransito: number;
  estoqueFullIndisponivel: number;
  pedidosEmAbertoUnidades: number;
  temAnuncioFull: boolean;
  fornecedorPrincipal: FornecedorPrincipalInfo | null;
  config: ConfigReposicao;
  estoqueEmKitsUnidades?: number;
  ehKit?: boolean;
  hoje?: Dia;
  chegadas?: Chegada[];
  vendaDiaFull?: number;
  vendaDiaGalpao?: number;
  coberturaFullDias?: number;
  prazo?: DataLimite | null;
  entradaDoPrazo?: ProdutoParaPrazo | null;
  contaMlId?: string | null;
  inventoryIds?: string[];
}

export interface SugestaoReposicao {
  produtoId: string;
  nome: string;
  sku: string;
  custoMedio: number | null;
  estoqueLocal: number;
  estoqueFullDisponivel: number;
  estoqueFullEmTransito: number;
  estoqueFullIndisponivel: number;
  pedidosEmAbertoUnidades: number;
  estoqueEmKitsUnidades: number;
  temAnuncioFull: boolean;
  ehKit: boolean;
  demandaDiaria: number;
  leadTimeDias: number;
  estoqueDisponivel: number;
  pontoPedido: number;
  coberturaDias: number | null;
  coberturaDiasLocal: number | null;
  coberturaDiasFull: number | null;
  dataRupturaPrevista: string | null;
  quantidadeSugeridaCompraUnidades: number;
  quantidadeSugeridaCompraCaixas: number;
  quantidadeSugeridaEnvioFull: number;
  custoTotalCompra: number | null;
  custoIndefinido: boolean;
  fornecedorPrincipalId: string | null;
  fornecedorPrincipalNome: string | null;
  status: "ok" | "atencao" | "critico";
  estadoCiclo?: EstadoProduto;
  vendaDiaFull?: number;
  vendaDiaGalpao?: number;
  prazo?: DataLimite | null;
  entradaDoPrazo?: ProdutoParaPrazo | null;
  contaMlId?: string | null;
  inventoryIds?: string[];
}

export function demandaDiariaDe(vendas30Dias: number, vendasPeriodoAnteriorDias: number, analysisPeriodDays: number): number {
  const diasRestante = analysisPeriodDays - 30;
  return diasRestante <= 0 ? vendas30Dias / 30 : (vendas30Dias / 30) * 0.7 + (vendasPeriodoAnteriorDias / diasRestante) * 0.3;
}

export function calcularSugestaoReposicao(
  dados: DadosProdutoReposicao
): SugestaoReposicao {
  const demandaDiaria = demandaDiariaDe(dados.vendas30Dias, dados.vendasPeriodoAnteriorDias, dados.config.analysisPeriodDays);

  const leadTimeBase =
    dados.fornecedorPrincipal?.prazoEntregaDias ?? dados.config.avgDeliveryDays;
  const leadTimeDias =
    leadTimeBase + (dados.temAnuncioFull ? dados.config.fullReleaseDays : 0);

  const estoqueEmKitsUnidades = dados.estoqueEmKitsUnidades ?? 0;
  const estoqueDisponivel =
    dados.estoqueLocal +
    dados.estoqueFullDisponivel +
    dados.estoqueFullEmTransito +
    dados.pedidosEmAbertoUnidades +
    estoqueEmKitsUnidades;

  const pontoPedido = demandaDiaria * leadTimeDias + dados.config.safetyStock;
  const coberturaAlvo =
    demandaDiaria * dados.config.minCoverageDays + dados.config.safetyStock;
  const coberturaDias =
    demandaDiaria > 0 ? estoqueDisponivel / demandaDiaria : null;
  const coberturaDiasLocal =
    demandaDiaria > 0 ? dados.estoqueLocal / demandaDiaria : null;
  const vendaDiaFull = dados.vendaDiaFull ?? demandaDiaria;
  const estoqueNoFull = dados.estoqueFullDisponivel + dados.estoqueFullEmTransito;
  const coberturaDiasFull = vendaDiaFull > 0 && dados.temAnuncioFull ? estoqueNoFull / vendaDiaFull : null;
  const dataRupturaPrevista =
    dados.hoje && demandaDiaria > 0
      ? projetarSaldo({
          hoje: dados.hoje,
          saldo: dados.estoqueLocal + estoqueNoFull + estoqueEmKitsUnidades,
          vendaDia: demandaDiaria,
          chegadas: dados.chegadas ?? [],
        }).ruptura
      : null;

  const compraDoPrazo = dados.prazo?.compra ?? null;
  const compraNoPrazo = compraDoPrazo !== null && compraDoPrazo.confianca === "FIRME" && compraDoPrazo.situacao !== "EM_DIA";
  let quantidadeSugeridaCompraUnidades = 0;
  if (!dados.ehKit && (estoqueDisponivel <= pontoPedido || compraNoPrazo)) {
    quantidadeSugeridaCompraUnidades = Math.max(
      0,
      Math.ceil(coberturaAlvo - estoqueDisponivel),
      compraNoPrazo ? compraDoPrazo.unidadesEmFalta : 0
    );

    const fornecedor = dados.fornecedorPrincipal;
    if (fornecedor) {
      if (fornecedor.quantidadeMinima) {
        quantidadeSugeridaCompraUnidades = Math.max(
          quantidadeSugeridaCompraUnidades,
          fornecedor.quantidadeMinima
        );
      }
      if (fornecedor.multiplicador > 1 && quantidadeSugeridaCompraUnidades > 0) {
        quantidadeSugeridaCompraUnidades =
          Math.ceil(quantidadeSugeridaCompraUnidades / fornecedor.multiplicador) *
          fornecedor.multiplicador;
      }
    }
  }

  let quantidadeSugeridaEnvioFull = 0;
  if (dados.prazo !== undefined) {
    quantidadeSugeridaEnvioFull = dados.prazo?.envio?.quantidade ?? 0;
  } else if (dados.temAnuncioFull) {
    const coberturaAlvoFull = vendaDiaFull * (dados.coberturaFullDias ?? PRAZOS_PADRAO.coberturaFullDias);
    const faltaNoFull = Math.max(0, Math.ceil(coberturaAlvoFull - estoqueNoFull));
    const sobraLocal = Math.max(0, dados.estoqueLocal - dados.config.safetyStock);
    quantidadeSugeridaEnvioFull = Math.min(faltaNoFull, sobraLocal);
  }

  const custoIndefinido = dados.custoMedio == null;
  const custoTotalCompra = custoIndefinido
    ? null
    : quantidadeSugeridaCompraUnidades * (dados.custoMedio as number);

  const multiplicadorFinal = dados.fornecedorPrincipal?.multiplicador ?? 1;
  const quantidadeSugeridaCompraCaixas =
    multiplicadorFinal > 0
      ? Math.round(quantidadeSugeridaCompraUnidades / multiplicadorFinal)
      : quantidadeSugeridaCompraUnidades;

  let status: SugestaoReposicao["status"] = "ok";
  if (estoqueDisponivel <= 0) {
    status = "critico";
  } else if (estoqueDisponivel <= pontoPedido || (compraNoPrazo && quantidadeSugeridaCompraUnidades > 0)) {
    status = "atencao";
  }

  return {
    produtoId: dados.produtoId,
    nome: dados.nome,
    sku: dados.sku,
    custoMedio: dados.custoMedio,
    estoqueLocal: dados.estoqueLocal,
    estoqueFullDisponivel: dados.estoqueFullDisponivel,
    estoqueFullEmTransito: dados.estoqueFullEmTransito,
    estoqueFullIndisponivel: dados.estoqueFullIndisponivel,
    pedidosEmAbertoUnidades: dados.pedidosEmAbertoUnidades,
    estoqueEmKitsUnidades,
    temAnuncioFull: dados.temAnuncioFull,
    ehKit: dados.ehKit ?? false,
    demandaDiaria,
    leadTimeDias,
    estoqueDisponivel,
    pontoPedido,
    coberturaDias,
    coberturaDiasLocal,
    coberturaDiasFull,
    dataRupturaPrevista,
    quantidadeSugeridaCompraUnidades,
    quantidadeSugeridaCompraCaixas,
    quantidadeSugeridaEnvioFull,
    custoTotalCompra,
    custoIndefinido,
    fornecedorPrincipalId: dados.fornecedorPrincipal?.fornecedorId ?? null,
    fornecedorPrincipalNome: dados.fornecedorPrincipal?.fornecedorNome ?? null,
    status,
    vendaDiaFull: dados.temAnuncioFull ? vendaDiaFull : 0,
    vendaDiaGalpao: dados.vendaDiaGalpao ?? (dados.temAnuncioFull ? 0 : demandaDiaria),
    prazo: dados.prazo ?? null,
    entradaDoPrazo: dados.entradaDoPrazo ?? null,
    contaMlId: dados.contaMlId ?? null,
    inventoryIds: dados.inventoryIds ?? [],
  };
}

export interface VendasPorProduto {
  v30: number;
  v90: number;
}

export function explodirDemandaKits(
  vendasPorProduto: Map<string, VendasPorProduto>,
  componentesPorKit: Map<string, Array<{ produtoId: string; quantidade: number }>>
): Map<string, VendasPorProduto> {
  const resultado = new Map<string, VendasPorProduto>();
  for (const [produtoId, vendas] of vendasPorProduto) {
    resultado.set(produtoId, { ...vendas });
  }

  for (const [kitId, vendasKit] of vendasPorProduto) {
    const componentes = componentesPorKit.get(kitId);
    if (!componentes) continue;

    for (const componente of componentes) {
      const atual = resultado.get(componente.produtoId) ?? { v30: 0, v90: 0 };
      resultado.set(componente.produtoId, {
        v30: atual.v30 + vendasKit.v30 * componente.quantidade,
        v90: atual.v90 + vendasKit.v90 * componente.quantidade,
      });
    }
  }

  return resultado;
}

const NOVENTA_DIAS_MS = 90 * 24 * 60 * 60 * 1000;
const TRINTA_DIAS_MS = 30 * 24 * 60 * 60 * 1000;
const STATUS_VENDA_VALIDOS: StatusVendaCanal[] = [
  StatusVendaCanal.PAGA,
  StatusVendaCanal.DEVOLVIDA_PARCIAL,
  StatusVendaCanal.EM_MEDIACAO,
];

function vendasNoPeriodoAnterior(v90: number, analysisPeriodDays: number): number {
  if (analysisPeriodDays <= 30) return 0;
  const diasRestante = analysisPeriodDays - 30;
  return Math.round(v90 * (diasRestante / 60));
}

export interface ReposicaoContaResultado {
  sugestoes: SugestaoReposicao[];
  parcial: boolean;
}

const SITUACOES_DE_ENVIO_A_CAMINHO = ["AGENDADO", "A_CAMINHO", "RECEBENDO"] as const;

interface VendasPorLado {
  full: VendasPorProduto;
  galpao: VendasPorProduto;
}

function somarVenda(mapa: Map<string, VendasPorLado>, produtoId: string, lado: keyof VendasPorLado, recente: boolean, quantidade: number): void {
  const atual = mapa.get(produtoId) ?? { full: { v30: 0, v90: 0 }, galpao: { v30: 0, v90: 0 } };
  if (recente) atual[lado].v30 += quantidade;
  else atual[lado].v90 += quantidade;
  mapa.set(produtoId, atual);
}

export async function calcularReposicaoConta(
  userId: string,
  agora: Date = new Date()
): Promise<ReposicaoContaResultado> {
  const hoje = diaDe(agora);
  const haNoventaDias = new Date(agora.getTime() - NOVENTA_DIAS_MS);
  const haTrintaDias = new Date(agora.getTime() - TRINTA_DIAS_MS);

  const estadosPromessa = calcularEstadosDaConta(userId, agora).catch(() => null);
  const [produtos, configs, pedidosAbertos, configGeral, saidas, itensVendidos, enviosACaminho] =
    await Promise.all([
      prisma.produto.findMany({
        where: { userId, ativo: true },
        select: {
          id: true,
          nome: true,
          sku: true,
          custoMedio: true,
          isKit: true,
          estoques: {
            where: { armazem: { tipo: "LOCAL" } },
            select: { quantidade: true },
          },
          fornecedores: {
            where: { principal: true },
            select: {
              fornecedorId: true,
              prazoEntregaDias: true,
              quantidadeMinima: true,
              multiplicador: true,
              fornecedor: { select: { nome: true } },
            },
          },
          ProdutoMercadoLivre: {
            orderBy: { mlItemId: "asc" },
            select: {
              mlItemId: true,
              mlStatus: true,
              mlLogisticType: true,
              mlInventoryId: true,
              mercadoLivreAccountId: true,
              mlFullDisponivel: true,
              mlFullEmTransito: true,
              mlFullIndisponivel: true,
            },
          },
          componentes: { select: { produtoId: true, quantidade: true } },
        },
      }),
      prisma.stockReplenishmentConfig.findMany({ where: { userId } }),
      prisma.pedidoProduto.findMany({
        where: { pedido: { userId, status: "pendente" } },
        select: { produtoId: true, quantidade: true, multiplicador: true, pedido: { select: { dataPrevista: true } } },
      }),
      prisma.configuracaoGeral.findUnique({ where: { userId } }),
      prisma.detalhesSaida.findMany({
        where: { saida: { userId, data: { gte: haNoventaDias } } },
        select: {
          produtoId: true,
          quantidade: true,
          saida: { select: { data: true } },
        },
      }),
      prisma.vendaCanalItem.findMany({
        where: {
          produtoId: { not: null },
          venda: {
            userId,
            canal: CanalVenda.MERCADO_LIVRE,
            status: { in: STATUS_VENDA_VALIDOS },
            dataVenda: { gte: haNoventaDias, lte: agora },
          },
        },
        select: {
          produtoId: true,
          quantidade: true,
          precoUnitario: true,
          venda: { select: { dataVenda: true, logistica: true } },
        },
      }),
      prisma.envioFull.findMany({
        where: { contaId: userId, situacao: { in: [...SITUACOES_DE_ENVIO_A_CAMINHO] } },
        select: { dataAgendada: true, dataDespacho: true, itens: { select: { produtoId: true, quantidadePlanejada: true, quantidadeRecebida: true } } },
      }),
    ]);

  const prazosDaLoja = prazosEfetivos(configGeral);
  const configPorProduto = new Map(configs.map((c) => [c.produtoId, c]));

  const pedidosAbertosPorProduto = new Map<string, number>();
  for (const pp of pedidosAbertos) {
    pedidosAbertosPorProduto.set(
      pp.produtoId,
      (pedidosAbertosPorProduto.get(pp.produtoId) ?? 0) +
        pp.quantidade * pp.multiplicador
    );
  }

  const vendasPorProduto = new Map<string, VendasPorProduto>();
  const vendasPorLado = new Map<string, VendasPorLado>();
  const precoPorProduto = new Map<string, { valor: number; unidades: number }>();

  for (const item of itensVendidos) {
    const produtoId = item.produtoId as string;
    const recente = item.venda.dataVenda >= haTrintaDias;
    const atual = vendasPorProduto.get(produtoId) ?? { v30: 0, v90: 0 };
    if (recente) atual.v30 += item.quantidade;
    else atual.v90 += item.quantidade;
    vendasPorProduto.set(produtoId, atual);
    somarVenda(vendasPorLado, produtoId, item.venda.logistica === "fulfillment" ? "full" : "galpao", recente, item.quantidade);
    if (recente && item.quantidade > 0) {
      const preco = precoPorProduto.get(produtoId) ?? { valor: 0, unidades: 0 };
      preco.valor += item.precoUnitario * item.quantidade;
      preco.unidades += item.quantidade;
      precoPorProduto.set(produtoId, preco);
    }
  }

  for (const detalhe of saidas) {
    const recente = detalhe.saida.data >= haTrintaDias;
    const atual = vendasPorProduto.get(detalhe.produtoId) ?? { v30: 0, v90: 0 };
    if (recente) atual.v30 += detalhe.quantidade;
    else atual.v90 += detalhe.quantidade;
    vendasPorProduto.set(detalhe.produtoId, atual);
    somarVenda(vendasPorLado, detalhe.produtoId, "galpao", recente, detalhe.quantidade);
  }

  const componentesPorKit = new Map(
    produtos
      .filter((p) => p.isKit)
      .map((p) => [
        p.id,
        p.componentes.map((c) => ({
          produtoId: c.produtoId,
          quantidade: c.quantidade,
        })),
      ])
  );

  const demandaExplodida = explodirDemandaKits(
    vendasPorProduto,
    componentesPorKit
  );
  const galpaoExplodido = explodirDemandaKits(
    new Map([...vendasPorLado].map(([produtoId, lados]) => [produtoId, lados.galpao])),
    componentesPorKit
  );

  const fullPorProduto = new Map<string, { disponivel: number; emTransito: number; indisponivel: number; contaMlId: string; inventoryIds: string[] }>();
  for (const produto of produtos) {
    const anunciosFull = produto.ProdutoMercadoLivre.filter(
      (p) => p.mlLogisticType === "fulfillment" && p.mlStatus === "active"
    );
    if (anunciosFull.length === 0) continue;
    const porEstoque = new Map<string, (typeof anunciosFull)[number]>();
    for (const anuncio of anunciosFull) {
      const chave = anuncio.mlInventoryId ?? `anuncio:${anuncio.mlItemId}`;
      if (!porEstoque.has(chave)) porEstoque.set(chave, anuncio);
    }
    const unicos = [...porEstoque.values()];
    fullPorProduto.set(produto.id, {
      disponivel: unicos.reduce((s, a) => s + (a.mlFullDisponivel ?? 0), 0),
      emTransito: unicos.reduce((s, a) => s + (a.mlFullEmTransito ?? 0), 0),
      indisponivel: unicos.reduce((s, a) => s + (a.mlFullIndisponivel ?? 0), 0),
      contaMlId: anunciosFull[0].mercadoLivreAccountId,
      inventoryIds: unicos.flatMap((a) => (a.mlInventoryId ? [a.mlInventoryId] : [])),
    });
  }

  const estoqueLocalPorProduto = new Map(
    produtos.map((p) => [p.id, p.estoques.reduce((sum, e) => sum + e.quantidade, 0)])
  );

  const unidadesEmKitsPorComponente = new Map<string, number>();
  for (const [kitId, componentes] of componentesPorKit) {
    const full = fullPorProduto.get(kitId);
    if (!full) continue;
    const kitsNoFull = full.disponivel + full.emTransito;
    if (kitsNoFull <= 0) continue;
    for (const componente of componentes) {
      unidadesEmKitsPorComponente.set(
        componente.produtoId,
        (unidadesEmKitsPorComponente.get(componente.produtoId) ?? 0) + kitsNoFull * componente.quantidade
      );
    }
  }

  const estados = await estadosPromessa;
  const vivo = (produtoId: string) => {
    const estado = estados?.get(produtoId)?.estado;
    return !estado || estaVivo(estado);
  };

  const configDe = (produtoId: string) => {
    const config = configPorProduto.get(produtoId);
    return {
      avgDeliveryDays: config?.avgDeliveryDays ?? configGeral?.avgDeliveryDaysPadrao ?? 7,
      fullReleaseDays: config?.fullReleaseDays ?? 3,
      safetyStock: config?.safetyStock ?? 10,
      minCoverageDays: config?.minCoverageDays ?? 30,
      analysisPeriodDays: config?.analysisPeriodDays ?? 90,
    };
  };
  const prazoFornecedorPorProduto = new Map(
    produtos.map((p) => [p.id, p.fornecedores[0]?.prazoEntregaDias ?? configDe(p.id).avgDeliveryDays])
  );

  const chegadasGalpao = new Map<string, Chegada[]>();
  for (const pp of pedidosAbertos) {
    const previsto = pp.pedido.dataPrevista ? diaDe(pp.pedido.dataPrevista) : somarDias(hoje, prazoFornecedorPorProduto.get(pp.produtoId) ?? 7);
    const lista = chegadasGalpao.get(pp.produtoId) ?? [];
    lista.push({ dia: maiorDia(previsto, hoje), unidades: pp.quantidade * pp.multiplicador });
    chegadasGalpao.set(pp.produtoId, lista);
  }

  const chegadasFull = new Map<string, Chegada[]>();
  for (const envio of enviosACaminho) {
    const chegada = chegadaDoEnvio(prazosDaLoja, envio);
    if (!chegada) continue;
    for (const item of envio.itens) {
      const unidades = item.quantidadePlanejada - item.quantidadeRecebida;
      if (unidades <= 0) continue;
      const lista = chegadasFull.get(item.produtoId) ?? [];
      lista.push({ dia: maiorDia(chegada, hoje), unidades });
      chegadasFull.set(item.produtoId, lista);
    }
  }

  const vendaDoLado = (vendas: VendasPorProduto | undefined, analysisPeriodDays: number) =>
    vendas ? demandaDiariaDe(vendas.v30, vendasNoPeriodoAnterior(vendas.v90, analysisPeriodDays), analysisPeriodDays) : 0;

  const produtosParaPrazo: ProdutoParaPrazo[] = produtos
    .filter((produto) => vivo(produto.id))
    .map((produto) => {
      const config = configDe(produto.id);
      const full = fullPorProduto.get(produto.id);
      const vendasFull = vendasPorLado.get(produto.id)?.full;
      const vendasGalpao = galpaoExplodido.get(produto.id);
      const preco = precoPorProduto.get(produto.id);
      return {
        produtoId: produto.id,
        ehKit: produto.isKit,
        componentes: produto.isKit ? componentesPorKit.get(produto.id) ?? [] : [],
        temFull: !!full,
        saldoFull: full ? full.disponivel + full.emTransito : 0,
        saldoGalpao: estoqueLocalPorProduto.get(produto.id) ?? 0,
        vendaDiaFull: vendaDoLado(vendasFull, config.analysisPeriodDays),
        vendaDiaGalpao: vendaDoLado(vendasGalpao, config.analysisPeriodDays),
        vendidas30Full: vendasFull?.v30 ?? 0,
        vendidas30Galpao: vendasGalpao?.v30 ?? 0,
        chegadasFull: chegadasFull.get(produto.id) ?? [],
        chegadasGalpao: chegadasGalpao.get(produto.id) ?? [],
        prazoFornecedorDias: prazoFornecedorPorProduto.get(produto.id) ?? config.avgDeliveryDays,
        estoqueSeguranca: config.safetyStock,
        multiploCaixa: produto.fornecedores[0]?.multiplicador ?? 1,
        precoMedioCentavos: preco && preco.unidades > 0 ? Math.round(preco.valor / preco.unidades) : null,
      };
    });
  const prazos = calcularPrazosDaConta(produtosParaPrazo, agora, prazosDaLoja);
  const entradaDoPrazo = new Map(produtosParaPrazo.map((p) => [p.produtoId, p]));

  const sugestoes = produtos.map((produto) => {
    const estadoCiclo = estados?.get(produto.id)?.estado;
    const vendas = demandaExplodida.get(produto.id) ?? { v30: 0, v90: 0 };
    const config = configDe(produto.id);
    const analysisPeriodDays = config.analysisPeriodDays;
    const componentesKit = produto.isKit ? componentesPorKit.get(produto.id) ?? [] : [];
    const estoqueLocal =
      produto.isKit && componentesKit.length > 0
        ? Math.min(
            ...componentesKit.map((c) =>
              c.quantidade > 0 ? Math.floor((estoqueLocalPorProduto.get(c.produtoId) ?? 0) / c.quantidade) : 0
            )
          )
        : estoqueLocalPorProduto.get(produto.id) ?? 0;
    const full = fullPorProduto.get(produto.id);
    const fornecedorPrincipal = produto.fornecedores[0];
    const entrada = entradaDoPrazo.get(produto.id);

    const sugestao = calcularSugestaoReposicao({
      produtoId: produto.id,
      nome: produto.nome,
      sku: produto.sku,
      custoMedio: produto.custoMedio,
      vendas30Dias: vendas.v30,
      vendasPeriodoAnteriorDias: vendasNoPeriodoAnterior(vendas.v90, analysisPeriodDays),
      estoqueLocal,
      estoqueFullDisponivel: full?.disponivel ?? 0,
      estoqueFullEmTransito: full?.emTransito ?? 0,
      estoqueFullIndisponivel: full?.indisponivel ?? 0,
      pedidosEmAbertoUnidades: pedidosAbertosPorProduto.get(produto.id) ?? 0,
      estoqueEmKitsUnidades: unidadesEmKitsPorComponente.get(produto.id) ?? 0,
      ehKit: produto.isKit,
      temAnuncioFull: !!full,
      fornecedorPrincipal: fornecedorPrincipal
        ? {
            fornecedorId: fornecedorPrincipal.fornecedorId,
            fornecedorNome: fornecedorPrincipal.fornecedor.nome,
            prazoEntregaDias: fornecedorPrincipal.prazoEntregaDias,
            quantidadeMinima: fornecedorPrincipal.quantidadeMinima,
            multiplicador: fornecedorPrincipal.multiplicador,
          }
        : null,
      config,
      hoje,
      chegadas: [...(chegadasGalpao.get(produto.id) ?? []), ...(chegadasFull.get(produto.id) ?? [])],
      vendaDiaFull: entrada?.vendaDiaFull ?? 0,
      vendaDiaGalpao: entrada?.vendaDiaGalpao ?? 0,
      coberturaFullDias: prazosDaLoja.coberturaFullDias,
      prazo: prazos.get(produto.id) ?? null,
      entradaDoPrazo: entrada ?? null,
      contaMlId: full?.contaMlId ?? null,
      inventoryIds: full?.inventoryIds ?? [],
    });
    if (!estadoCiclo) return sugestao;
    if (estaVivo(estadoCiclo)) return { ...sugestao, estadoCiclo };
    return {
      ...sugestao,
      estadoCiclo,
      quantidadeSugeridaCompraUnidades: 0,
      quantidadeSugeridaCompraCaixas: 0,
      quantidadeSugeridaEnvioFull: 0,
      custoTotalCompra: 0,
      status: "ok" as const,
      prazo: null,
    };
  });

  return { sugestoes, parcial: false };
}

export interface ProdutoCapitalParado {
  produtoId: string;
  nome: string;
  sku: string;
  estoqueLocal: number;
  custoMedio: number | null;
  valorParado: number | null;
  ultimaVenda: string | null;
  diasSemVenda: number | null;
}

export function calcularCapitalParado(
  produtos: Array<{
    id: string;
    nome: string;
    sku: string;
    estoqueLocal: number;
    custoMedio: number | null;
  }>,
  ultimaVendaPorProduto: Map<string, Date>,
  limiteDias: number,
  agora: Date
): ProdutoCapitalParado[] {
  const resultado: ProdutoCapitalParado[] = [];

  for (const produto of produtos) {
    if (produto.estoqueLocal <= 0) continue;

    const ultimaVenda = ultimaVendaPorProduto.get(produto.id) ?? null;
    const diasSemVenda = ultimaVenda
      ? Math.floor((agora.getTime() - ultimaVenda.getTime()) / (24 * 60 * 60 * 1000))
      : null;

    if (diasSemVenda != null && diasSemVenda < limiteDias) continue;

    resultado.push({
      produtoId: produto.id,
      nome: produto.nome,
      sku: produto.sku,
      estoqueLocal: produto.estoqueLocal,
      custoMedio: produto.custoMedio,
      valorParado:
        produto.custoMedio != null ? produto.custoMedio * produto.estoqueLocal : null,
      ultimaVenda: ultimaVenda ? ultimaVenda.toISOString().slice(0, 10) : null,
      diasSemVenda,
    });
  }

  return resultado.sort((a, b) => (b.valorParado ?? 0) - (a.valorParado ?? 0));
}

export async function calcularCapitalParadoConta(
  userId: string,
  limiteDias: number
): Promise<ProdutoCapitalParado[]> {
  const agora = new Date();

  const [produtos, itensVendidos, saidas] = await Promise.all([
    prisma.produto.findMany({
      where: { userId, ativo: true },
      select: {
        id: true,
        nome: true,
        sku: true,
        custoMedio: true,
        estoques: {
          where: { armazem: { tipo: "LOCAL" } },
          select: { quantidade: true },
        },
      },
    }),
    prisma.vendaCanalItem.findMany({
      where: {
        produtoId: { not: null },
        venda: { userId, status: { in: STATUS_VENDA_VALIDOS } },
      },
      select: { produtoId: true, venda: { select: { dataVenda: true } } },
    }),
    prisma.detalhesSaida.findMany({
      where: { saida: { userId } },
      select: { produtoId: true, saida: { select: { data: true } } },
    }),
  ]);

  const ultimaVendaPorProduto = new Map<string, Date>();
  for (const item of itensVendidos) {
    const produtoId = item.produtoId as string;
    const atual = ultimaVendaPorProduto.get(produtoId);
    if (!atual || item.venda.dataVenda > atual) {
      ultimaVendaPorProduto.set(produtoId, item.venda.dataVenda);
    }
  }
  for (const saida of saidas) {
    const atual = ultimaVendaPorProduto.get(saida.produtoId);
    if (!atual || saida.saida.data > atual) {
      ultimaVendaPorProduto.set(saida.produtoId, saida.saida.data);
    }
  }

  const produtosComEstoque = produtos.map((p) => ({
    id: p.id,
    nome: p.nome,
    sku: p.sku,
    custoMedio: p.custoMedio,
    estoqueLocal: p.estoques.reduce((sum, e) => sum + e.quantidade, 0),
  }));

  return calcularCapitalParado(produtosComEstoque, ultimaVendaPorProduto, limiteDias, agora);
}
