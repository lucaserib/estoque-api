import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { prisma } from "@/lib/prisma";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { diaDe } from "@/modules/reposicao/dominio/dias";
import { prazosEfetivos } from "@/modules/reposicao/dominio/prazosDaLoja";
import { fraseDoLimite } from "@/modules/reposicao/dominio/textos";
import { calcularReposicaoConta, type SugestaoReposicao } from "@/services/reposicaoService";

type Status = "ok" | "atencao" | "critico";

interface ReplenishmentSuggestion {
  tipoAnuncio: "full" | "local" | "ambos";
  estoqueLocal: number;
  estoqueFull: number;
  estoqueTotal: number;
  mediaVendas90d: number;
  mediaDiaria: number;
  reposicaoFull: {
    necessaria: boolean;
    pontoReposicao: number;
    diasRestantes: number;
    quantidadeSugerida: number;
    temEstoqueLocal: boolean;
    status: Status;
    mensagem: string;
    acaoRecomendada: "transferir" | "aguardar_compra" | "nenhuma";
  } | null;
  reposicaoLocal: {
    necessaria: boolean;
    pontoReposicao: number;
    diasRestantes: number;
    quantidadeSugerida: number;
    quantidadeParaFull: number;
    quantidadeParaLocal: number;
    status: Status;
    mensagem: string;
    acaoRecomendada: "comprar" | "nenhuma";
  };
  acoesPrioritarias: Array<{
    tipo: "transferir_full" | "comprar_local";
    quantidade: number;
    origem: string;
    destino: string;
    prazo: string;
    prioridade: "alta" | "media" | "baixa";
  }>;
  statusGeral: Status;
}

const SEM_COBERTURA = 999;
const PRIORIDADE: Record<Status, "alta" | "media" | "baixa"> = { critico: "alta", atencao: "media", ok: "baixa" };

function dias(cobertura: number | null): number {
  return cobertura === null ? SEM_COBERTURA : Math.floor(cobertura);
}

function statusDoPrazo(situacao: string | null | undefined): Status {
  if (situacao === "ATRASADO" || situacao === "AGIR_HOJE") return "critico";
  if (situacao === "ESTA_SEMANA") return "atencao";
  return "ok";
}

function montarSugestao(s: SugestaoReposicao, coberturaFullDias: number, analysisPeriodDays: number, hoje: string): ReplenishmentSuggestion {
  const estoqueFull = s.estoqueFullDisponivel + s.estoqueFullEmTransito;
  const envio = s.prazo?.envio ?? null;
  const compra = s.prazo?.compra ?? null;
  const tipoAnuncio = s.temAnuncioFull ? (s.estoqueLocal > 0 ? "ambos" : "full") : "local";

  const reposicaoFull = s.temAnuncioFull
    ? (() => {
        const necessidade = envio?.necessidade ?? 0;
        const quantidade = envio?.quantidade ?? 0;
        const diasRestantes = dias(s.coberturaDiasFull);
        let mensagem = diasRestantes === SEM_COBERTURA ? "Sem venda recente pelo Full: não há data limite de envio." : `Estoque do Full em dia (${diasRestantes} dias de cobertura).`;
        let acaoRecomendada: "transferir" | "aguardar_compra" | "nenhuma" = "nenhuma";
        if (envio && quantidade > 0) {
          mensagem = `Enviar ${quantidade} un. ao Full. Agendar ${fraseDoLimite(hoje, envio.agendarAte)}.`;
          acaoRecomendada = "transferir";
        } else if (envio && necessidade > 0) {
          mensagem = `O Full precisa de ${necessidade} un. e o galpão não tem o que mandar. Compre antes.`;
          acaoRecomendada = "aguardar_compra";
        }
        return {
          necessaria: necessidade > 0,
          pontoReposicao: Math.ceil((s.vendaDiaFull ?? 0) * coberturaFullDias),
          diasRestantes,
          quantidadeSugerida: quantidade > 0 ? quantidade : necessidade,
          temEstoqueLocal: (envio?.faltaNoGalpao ?? 0) === 0,
          status: envio ? statusDoPrazo(envio.situacao) : ("ok" as Status),
          mensagem,
          acaoRecomendada,
        };
      })()
    : null;

  const quantidadeCompra = s.quantidadeSugeridaCompraUnidades;
  const quantidadeParaFull = Math.min(envio?.faltaNoGalpao ?? 0, quantidadeCompra);
  const diasLocal = dias(s.coberturaDiasLocal);
  const reposicaoLocal = {
    necessaria: quantidadeCompra > 0,
    pontoReposicao: Math.ceil(s.pontoPedido),
    diasRestantes: diasLocal,
    quantidadeSugerida: quantidadeCompra,
    quantidadeParaFull,
    quantidadeParaLocal: quantidadeCompra - quantidadeParaFull,
    status: s.status,
    mensagem:
      quantidadeCompra === 0
        ? diasLocal === SEM_COBERTURA
          ? "Sem venda recente: não há compra sugerida."
          : `Estoque do galpão em dia (${diasLocal} dias de cobertura).`
        : `Comprar ${quantidadeCompra} un.${compra ? ` ${fraseDoLimite(hoje, compra.comprarAte)}` : ""}${quantidadeParaFull > 0 ? `, ${quantidadeParaFull} delas para o envio ao Full` : ""}.`,
    acaoRecomendada: quantidadeCompra > 0 ? ("comprar" as const) : ("nenhuma" as const),
  };

  const acoesPrioritarias: ReplenishmentSuggestion["acoesPrioritarias"] = [];
  if (reposicaoFull?.acaoRecomendada === "transferir" && envio) {
    acoesPrioritarias.push({
      tipo: "transferir_full",
      quantidade: envio.quantidade,
      origem: "Galpão",
      destino: "Mercado Envios Full",
      prazo: `agendar ${fraseDoLimite(hoje, envio.agendarAte)}`,
      prioridade: PRIORIDADE[reposicaoFull.status],
    });
  }
  if (reposicaoLocal.acaoRecomendada === "comprar") {
    acoesPrioritarias.push({
      tipo: "comprar_local",
      quantidade: quantidadeCompra,
      origem: "Fornecedor",
      destino: quantidadeParaFull > 0 ? "Galpão e depois Full" : "Galpão",
      prazo: compra ? `comprar ${fraseDoLimite(hoje, compra.comprarAte)}` : `cerca de ${s.leadTimeDias} dias de entrega`,
      prioridade: PRIORIDADE[compra ? statusDoPrazo(compra.situacao) : s.status],
    });
  }
  const ordem = { alta: 1, media: 2, baixa: 3 };
  acoesPrioritarias.sort((a, b) => ordem[a.prioridade] - ordem[b.prioridade]);

  let statusGeral: Status = reposicaoLocal.status;
  if (reposicaoFull?.status === "critico") statusGeral = "critico";
  else if (reposicaoFull?.status === "atencao" && statusGeral === "ok") statusGeral = "atencao";

  return {
    tipoAnuncio,
    estoqueLocal: s.estoqueLocal,
    estoqueFull,
    estoqueTotal: s.estoqueLocal + estoqueFull,
    mediaVendas90d: Math.round(s.demandaDiaria * analysisPeriodDays),
    mediaDiaria: parseFloat(s.demandaDiaria.toFixed(2)),
    reposicaoFull,
    reposicaoLocal,
    acoesPrioritarias,
    statusGeral,
  };
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ produtoId: string }> }) {
  try {
    const user = await verifyUserAtivo(request);
    const { produtoId } = await params;
    const agora = new Date();

    const [produto, config, configGeral] = await Promise.all([
      prisma.produto.findFirst({ where: { id: produtoId, userId: user.contaId }, select: { id: true, estoques: { where: { armazem: { tipo: "LOCAL" } }, select: { quantidade: true } } } }),
      prisma.stockReplenishmentConfig.findFirst({ where: { userId: user.contaId, produtoId } }),
      prisma.configuracaoGeral.findUnique({ where: { userId: user.contaId } }),
    ]);
    if (!produto) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });

    const paramsConfig = {
      avgDeliveryDays: config?.avgDeliveryDays || 7,
      fullReleaseDays: config?.fullReleaseDays || 3,
      safetyStock: config?.safetyStock || 10,
      minCoverageDays: config?.minCoverageDays || 30,
      analysisPeriodDays: config?.analysisPeriodDays || 90,
    };
    const { sugestoes } = await calcularReposicaoConta(user.contaId, agora);
    const sugestaoDoProduto = sugestoes.find((s) => s.produtoId === produtoId);

    if (!sugestaoDoProduto) {
      const estoqueLocal = produto.estoques.reduce((soma, estoque) => soma + estoque.quantidade, 0);
      const suggestion: ReplenishmentSuggestion = {
        tipoAnuncio: "local",
        estoqueLocal,
        estoqueFull: 0,
        estoqueTotal: estoqueLocal,
        mediaVendas90d: 0,
        mediaDiaria: 0,
        reposicaoFull: null,
        reposicaoLocal: { necessaria: false, pontoReposicao: 0, diasRestantes: SEM_COBERTURA, quantidadeSugerida: 0, quantidadeParaFull: 0, quantidadeParaLocal: 0, status: "ok", mensagem: "Produto inativo: fica fora da reposição.", acaoRecomendada: "nenhuma" },
        acoesPrioritarias: [],
        statusGeral: "ok",
      };
      return NextResponse.json({ success: true, suggestion, config: paramsConfig });
    }

    const suggestion = montarSugestao(sugestaoDoProduto, prazosEfetivos(configGeral).coberturaFullDias, paramsConfig.analysisPeriodDays, diaDe(agora));
    return NextResponse.json({ success: true, suggestion, config: paramsConfig });
  } catch (error) {
    const respostaAcesso = permissaoErrorResponse(error);
    if (respostaAcesso) return respostaAcesso;
    console.error("Erro ao calcular sugestão de reposição:", error);
    return NextResponse.json({ error: "Erro ao calcular sugestão" }, { status: 500 });
  }
}
