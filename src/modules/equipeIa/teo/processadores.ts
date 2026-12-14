import type { TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularDesempenhoAnuncios } from "@/modules/anuncios/desempenho";
import { obterAcessoEquipe } from "../acesso";
import { implementacaoDe } from "../agentes/registro";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { posicaoDoTeo } from "../conflitos";
import { resolverConflitoAoPropor } from "../conflitosNaLoja";
import { criarProposta } from "../propostas";
import { decidirAds, type AcaoAds } from "./decisao";

const DIA_MS = 86_400_000;
const TITULO: Partial<Record<AcaoAds, string>> = {
  PAUSAR_ATE_REPOR: "pausar até repor o estoque",
  TIRAR_DA_CAMPANHA: "tirar da campanha",
  SUBIR_ROAS_ALVO: "subir o ROAS alvo",
  ANUNCIAR: "colocar numa campanha",
  SEM_DADOS: "completar custo, tarifa ou frete",
};

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export async function processarAds(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const contaId = trabalho.contaId;
  const [desempenho, pedidosDeRuptura, abertas] = await Promise.all([
    calcularDesempenhoAnuncios(contaId, new Date(agora.getTime() - 30 * DIA_MS), agora, agora),
    prisma.pedidoEntreAgentes.findMany({ where: { contaId, para: "teo", tipo: "PAUSAR_ADS_POR_RUPTURA", createdAt: { gte: new Date(agora.getTime() - 7 * DIA_MS) } }, select: { dados: true } }),
    prisma.propostaEquipeIa.findMany({ where: { contaId, agente: "teo", tipoAcao: "SUGESTAO_ADS", status: "ABERTA" }, select: { referenciaId: true } }),
  ]);
  const rupturas = new Set(pedidosDeRuptura.map((p) => String((p.dados as Record<string, unknown>).mlItemId ?? "")));
  const jaAbertas = new Set(abertas.map((a) => a.referenciaId));
  const decididos = desempenho.anuncios
    .filter((a) => !jaAbertas.has(a.mlItemId))
    .map((a) => ({
      anuncio: a,
      decisao: decidirAds({ tipo: a.recomendacao.tipo, temAds: a.gasto > 0 || rupturas.has(a.mlItemId), gasto: a.gasto, roasAlvoSugerido: a.recomendacao.roasAlvoSugerido, rupturaPedida: rupturas.has(a.mlItemId), coberturaDias: a.coberturaDias }),
    }))
    .filter((d) => d.decisao.acao !== "MANTER")
    .sort((a, b) => a.decisao.prioridade - b.decisao.prioridade || b.anuncio.gasto - a.anuncio.gasto);
  const limite = implementacaoDe("teo")?.limitesPadrao.porDia ?? 5;
  const escolhidos = decididos.slice(0, limite);
  for (const { anuncio, decisao } of escolhidos) {
    const titulo = `Ads de ${anuncio.titulo}: ${TITULO[decisao.acao]}`.slice(0, 200);
    const posicao = posicaoDoTeo(decisao.acao);
    const juncao = posicao ? await resolverConflitoAoPropor(contaId, anuncio.mlItemId, { agente: "teo", ...posicao, titulo }, agora) : { criar: true, nota: null };
    if (!juncao.criar) continue;
    await criarProposta({
      trabalho,
      agente: "teo",
      tipoAcao: "SUGESTAO_ADS",
      titulo,
      texto: rupturas.has(anuncio.mlItemId) ? "O Beto avisou que o estoque acaba em poucos dias. Pausar o anúncio no Ads evita pagar clique para um produto que vai faltar." : anuncio.recomendacao.mensagem,
      contexto: { mlItemId: anuncio.mlItemId, anuncio: anuncio.titulo, acao: decisao.acao, reduzGasto: decisao.reduzGasto, roasAlvoSugerido: anuncio.recomendacao.roasAlvoSugerido, posicao },
      memoria: [
        { rotulo: "Gasto com Ads em 30 dias", valor: reais(anuncio.gasto) },
        ...(anuncio.roas !== null ? [{ rotulo: "ROAS", valor: anuncio.roas.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) }] : []),
        ...(anuncio.recomendacao.roasEquilibrio !== null ? [{ rotulo: "ROAS de equilíbrio", valor: anuncio.recomendacao.roasEquilibrio.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) }] : []),
        ...(anuncio.lucroPorVendaDepoisDeAds !== null ? [{ rotulo: "Lucro por venda depois do Ads", valor: reais(anuncio.lucroPorVendaDepoisDeAds) }] : []),
        ...(anuncio.coberturaDias !== null ? [{ rotulo: "Estoque para", valor: `${Math.floor(anuncio.coberturaDias)} dias` }] : []),
        ...(juncao.nota ? [{ rotulo: "O Kubo juntou", valor: juncao.nota }] : []),
      ],
      motivo: anuncio.recomendacao.mensagem,
      risco: decisao.reduzGasto
        ? "O Téo está em Observa: ele não mexe no Ads. Se concordar, faça no Mercado Ads e marque que vai fazer."
        : "Aumentar gasto ou criar campanha é sempre com você. O Téo só sugere.",
      referenciaTipo: "ANUNCIO_ML",
      referenciaId: anuncio.mlItemId,
      modelo: null,
      versaoPrompt: null,
      precisaPessoa: true,
    });
  }
  await registrarEvento({ contaId, agente: "teo", tipo: "RESUMO", texto: `conferiu o Ads de ${desempenho.anuncios.length} ${desempenho.anuncios.length === 1 ? "anúncio" : "anúncios"}: ${escolhidos.length} ${escolhidos.length === 1 ? "sugestão" : "sugestões"}.`, trabalhoId: trabalho.id });
  return escolhidos.length > 0 ? { status: "ESPERANDO_PESSOA", creditosGastos: 0 } : { status: "CONCLUIDO", creditosGastos: 0 };
}

export async function analiseSemanal(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const { resumo } = await calcularDesempenhoAnuncios(trabalho.contaId, new Date(agora.getTime() - 7 * DIA_MS), agora, agora);
  const roas = resumo.roas !== null ? resumo.roas.toLocaleString("pt-BR", { maximumFractionDigits: 1 }) : "sem dado";
  await registrarEvento({
    contaId: trabalho.contaId,
    agente: "teo",
    tipo: "RESUMO",
    texto: `fechou a semana do Ads: ROAS ${roas}.`,
    custoTexto: `fechou a semana do Ads: ${reais(resumo.gasto)} de gasto, ${reais(resumo.vendasPorAds)} em vendas pelo Ads, ROAS ${roas}, ${reais(resumo.lucroDepoisDeAds)} de lucro depois do Ads.`,
    trabalhoId: trabalho.id,
  });
  return { status: "CONCLUIDO", creditosGastos: 0 };
}
