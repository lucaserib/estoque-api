import { StatusVendaCanal, type TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularEstadosDaConta } from "@/modules/catalogo/cicloDeVida";
import { calcularMargensDosAnuncios } from "@/modules/financeiro/margemAnuncios";
import { calcularReposicaoConta } from "@/services/reposicaoService";
import { obterAcessoEquipe } from "../acesso";
import { implementacaoDe } from "../agentes/registro";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { posicaoDaDuda } from "../conflitos";
import { resolverConflitoAoPropor } from "../conflitosNaLoja";
import { criarProposta } from "../propostas";
import { sinaisValidos } from "../quadro/sinais";
import { decidirPreco, MARGEM_MINIMA_PADRAO, type AcaoPreco, type DecisaoPreco } from "./decisao";

const DIA_MS = 86_400_000;
const VALIDOS: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];
const ORDEM: Partial<Record<AcaoPreco, number>> = { SUBIR_ABAIXO_DO_CUSTO: 1, TESTAR_ALTA: 2, PRECO_DE_SAIDA: 3, TESTAR_BAIXA: 4 };
const ROTULO: Partial<Record<AcaoPreco, string>> = {
  SUBIR_ABAIXO_DO_CUSTO: "subir",
  TESTAR_ALTA: "testar a mais",
  PRECO_DE_SAIDA: "preço de saída",
  TESTAR_BAIXA: "testar a menos",
};

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function porcento(fracao: number): string {
  return `${(fracao * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

async function vendasPorAnuncio(contaId: string, agora: Date): Promise<Map<string, { v14: number; v30: number }>> {
  const itens = await prisma.vendaCanalItem.findMany({
    where: { venda: { userId: contaId, status: { in: VALIDOS }, dataVenda: { gte: new Date(agora.getTime() - 30 * DIA_MS) } } },
    select: { anuncioExternoId: true, quantidade: true, venda: { select: { dataVenda: true } } },
  });
  const mapa = new Map<string, { v14: number; v30: number }>();
  for (const item of itens) {
    const atual = mapa.get(item.anuncioExternoId) ?? { v14: 0, v30: 0 };
    atual.v30 += item.quantidade;
    if (item.venda.dataVenda.getTime() >= agora.getTime() - 14 * DIA_MS) atual.v14 += item.quantidade;
    mapa.set(item.anuncioExternoId, atual);
  }
  return mapa;
}

export async function processarPrecos(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const contaId = trabalho.contaId;
  const [anuncios, margens, reposicao, estados, vendas, cobertura, recentes] = await Promise.all([
    prisma.produtoMercadoLivre.findMany({ where: { mercadoLivreAccount: { userId: contaId }, mlStatus: "active" }, select: { mlItemId: true, mlTitle: true, mlPrice: true, produtoId: true, mlAvailableQuantity: true } }),
    calcularMargensDosAnuncios(contaId, { agora }),
    calcularReposicaoConta(contaId).catch(() => ({ sugestoes: [], parcial: true })),
    calcularEstadosDaConta(contaId, agora).catch(() => new Map()),
    vendasPorAnuncio(contaId, agora),
    sinaisValidos(contaId, "COBERTURA_CURTA", agora),
    prisma.propostaEquipeIa.findMany({ where: { contaId, agente: "duda", tipoAcao: "SUGESTAO_PRECO", OR: [{ status: "ABERTA" }, { decididaEm: { gte: new Date(agora.getTime() - 7 * DIA_MS) } }] }, select: { referenciaId: true } }),
  ]);
  const coberturaPorProduto = new Map(reposicao.sugestoes.map((s) => [s.produtoId, s.coberturaDias]));
  const curtos = new Set(cobertura.map((s) => String((s.dados as Record<string, unknown>).produtoId ?? "")));
  const mexidos = new Set(recentes.map((r) => r.referenciaId));
  const decisoes: Array<{ anuncio: (typeof anuncios)[number]; decisao: DecisaoPreco }> = [];
  let faltaDado = 0;
  for (const anuncio of anuncios) {
    const margem = margens.porAnuncio.get(anuncio.mlItemId);
    if (!margem) continue;
    const venda = vendas.get(anuncio.mlItemId) ?? { v14: 0, v30: 0 };
    const decisao = decidirPreco({
      precoCentavos: anuncio.mlPrice,
      margemPercentual: margem.margemAntesAdsPercentual,
      completo: margem.completo,
      faltando: margem.faltando,
      coberturaDias: anuncio.produtoId ? (coberturaPorProduto.get(anuncio.produtoId) ?? null) : null,
      vendas14: venda.v14,
      vendas30: venda.v30,
      parado: anuncio.produtoId ? estados.get(anuncio.produtoId)?.estado === "PARADO" : false,
      estoque: anuncio.mlAvailableQuantity ?? 0,
      coberturaCurta: anuncio.produtoId ? curtos.has(anuncio.produtoId) : false,
      mudouNosUltimos7Dias: mexidos.has(anuncio.mlItemId),
      margemMinima: MARGEM_MINIMA_PADRAO,
    });
    if (decisao.acao === "NAO_SUGERE_FALTA_DADO") faltaDado++;
    if (ORDEM[decisao.acao]) decisoes.push({ anuncio, decisao });
  }
  const limite = implementacaoDe("duda")?.limitesPadrao.porDia ?? 5;
  const escolhidas = decisoes.sort((a, b) => (ORDEM[a.decisao.acao] ?? 9) - (ORDEM[b.decisao.acao] ?? 9)).slice(0, limite);
  for (const { anuncio, decisao } of escolhidas) {
    const sugerido = decisao.precoSugeridoCentavos ?? anuncio.mlPrice;
    const venda = vendas.get(anuncio.mlItemId) ?? { v14: 0, v30: 0 };
    const titulo = `Preço de ${anuncio.mlTitle}: ${ROTULO[decisao.acao]} para ${reais(sugerido)}`.slice(0, 200);
    const posicao = posicaoDaDuda(decisao.acao);
    const juncao = posicao ? await resolverConflitoAoPropor(contaId, anuncio.mlItemId, { agente: "duda", ...posicao, titulo }, agora) : { criar: true, nota: null };
    if (!juncao.criar) continue;
    await criarProposta({
      trabalho,
      agente: "duda",
      tipoAcao: "SUGESTAO_PRECO",
      titulo,
      texto: `${decisao.motivo} Hoje ${reais(anuncio.mlPrice)}, sugestão ${reais(sugerido)}.`,
      contexto: { mlItemId: anuncio.mlItemId, anuncio: anuncio.mlTitle, precoAtual: anuncio.mlPrice, precoSugerido: sugerido, acao: decisao.acao, posicao },
      memoria: [
        { rotulo: "Preço hoje", valor: reais(anuncio.mlPrice) },
        { rotulo: "Preço sugerido", valor: reais(sugerido) },
        ...(decisao.sobraAntesCentavos !== null ? [{ rotulo: "Sobra por venda hoje", valor: reais(decisao.sobraAntesCentavos) }] : []),
        ...(decisao.sobraDepoisCentavos !== null ? [{ rotulo: "Sobra por venda depois", valor: reais(decisao.sobraDepoisCentavos) }] : []),
        ...(decisao.margemDepois !== null ? [{ rotulo: "Margem depois", valor: porcento(decisao.margemDepois) }] : []),
        ...(decisao.vendasParaEmpatar !== null ? [{ rotulo: "Vendas a mais em 14 dias para empatar", valor: String(decisao.vendasParaEmpatar) }] : []),
        { rotulo: "Vendas em 14 e 30 dias", valor: `${venda.v14} e ${venda.v30}` },
        ...(juncao.nota ? [{ rotulo: "O Kubo juntou", valor: juncao.nota }] : []),
      ],
      motivo: decisao.motivo,
      risco: "A Duda está em Observa: ela não muda preço. Se concordar, mude no Mercado Livre e marque que vai fazer. Outras coisas mudam junto, então o resultado em 14 dias não é prova.",
      referenciaTipo: "ANUNCIO_ML",
      referenciaId: anuncio.mlItemId,
      modelo: null,
      versaoPrompt: null,
      precisaPessoa: true,
    });
  }
  await registrarEvento({
    contaId,
    agente: "duda",
    tipo: "RESUMO",
    texto: `conferiu ${anuncios.length} ${anuncios.length === 1 ? "preço" : "preços"}: ${escolhidas.length} ${escolhidas.length === 1 ? "sugestão" : "sugestões"}${faltaDado ? `, ${faltaDado} sem custo, tarifa ou frete para saber a margem` : ""}.`,
    trabalhoId: trabalho.id,
  });
  return escolhidas.length > 0 ? { status: "ESPERANDO_PESSOA", creditosGastos: 0 } : { status: "CONCLUIDO", creditosGastos: 0 };
}

export async function anotarPedidoDePreco(trabalho: TrabalhoEquipeIa): Promise<ResultadoTrabalho> {
  await registrarEvento({ contaId: trabalho.contaId, agente: "duda", tipo: "RESUMO", texto: `anotou: ${trabalho.titulo}.`, trabalhoId: trabalho.id });
  return { status: "CONCLUIDO", creditosGastos: 0 };
}
