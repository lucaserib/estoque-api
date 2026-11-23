import "./diagnostico-ciclo19-env";
import fs from "node:fs";
import path from "node:path";
import { Prisma, PrismaClient, type StatusVendaCanal } from "@prisma/client";
import { decryptToken } from "@/lib/tokenCrypto";
import { fetchMlWithBackoff } from "@/lib/mlFetch";
import { calcularVenda, SELECT_VENDA_CALCULO, vendaValida, type ConfigRelatorio } from "@/modules/financeiro/relatorios/motor";
import { anonimizarCustosEnvio, anonimizarPagamento, anonimizarPedido, removerChavesSensiveis, removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import {
  analisarVenda,
  chaveBalde,
  classificarComoHoje,
  cobrancasDescartadasDoVendedor,
  faixaDoPreco,
  freteMedioPorAnuncio,
  grupoLogistica,
  hipotese1,
  hipotese3,
  hipotese5,
  impactoPorMes,
  listCostContraFreteReal,
  margensDeProduto,
  tabelaDeCobrancas,
  totaisDeFrete,
  type AmostraVenda,
  type MesBase,
  type ProdutoDiagnostico,
  type SondaAds,
  type VendaGravada,
} from "@/modules/financeiro/diagnostico/ciclo19/analise";
import { calcularEsperado, categoriasDaVenda, escolherGabarito, type ItemContexto } from "@/modules/financeiro/diagnostico/ciclo19/gabarito";
import { montarGabaritoParaConferir, montarRelatorio } from "@/modules/financeiro/diagnostico/ciclo19/relatorio";

const ML = "https://api.mercadolibre.com";
const MP = "https://api.mercadopago.com";
const RAIZ = process.cwd();
const PASTA_DIAGNOSTICO = path.join(RAIZ, "docs", "diagnosticos");
const PASTA_DADOS = path.join(PASTA_DIAGNOSTICO, "dados");
const PASTA_GABARITO = path.join(RAIZ, "src", "modules", "financeiro", "__tests__", "gabarito", "vendas");

function argumento(nome: string): string | null {
  const i = process.argv.indexOf(nome);
  return i >= 0 ? process.argv[i + 1] ?? null : null;
}

const LIMITE = Number(argumento("--limite") ?? 200);
const DIAS = Number(argumento("--dias") ?? 120);
const CONTA = argumento("--conta-ml");
const GERAR_GABARITO = process.argv.includes("--gabarito");
const CONCORRENCIA = 3;

const competenciaSp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit" });

function competencia(data: Date): string {
  return competenciaSp.format(data).slice(0, 7);
}

const SELECT_VENDA_DIAGNOSTICO = {
  ...SELECT_VENDA_CALCULO,
  pacoteExternoId: true,
  envioExternoId: true,
  itens: {
    select: {
      ...SELECT_VENDA_CALCULO.itens.select,
      anuncioExternoId: true,
      produto: { select: { isKit: true, componentes: { select: { quantidade: true } } } },
    },
  },
  cobrancasPagamento: {
    select: { nome: true, tipo: true, valor: true, estornado: true, destino: true, pagamentoExternoId: true, metadata: true },
  },
} satisfies Prisma.VendaCanalSelect;

type VendaDiagnostico = Prisma.VendaCanalGetPayload<{ select: typeof SELECT_VENDA_DIAGNOSTICO }>;

function paraGravada(venda: VendaDiagnostico, config: ConfigRelatorio): VendaGravada {
  return {
    pedidoExternoId: venda.pedidoExternoId,
    pacoteExternoId: venda.pacoteExternoId,
    dataVenda: venda.dataVenda.toISOString(),
    status: venda.status,
    logistica: venda.logistica,
    faturamentoBruto: venda.faturamentoBruto,
    valorEstornado: venda.valorEstornado,
    tarifaVenda: venda.tarifaVenda,
    freteVendedor: venda.freteVendedor,
    freteComprador: venda.freteComprador,
    freteOrigem: venda.freteOrigem,
    cmv: venda.cmv,
    adsAtribuido: venda.adsAtribuido,
    margemHoje: calcularVenda(venda, config).margemContribuicao,
    itens: venda.itens.map((i) => ({
      anuncioExternoId: i.anuncioExternoId,
      quantidade: i.quantidade,
      precoUnitario: i.precoUnitario,
      produtoId: i.produtoId,
      custoUnitario: i.custoUnitario,
    })),
    cobrancas: venda.cobrancasPagamento.map((c) => ({
      nome: c.nome,
      tipo: c.tipo,
      valor: c.valor,
      estornado: c.estornado,
      destino: c.destino,
    })),
  };
}

function contextoDosItens(venda: VendaDiagnostico): ItemContexto[] {
  return venda.itens.map((i) => ({
    ehKit: i.produto?.isKit ?? false,
    kitDeQuantidade:
      (i.produto?.isKit ?? false) && i.produto?.componentes.length === 1 && (i.produto?.componentes[0]?.quantidade ?? 0) > 1,
  }));
}

function escolherAmostra(vendas: VendaDiagnostico[], limite: number): VendaDiagnostico[] {
  const validas = vendas.filter((v) => vendaValida(v.status));
  const invalidas = vendas.filter((v) => !vendaValida(v.status)).slice(0, 15);
  const baldes = new Map<string, VendaDiagnostico[]>();
  for (const v of validas) {
    const chave = [
      chaveBalde(faixaDoPreco(v.itens[0]?.precoUnitario ?? 0), grupoLogistica(v.logistica)),
      v.pacoteExternoId ? "pacote" : "solto",
      v.itens.some((i) => i.produto?.isKit) ? "kit" : "simples",
    ].join("|");
    baldes.set(chave, [...(baldes.get(chave) ?? []), v]);
  }
  const escolhidas: VendaDiagnostico[] = [];
  const filas = [...baldes.values()];
  while (escolhidas.length < limite && filas.some((f) => f.length > 0)) {
    for (const fila of filas) {
      const proxima = fila.shift();
      if (proxima) escolhidas.push(proxima);
      if (escolhidas.length >= limite) break;
    }
  }
  const pacotes = new Set(escolhidas.map((v) => v.pacoteExternoId).filter((p): p is string => p != null));
  const irmaos = vendas.filter((v) => v.pacoteExternoId && pacotes.has(v.pacoteExternoId) && !escolhidas.includes(v));
  return [...escolhidas, ...irmaos, ...invalidas];
}

async function obterJson(url: string, token: string, extras: Record<string, string> = {}): Promise<{ status: number; corpo: unknown }> {
  const resposta = await fetchMlWithBackoff(url, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...extras },
  });
  const texto = await resposta.text();
  let corpo: unknown = texto;
  try {
    corpo = JSON.parse(texto);
  } catch {
    corpo = texto.slice(0, 500);
  }
  return { status: resposta.status, corpo };
}

async function emParalelo<T, R>(itens: T[], limite: number, tarefa: (item: T, indice: number) => Promise<R>): Promise<R[]> {
  const resultados = new Array<R>(itens.length);
  let proximo = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, async () => {
      while (proximo < itens.length) {
        const indice = proximo++;
        resultados[indice] = await tarefa(itens[indice], indice);
      }
    })
  );
  return resultados;
}

function idDoPagamento(pedido: Record<string, unknown> | null, venda: VendaDiagnostico): string | null {
  const pagamentos = Array.isArray(pedido?.payments) ? (pedido?.payments as Array<{ id?: unknown; status?: unknown }>) : [];
  const aprovado = pagamentos.find((p) => p.status === "approved") ?? pagamentos[0];
  if (aprovado?.id != null) return String(aprovado.id);
  return venda.cobrancasPagamento[0]?.pagamentoExternoId ?? null;
}

async function coletar(venda: VendaDiagnostico, token: string, mlUserId: string, config: ConfigRelatorio): Promise<AmostraVenda> {
  const erros: string[] = [];
  const pedidoResposta = await obterJson(`${ML}/orders/${venda.pedidoExternoId}`, token);
  const pedidoBruto = pedidoResposta.status === 200 ? (pedidoResposta.corpo as Record<string, unknown>) : null;
  if (!pedidoBruto) erros.push(`pedido HTTP ${pedidoResposta.status}`);

  const pagamentoId = idDoPagamento(pedidoBruto, venda);
  let pagamento: Record<string, unknown> | null = null;
  if (pagamentoId) {
    const r = await obterJson(`${MP}/v1/payments/${pagamentoId}`, token);
    if (r.status === 200) pagamento = anonimizarPagamento(r.corpo);
    else erros.push(`pagamento HTTP ${r.status}`);
  } else {
    erros.push("pedido sem pagamento");
  }

  const envioId =
    venda.envioExternoId ??
    (pedidoBruto && typeof pedidoBruto.shipping === "object" && pedidoBruto.shipping
      ? String((pedidoBruto.shipping as { id?: unknown }).id ?? "")
      : "");
  let custos: Record<string, unknown> | null = null;
  if (envioId) {
    const r = await obterJson(`${ML}/shipments/${envioId}/costs`, token);
    if (r.status === 200) custos = anonimizarCustosEnvio(r.corpo, mlUserId);
    else erros.push(`custos do envio HTTP ${r.status}`);
  } else {
    erros.push("sem envio");
  }

  return {
    gravada: paraGravada(venda, config),
    pedido: pedidoBruto ? anonimizarPedido(pedidoBruto) : null,
    pagamento,
    custos,
    erros,
  };
}

function resumirResposta(corpo: unknown): { chaves: string[]; amostra: string } {
  const limpo = removerChavesSensiveis(corpo);
  const chaves =
    limpo && typeof limpo === "object" && !Array.isArray(limpo) ? Object.keys(limpo as Record<string, unknown>) : [];
  const texto = JSON.stringify(limpo, null, 2) ?? String(limpo);
  return { chaves, amostra: texto.length > 2500 ? `${texto.slice(0, 2500)}\n...` : texto };
}

async function sondarAds(token: string, siteId: string): Promise<SondaAds[]> {
  const sondas: SondaAds[] = [];
  const registrar = async (nome: string, caminho: string, apiVersion: string | null) => {
    try {
      const r = await obterJson(`${ML}${caminho}`, token, apiVersion ? { "Api-Version": apiVersion } : {});
      sondas.push({ nome, caminho, apiVersion, status: r.status, ...resumirResposta(r.corpo) });
      return r;
    } catch (erro) {
      sondas.push({ nome, caminho, apiVersion, status: null, chaves: [], amostra: String(erro) });
      return null;
    }
  };

  const anunciante = await registrar("Anunciante (Product Ads)", "/advertising/advertisers?product_id=PADS", "1");
  const corpo = anunciante?.corpo as { advertisers?: Array<{ advertiser_id?: unknown; site_id?: unknown }> } | undefined;
  const advertiserId = corpo?.advertisers?.[0]?.advertiser_id;
  if (advertiserId == null) return sondas;

  const site = typeof corpo?.advertisers?.[0]?.site_id === "string" ? (corpo.advertisers[0].site_id as string) : siteId;
  const fim = new Date();
  const inicio = new Date(fim.getTime() - 7 * 24 * 60 * 60 * 1000);
  const dia = (d: Date) => d.toISOString().slice(0, 10);
  const metricas = [
    "clicks",
    "prints",
    "ctr",
    "cost",
    "cpc",
    "acos",
    "roas",
    "cvr",
    "sov",
    "direct_items_quantity",
    "indirect_items_quantity",
    "advertising_items_quantity",
    "direct_units_quantity",
    "indirect_units_quantity",
    "units_quantity",
    "direct_amount",
    "indirect_amount",
    "total_amount",
    "organic_units_quantity",
    "organic_units_amount",
    "organic_items_quantity",
  ].join(",");
  const periodo = `date_from=${dia(inicio)}&date_to=${dia(fim)}`;
  const consulta = `limit=5&offset=0&${periodo}&metrics=${metricas}`;

  await registrar("Endpoint antigo (até o Ciclo 18)", `/advertising/product_ads/ads?advertiser_id=${advertiserId}&${periodo}`, "2");
  await registrar("Campanhas (legado)", `/advertising/product_ads/campaigns?advertiser_id=${advertiserId}`, "2");
  await registrar(
    "Campanhas com métricas, caminho com site",
    `/advertising/${site}/advertisers/${advertiserId}/product_ads/campaigns/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Campanhas com métricas diárias, caminho com site",
    `/advertising/${site}/advertisers/${advertiserId}/product_ads/campaigns/search?${consulta}&aggregation_type=DAILY`,
    "2"
  );
  await registrar(
    "Campanhas com métricas, caminho marketplace",
    `/marketplace/advertising/${site}/advertisers/${advertiserId}/product_ads/campaigns/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Campanhas com métricas, caminho sem site",
    `/advertising/advertisers/${advertiserId}/product_ads/campaigns/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Anúncios com métricas, caminho com site",
    `/advertising/${site}/advertisers/${advertiserId}/product_ads/ads/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Anúncios com métricas, caminho marketplace",
    `/marketplace/advertising/${site}/advertisers/${advertiserId}/product_ads/ads/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Anúncios com métricas, caminho sem site",
    `/advertising/advertisers/${advertiserId}/product_ads/ads/search?${consulta}&metrics_summary=true`,
    "2"
  );
  await registrar(
    "Itens com métricas",
    `/advertising/advertisers/${advertiserId}/product_ads/items?${consulta}`,
    "2"
  );
  return sondas;
}

function montarMeses(vendas: VendaDiagnostico[], config: ConfigRelatorio): MesBase[] {
  const meses = new Map<string, MesBase>();
  for (const venda of vendas) {
    const mes = competencia(venda.dataVenda);
    const base = meses.get(mes) ?? {
      competencia: mes,
      vendas: 0,
      faturamento: 0,
      margemHoje: 0,
      freteCompradorValidas: 0,
      vendasPorBalde: {},
      cobrancasDescartadas: {},
    };
    const calculo = calcularVenda(venda, config);
    base.faturamento += calculo.faturamento;
    base.margemHoje += calculo.margemContribuicao;
    if (calculo.valida) {
      base.vendas += 1;
      base.freteCompradorValidas += venda.freteComprador;
      const balde = chaveBalde(faixaDoPreco(venda.itens[0]?.precoUnitario ?? 0), grupoLogistica(venda.logistica));
      base.vendasPorBalde[balde] = (base.vendasPorBalde[balde] ?? 0) + 1;
      for (const c of venda.cobrancasPagamento) {
        const metadata = c.metadata && typeof c.metadata === "object" ? (c.metadata as Record<string, unknown>) : null;
        const classe = classificarComoHoje({
          nome: c.nome,
          tipo: c.tipo,
          origemMetadata: typeof metadata?.source === "string" ? metadata.source : null,
          temReserva: false,
        });
        if (classe !== "DESCARTADA") continue;
        const chave = `${c.nome}|${c.tipo}`;
        base.cobrancasDescartadas[chave] = (base.cobrancasDescartadas[chave] ?? 0) + c.valor - c.estornado;
      }
    }
    meses.set(mes, base);
  }
  return [...meses.values()].sort((a, b) => a.competencia.localeCompare(b.competencia));
}

async function main() {
  const prisma = new PrismaClient();
  const agora = new Date();
  const inicioSeisMeses = new Date(agora.getFullYear(), agora.getMonth() - 5, 1);

  const leitura = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const contas = await tx.mercadoLivreAccount.findMany({
        where: { isActive: true },
        select: { id: true, userId: true, mlUserId: true, nickname: true, siteId: true, accessToken: true, expiresAt: true },
      });
      const conta = CONTA
        ? contas.find((c) => c.id === CONTA || c.nickname.toLowerCase() === CONTA.toLowerCase())
        : contas.find((c) => /leap/i.test(c.nickname));
      if (!conta) throw new Error(`Conta do Mercado Livre não encontrada. Contas ativas: ${contas.map((c) => c.nickname).join(", ")}`);

      const configBruta = await tx.configuracaoGeral.findUnique({
        where: { userId: conta.userId },
        select: { aliquotaImposto: true, modoFaturamento: true, regimeTributario: true, usarImpostoEstimado: true },
      });
      const config: ConfigRelatorio = {
        aliquotaImposto: configBruta?.aliquotaImposto ?? 0,
        modoFaturamento: configBruta?.modoFaturamento ?? "PRODUTOS",
        regimeTributario: configBruta?.regimeTributario ?? "SIMPLES",
        usarImpostoEstimado: configBruta?.usarImpostoEstimado ?? true,
      };

      const desde = new Date(agora.getTime() - DIAS * 24 * 60 * 60 * 1000);
      const candidatas = await tx.vendaCanal.findMany({
        where: { contaCanalId: conta.id, dataVenda: { gte: desde } },
        orderBy: { dataVenda: "desc" },
        take: 4000,
        select: SELECT_VENDA_DIAGNOSTICO,
      });
      const dosMeses = await tx.vendaCanal.findMany({
        where: { contaCanalId: conta.id, dataVenda: { gte: inicioSeisMeses } },
        select: SELECT_VENDA_DIAGNOSTICO,
      });
      const produtos = await tx.produto.findMany({
        where: { userId: conta.userId, ProdutoMercadoLivre: { some: {} } },
        select: {
          id: true,
          sku: true,
          nome: true,
          isKit: true,
          custoMedio: true,
          custoEmbalagem: true,
          componentes: { select: { quantidade: true, produto: { select: { custoMedio: true } } } },
          ProdutoMercadoLivre: {
            select: {
              mlItemId: true,
              mlStatus: true,
              mlPrice: true,
              mlTarifaVenda: true,
              mlCustoFrete: true,
              mlFreeShipping: true,
              mlListingType: true,
            },
          },
        },
      });
      return { conta, config, candidatas, dosMeses, produtos };
    },
    { timeout: 180_000, maxWait: 30_000 }
  );
  await prisma.$disconnect();

  const { conta, config, candidatas, dosMeses } = leitura;
  if (conta.expiresAt.getTime() < Date.now() + 2 * 60 * 1000) {
    console.error(
      "O token do Mercado Livre desta conta está vencido. O diagnóstico não renova token (renovar grava no banco). Abra o Financeiro no Skubo para o app renovar e rode de novo."
    );
    process.exit(2);
  }
  const token = decryptToken(conta.accessToken);

  const amostraBase = escolherAmostra(candidatas, LIMITE);
  console.log(`Conta ${conta.nickname}: ${candidatas.length} vendas nos últimos ${DIAS} dias, ${amostraBase.length} na amostra.`);

  let feitas = 0;
  const amostras = await emParalelo(amostraBase, CONCORRENCIA, async (venda) => {
    const resultado = await coletar(venda, token, conta.mlUserId, config).catch((erro: unknown) => ({
      gravada: paraGravada(venda, config),
      pedido: null,
      pagamento: null,
      custos: null,
      erros: [String(erro)],
    }));
    feitas += 1;
    if (feitas % 20 === 0) console.log(`${feitas}/${amostraBase.length}`);
    return resultado;
  });

  const ads = await sondarAds(token, conta.siteId);

  const linhas = amostras.map(analisarVenda);
  const fretes = freteMedioPorAnuncio(linhas, amostras);
  const produtos: ProdutoDiagnostico[] = leitura.produtos.map((p) => ({
    id: p.id,
    sku: p.sku,
    nome: p.nome,
    isKit: p.isKit,
    custoMedio: p.custoMedio,
    custoEmbalagem: p.custoEmbalagem,
    componentes: p.componentes.map((c) => ({ quantidade: c.quantidade, custoMedio: c.produto.custoMedio })),
    anuncios: p.ProdutoMercadoLivre,
  }));

  const contagemErros = new Map<string, number>();
  for (const a of amostras) for (const e of a.erros) contagemErros.set(e, (contagemErros.get(e) ?? 0) + 1);

  const relatorio = montarRelatorio({
    geradoEm: new Date(),
    conta: conta.nickname,
    vendasAnalisadas: amostras.length,
    vendasComErro: amostras.filter((a) => a.erros.length > 0).length,
    errosFrequentes: [...contagemErros.entries()].map(([erro, vezes]) => ({ erro, vezes })).sort((a, b) => b.vezes - a.vezes),
    aliquota: config.aliquotaImposto,
    hipotese1: hipotese1(linhas),
    hipotese3: hipotese3(amostras),
    hipotese5: hipotese5(linhas),
    cobrancas: tabelaDeCobrancas(amostras),
    fretePorFaixa: totaisDeFrete(linhas, (l) => l.faixa),
    fretePorLogistica: totaisDeFrete(linhas, (l) => l.logistica),
    descartadas: cobrancasDescartadasDoVendedor(amostras),
    margens: margensDeProduto(produtos, fretes, config.aliquotaImposto, true),
    listCost: listCostContraFreteReal(produtos, fretes),
    ads,
    impacto: impactoPorMes(montarMeses(dosMeses, config), linhas, amostras, config.aliquotaImposto),
  });

  fs.mkdirSync(PASTA_DADOS, { recursive: true });
  fs.writeFileSync(path.join(PASTA_DIAGNOSTICO, "2026-11-ciclo19.md"), removerSegredosDoTexto(relatorio));
  fs.writeFileSync(path.join(PASTA_DADOS, "amostra-ciclo19.json"), removerSegredosDoTexto(JSON.stringify({ geradoEm: new Date(), amostras, linhas }, null, 2)));
  console.log("Relatório: docs/diagnosticos/2026-11-ciclo19.md");

  if (GERAR_GABARITO) {
    const pacotesComDois = new Set(
      [...amostras.reduce((mapa, a) => {
        if (a.gravada.pacoteExternoId) mapa.set(a.gravada.pacoteExternoId, (mapa.get(a.gravada.pacoteExternoId) ?? 0) + 1);
        return mapa;
      }, new Map<string, number>())].filter(([, n]) => n >= 2).map(([p]) => p)
    );
    const candidatasGabarito = amostras
      .map((amostra, indice) => ({
        indice,
        categorias:
          amostra.pedido && amostra.custos && (amostra.pagamento || !vendaValida(amostra.gravada.status as StatusVendaCanal))
            ? categoriasDaVenda(amostra, linhas[indice], contextoDosItens(amostraBase[indice]), pacotesComDois)
            : [],
      }));
    const escolhidas = escolherGabarito(candidatasGabarito, 12);
    fs.mkdirSync(PASTA_GABARITO, { recursive: true });
    const esperados = escolhidas.map(({ indice, categorias }) => {
      const amostra = amostras[indice];
      const chave = `pedido-${amostra.gravada.pedidoExternoId}`;
      const pacote = amostra.gravada.pacoteExternoId
        ? (() => {
            const doEnvio = amostras.filter(
              (a) => a.gravada.pacoteExternoId === amostra.gravada.pacoteExternoId
            );
            return {
              pesos: doEnvio.map((a) => a.gravada.itens.reduce((s, i) => s + i.precoUnitario * i.quantidade, 0)),
              indice: doEnvio.indexOf(amostra),
            };
          })()
        : null;
      const esperado = calcularEsperado(amostra, categorias, config.aliquotaImposto, pacote);
      fs.writeFileSync(
        path.join(PASTA_GABARITO, `${chave}.json`),
        JSON.stringify(
          {
            pedido: amostra.pedido,
            pagamento: amostra.pagamento,
            custosEnvio: amostra.custos,
            gravada: amostra.gravada,
            contexto: { aliquota: config.aliquotaImposto, itens: contextoDosItens(amostraBase[indice]), pacote },
          },
          null,
          2
        )
      );
      fs.writeFileSync(path.join(PASTA_GABARITO, `${chave}.esperado.json`), JSON.stringify(esperado, null, 2));
      return esperado;
    });
    fs.writeFileSync(path.join(PASTA_DIAGNOSTICO, "gabarito-para-conferir.md"), montarGabaritoParaConferir(esperados, new Date()));
    console.log(`Gabarito: ${esperados.length} vendas em src/modules/financeiro/__tests__/gabarito/vendas/`);
  }
}

main().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
