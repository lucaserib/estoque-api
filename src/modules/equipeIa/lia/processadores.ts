import type { TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { criarTarefa } from "@/modules/operacao/tarefas";
import { obterAcessoEquipe } from "../acesso";
import { avisarTokenInvalido } from "../caio/processadores";
import { obterClienteMl, TokenMlInvalidoError, type AnuncioNoMl, type ClienteMl } from "../clienteMl";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { criarProposta } from "../propostas";
import { diaEmSaoPaulo } from "../rotinas/agenda";
import { descricaoPorFatos, problemasDaFicha } from "./analise";

const MAX_ANUNCIOS_POR_REVISAO = 30;

function contextoDaLia(contaId: string) {
  return { contaId, userId: contaId, nome: "Lia (Equipe IA)", papel: "ADMIN" as const, podeEditar: true, podeAdministrar: false };
}

async function respostasAprovadas(contaId: string, mlItemId: string): Promise<Array<{ pergunta: string; resposta: string }>> {
  const linhas = await prisma.perguntaMl.findMany({
    where: { contaId, mlItemId, status: "ANSWERED", resposta: { not: null } },
    orderBy: { criadaNoMlEm: "desc" },
    take: 8,
    select: { texto: true, resposta: true },
  });
  return linhas.filter((l) => l.texto && l.resposta).map((l) => ({ pergunta: String(l.texto), resposta: String(l.resposta) }));
}

async function proporDescricao(trabalho: TrabalhoEquipeIa, mlItemId: string, anuncio: AnuncioNoMl, aviso: string | null): Promise<boolean> {
  const aberta = await prisma.propostaEquipeIa.findFirst({ where: { contaId: trabalho.contaId, agente: "lia", tipoAcao: "ATUALIZAR_DESCRICAO", referenciaId: mlItemId, status: "ABERTA" }, select: { id: true } });
  if (aberta) return false;
  const texto = descricaoPorFatos(anuncio, await respostasAprovadas(trabalho.contaId, mlItemId), aviso);
  if (!texto) return false;
  await criarProposta({
    trabalho,
    agente: "lia",
    tipoAcao: "ATUALIZAR_DESCRICAO",
    titulo: `Descrição de ${anuncio.titulo}`.slice(0, 200),
    texto,
    contexto: { anuncio: anuncio.titulo, mlItemId },
    antes: { texto: anuncio.descricao },
    memoria: [
      { rotulo: "Descrição de hoje", valor: anuncio.descricao.trim() ? `${anuncio.descricao.trim().length} caracteres` : "vazia" },
      { rotulo: "Descrição nova", valor: `${texto.length} caracteres` },
      { rotulo: "De onde vem", valor: "ficha técnica, garantia e respostas já aprovadas" },
    ],
    motivo: aviso ? `O Caio pediu um aviso na descrição: ${aviso}` : "A descrição está curta e o comprador acaba perguntando o que a ficha já diz.",
    risco: "Você pode desfazer por 24 horas. A Lia não muda título, preço nem fotos.",
    referenciaTipo: "ANUNCIO_ML",
    referenciaId: mlItemId,
    modelo: null,
    versaoPrompt: null,
    precisaPessoa: true,
  });
  return true;
}

async function contaDoAnuncio(contaId: string, mlItemId: string): Promise<string | null> {
  const anuncio = await prisma.produtoMercadoLivre.findFirst({ where: { mlItemId, mercadoLivreAccount: { userId: contaId } }, select: { mercadoLivreAccountId: true } });
  return anuncio?.mercadoLivreAccountId ?? null;
}

export async function processarRevisao(trabalho: TrabalhoEquipeIa, agora: Date = new Date(), cliente: ClienteMl = obterClienteMl()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const anuncios = await prisma.produtoMercadoLivre.findMany({
    where: { mercadoLivreAccount: { userId: trabalho.contaId }, mlStatus: "active" },
    orderBy: { mlAvailableQuantity: "desc" },
    take: MAX_ANUNCIOS_POR_REVISAO,
    select: { mlItemId: true, mercadoLivreAccountId: true },
  });
  const poucasFotos: string[] = [];
  let propostas = 0;
  try {
    for (const a of anuncios) {
      const anuncio = await cliente.lerAnuncio(a.mercadoLivreAccountId, a.mlItemId);
      if (!anuncio) continue;
      const problemas = problemasDaFicha(anuncio);
      if (problemas.poucasFotos) poucasFotos.push(`${anuncio.titulo}: ${anuncio.fotos} ${anuncio.fotos === 1 ? "foto" : "fotos"}`);
      if (problemas.descricaoCurta && (await proporDescricao(trabalho, a.mlItemId, anuncio, null))) propostas++;
    }
  } catch (erro) {
    if (erro instanceof TokenMlInvalidoError) {
      await avisarTokenInvalido(trabalho.contaId, agora);
      return { status: "CANCELADO", motivo: erro.message };
    }
    throw erro;
  }
  if (poucasFotos.length > 0) {
    await criarTarefa(
      contextoDaLia(trabalho.contaId),
      { titulo: `Fotos em ${poucasFotos.length} ${poucasFotos.length === 1 ? "anúncio" : "anúncios"}`, descricao: "Anúncio com menos de 3 fotos vende menos. A Lia não cria imagem: suba as fotos no Mercado Livre.", chaveOrigem: `equipe:lia:fotos:${diaEmSaoPaulo(agora)}`, checklist: poucasFotos.slice(0, 30), prioridade: "MEDIA" },
      { origem: "EQUIPE_IA", agenteEquipe: "lia" }
    );
  }
  await registrarEvento({ contaId: trabalho.contaId, agente: "lia", tipo: "RESUMO", texto: `revisou ${anuncios.length} ${anuncios.length === 1 ? "ficha" : "fichas"}: ${propostas} ${propostas === 1 ? "descrição para aprovar" : "descrições para aprovar"} e ${poucasFotos.length} com poucas fotos.`, trabalhoId: trabalho.id });
  return propostas > 0 ? { status: "ESPERANDO_PESSOA", creditosGastos: 0 } : { status: "CONCLUIDO", creditosGastos: 0 };
}

export async function processarPedidoFicha(trabalho: TrabalhoEquipeIa, agora: Date = new Date(), cliente: ClienteMl = obterClienteMl()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  let pedido: { tipo?: string; dados?: Record<string, unknown> } = {};
  try {
    pedido = JSON.parse(trabalho.instrucao ?? "{}");
  } catch {
    return { status: "CANCELADO", motivo: "Pedido sem dados." };
  }
  const mlItemId = typeof pedido.dados?.mlItemId === "string" ? pedido.dados.mlItemId : trabalho.referenciaId;
  if (!mlItemId) return { status: "CANCELADO", motivo: "Pedido sem anúncio." };
  const contaMlId = await contaDoAnuncio(trabalho.contaId, mlItemId);
  if (!contaMlId) return { status: "CANCELADO", motivo: "O anúncio não está na loja." };

  if (pedido.tipo === "FICHA_INCOMPLETA") {
    const atributo = String(pedido.dados?.atributo ?? "o dado que falta").slice(0, 60);
    const vezes = Number(pedido.dados?.perguntasIguais ?? 0);
    await criarTarefa(
      contextoDaLia(trabalho.contaId),
      {
        titulo: `Informar ${atributo} no anúncio ${mlItemId}`,
        descricao: `A Nina viu ${vezes || "várias"} perguntas iguais sobre ${atributo}. A Lia não inventa o dado: complete o atributo no Mercado Livre e a pergunta para de chegar.`,
        chaveOrigem: `equipe:lia:atributo:${mlItemId}:${atributo.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}`,
        prioridade: "MEDIA",
        vinculo: { tipo: "ANUNCIO_ML", id: mlItemId, rotulo: mlItemId, href: `/anuncios?anuncio=${mlItemId}` },
      },
      { origem: "EQUIPE_IA", agenteEquipe: "lia" }
    );
    return { status: "CONCLUIDO", creditosGastos: 0 };
  }

  try {
    const anuncio = await cliente.lerAnuncio(contaMlId, mlItemId);
    if (!anuncio) return { status: "CANCELADO", motivo: "O anúncio saiu do Mercado Livre." };
    const aviso = typeof pedido.dados?.aviso === "string" ? pedido.dados.aviso : null;
    return (await proporDescricao(trabalho, mlItemId, anuncio, aviso)) ? { status: "ESPERANDO_PESSOA", creditosGastos: 0 } : { status: "CONCLUIDO", creditosGastos: 0 };
  } catch (erro) {
    if (erro instanceof TokenMlInvalidoError) {
      await avisarTokenInvalido(trabalho.contaId, agora);
      return { status: "CANCELADO", motivo: erro.message };
    }
    throw erro;
  }
}
