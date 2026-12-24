import { z } from "zod";
import { normalizarTexto } from "@/modules/catalogo/listaProdutos";
import {
  calcularCapitalParadoConta,
  calcularReposicaoConta,
  type SugestaoReposicao,
} from "@/services/reposicaoService";
import { diaDe, type Dia } from "@/modules/reposicao/dominio/dias";
import { descreverPrazo } from "@/modules/reposicao/dominio/textos";
import { definirFerramenta, reais, reaisOuZero } from "./tipos";

const ORDEM_STATUS: Record<SugestaoReposicao["status"], number> = { critico: 0, atencao: 1, ok: 2 };

function prazoDaLinha(s: SugestaoReposicao, hoje: Dia) {
  if (!s.prazo?.agirAte) return { agirAte: null, acao: null, situacaoDoPrazo: null, dataAproximada: false, prazoEmTexto: "Sem data limite: não há venda recente ou o estoque passa de 120 dias." };
  const texto = descreverPrazo(s.prazo, hoje);
  return {
    agirAte: s.prazo.agirAte,
    acao: texto.acaoTexto,
    situacaoDoPrazo: texto.situacaoTexto,
    dataAproximada: texto.aproximada,
    motivoDaDataAproximada: texto.motivoDaConfianca,
    prazoEmTexto: [`${texto.acaoTexto} ${texto.agirAteTexto}`, texto.consequencia, texto.atraso].filter(Boolean).join(" "),
    agendarEnvioAte: s.prazo.envio?.agendarAte ?? null,
    despacharAte: s.prazo.envio?.despacharAte ?? null,
    disponivelNoFullAte: s.prazo.envio?.disponivelAte ?? null,
    comprarAte: s.prazo.compra?.comprarAte ?? null,
    zeraNoFullEm: s.prazo.rupturaFull,
    zeraNoGalpaoEm: s.prazo.rupturaGalpao,
    vendaPorDiaNoFull: Math.round((s.vendaDiaFull ?? 0) * 100) / 100,
    vendaPorDiaDoGalpao: Math.round((s.vendaDiaGalpao ?? 0) * 100) / 100,
    faltaNoGalpaoParaOEnvio: s.prazo.envio?.faltaNoGalpao ?? 0,
  };
}

export function linhaReposicao(s: SugestaoReposicao, hoje: Dia = diaDe(new Date())) {
  return {
    ...prazoDaLinha(s, hoje),
    produtoId: s.produtoId,
    nome: s.nome,
    sku: s.sku,
    status: s.status,
    ehKit: s.ehKit,
    demandaDiaria: Math.round(s.demandaDiaria * 100) / 100,
    estoqueLocal: s.estoqueLocal,
    estoqueFullDisponivel: s.estoqueFullDisponivel,
    estoqueFullEmTransferenciaEntreArmazensDoMl: s.estoqueFullEmTransito,
    pedidosDeCompraEmAberto: s.pedidosEmAbertoUnidades,
    estoqueEmKits: s.estoqueEmKitsUnidades,
    estoqueDisponivelTotal: s.estoqueDisponivel,
    coberturaDias: s.coberturaDias === null ? null : Math.round(s.coberturaDias),
    coberturaDiasLocal: s.coberturaDiasLocal === null ? null : Math.round(s.coberturaDiasLocal),
    coberturaDiasFull: s.coberturaDiasFull === null ? null : Math.round(s.coberturaDiasFull),
    dataRupturaPrevista: s.dataRupturaPrevista,
    prazoEntregaDias: s.leadTimeDias,
    pontoPedido: Math.ceil(s.pontoPedido),
    comprarUnidades: s.quantidadeSugeridaCompraUnidades,
    comprarCaixas: s.quantidadeSugeridaCompraCaixas,
    enviarParaFull: s.quantidadeSugeridaEnvioFull,
    custoTotalCompra: reais(s.custoTotalCompra),
    fornecedor: s.fornecedorPrincipalNome,
  };
}

export const sugestaoReposicao = definirFerramenta({
  nome: "sugestao_reposicao",
  rotulo: "Consultando a reposição",
  descricao:
    "Sugestão de compra e de envio ao Full da tela Reposição, com a data limite de cada produto: até que dia comprar, até que dia agendar e despachar o envio ao Full, quando zera no Full e no galpão, venda por dia de cada lado, estoque local + Full + pedidos de compra em aberto e quanto comprar ou enviar. Use para 'o que preciso comprar', 'o que vai acabar', 'o que mandar pro Full' e 'até quando preciso enviar o produto X' (passe o nome ou SKU em produto). Responda sempre com a data e a consequência, nunca só com dias de cobertura.",
  esquema: z.object({
    urgencia: z
      .enum(["critico", "atencao", "todos"])
      .default("todos")
      .describe("critico = acaba antes da próxima compra chegar; atencao = perto do ponto de pedido; todos = os dois."),
    fornecedor: z.string().max(80).optional().describe("Filtra pelo nome do fornecedor principal."),
    produto: z.string().max(80).optional().describe("Nome ou SKU do produto. Com ele, a busca olha todos os produtos, mesmo os que estão em dia."),
    limite: z.number().int().min(1).max(30).default(15).describe("Quantos produtos devolver (máx. 30)."),
  }),
  permissao: "PEDIDOS_COMPRA_VER",
  async executar(contexto, entrada) {
    const agora = new Date();
    const hoje = diaDe(agora);
    const { sugestoes, parcial } = await calcularReposicaoConta(contexto.contaId, agora);
    const termoFornecedor = entrada.fornecedor ? normalizarTexto(entrada.fornecedor) : null;
    const termoProduto = entrada.produto ? normalizarTexto(entrada.produto) : null;
    const comPrazoPerto = (s: SugestaoReposicao) => Boolean(s.prazo?.situacao && s.prazo.situacao !== "EM_DIA");
    const filtradas = sugestoes
      .filter((s) => (termoProduto ? normalizarTexto(`${s.nome} ${s.sku}`).includes(termoProduto) : entrada.urgencia === "todos" ? s.status !== "ok" || comPrazoPerto(s) : s.status === entrada.urgencia))
      .filter((s) => !termoFornecedor || normalizarTexto(s.fornecedorPrincipalNome ?? "").includes(termoFornecedor))
      .sort(
        (a, b) =>
          (a.prazo?.agirAte ?? "9999-12-31").localeCompare(b.prazo?.agirAte ?? "9999-12-31") ||
          ORDEM_STATUS[a.status] - ORDEM_STATUS[b.status] ||
          (a.coberturaDias ?? Number.POSITIVE_INFINITY) - (b.coberturaDias ?? Number.POSITIVE_INFINITY) ||
          b.demandaDiaria - a.demandaDiaria
      );
    const criticos = sugestoes.filter((s) => s.status === "critico");

    return {
      fonte: "Reposição",
      parcial,
      resumo: {
        criticos: criticos.length,
        atencao: sugestoes.filter((s) => s.status === "atencao").length,
        ok: sugestoes.filter((s) => s.status === "ok").length,
        prazosAtrasados: sugestoes.filter((s) => s.prazo?.situacao === "ATRASADO").length,
        prazosParaHojeOuAmanha: sugestoes.filter((s) => s.prazo?.situacao === "AGIR_HOJE").length,
        prazosNestaSemana: sugestoes.filter((s) => s.prazo?.situacao === "ESTA_SEMANA").length,
        unidadesParaComprarNosCriticos: criticos.reduce((t, s) => t + s.quantidadeSugeridaCompraUnidades, 0),
        custoTotalCompraCriticos: reaisOuZero(criticos.reduce((t, s) => t + (s.custoTotalCompra ?? 0), 0)),
      },
      totalFiltrado: filtradas.length,
      hoje,
      itens: filtradas.slice(0, entrada.limite).map((s) => linhaReposicao(s, hoje)),
    };
  },
});

export const capitalParado = definirFerramenta({
  nome: "capital_parado",
  rotulo: "Calculando o capital parado",
  descricao:
    "Produtos com estoque local e sem venda há muitos dias, com o valor parado pelo custo médio. Use para 'o que está encalhado', 'onde tenho dinheiro parado' ou para sugerir promoção/queima.",
  esquema: z.object({
    diasSemVenda: z.number().int().min(30).max(365).default(90).describe("Mínimo de dias sem venda."),
    limite: z.number().int().min(1).max(30).default(10).describe("Quantos produtos devolver."),
  }),
  permissao: "VER_CUSTO",
  async executar(contexto, entrada) {
    const parados = await calcularCapitalParadoConta(contexto.contaId, entrada.diasSemVenda);
    return {
      fonte: "Central de controle (Capital parado) e Reposição",
      diasSemVenda: entrada.diasSemVenda,
      totalProdutos: parados.length,
      valorParadoTotal: reaisOuZero(parados.reduce((t, p) => t + (p.valorParado ?? 0), 0)),
      produtosSemCusto: parados.filter((p) => p.valorParado === null).length,
      itens: parados.slice(0, entrada.limite).map((p) => ({
        produtoId: p.produtoId,
        nome: p.nome,
        sku: p.sku,
        estoqueLocal: p.estoqueLocal,
        valorParado: reais(p.valorParado),
        diasSemVenda: p.diasSemVenda,
        ultimaVenda: p.ultimaVenda,
      })),
    };
  },
});
