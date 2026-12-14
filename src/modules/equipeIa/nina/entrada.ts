import type { PerguntaMl } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "../acesso";
import { obterClienteMl, type ClienteMl, type PerguntaNoMl } from "../clienteMl";
import { agentesDaLoja } from "../configuracao";
import { enfileirar } from "../fila";
import { registrarEvento } from "../eventos";

export const RETENCAO_TEXTO_COMPRADOR_MS = 90 * 24 * 60 * 60 * 1000;
const SETE_DIAS_MS = 7 * 24 * 60 * 60 * 1000;

export function idDoRecurso(resource: string): string | null {
  const achado = /(\d{5,})\/?$/.exec(resource.split("?")[0] ?? "");
  return achado ? achado[1] : null;
}

export async function ninaTrabalhaNaConta(contaId: string): Promise<boolean> {
  const acesso = await obterAcessoEquipe(contaId);
  if (!acesso.disponivel) return false;
  const nina = (await agentesDaLoja(contaId)).find((a) => a.agente === "nina");
  return Boolean(nina?.ligado);
}

export async function registrarPerguntaDoMl(contaId: string, contaMlId: string, pergunta: PerguntaNoMl, agora: Date = new Date()): Promise<PerguntaMl> {
  const linha = await prisma.perguntaMl.upsert({
    where: { mercadoLivreAccountId_mlQuestionId: { mercadoLivreAccountId: contaMlId, mlQuestionId: pergunta.id } },
    create: {
      contaId,
      mercadoLivreAccountId: contaMlId,
      mlQuestionId: pergunta.id,
      mlItemId: pergunta.itemId ?? "",
      compradorId: pergunta.compradorId,
      texto: pergunta.texto,
      status: pergunta.status,
      criadaNoMlEm: pergunta.criadaEm ? new Date(pergunta.criadaEm) : agora,
      resposta: pergunta.resposta,
      respondidaEm: pergunta.status === "ANSWERED" ? agora : null,
      textoApagarEm: new Date(agora.getTime() + RETENCAO_TEXTO_COMPRADOR_MS),
    },
    update: {
      status: pergunta.status,
      ...(pergunta.resposta ? { resposta: pergunta.resposta } : {}),
      ...(pergunta.status === "ANSWERED" ? { respondidaEm: agora } : {}),
    },
  });
  if (pergunta.status !== "UNANSWERED") await encerrarPropostasDaPergunta(linha, "A pergunta foi respondida ou fechada no Mercado Livre.");
  return linha;
}

export async function encerrarPropostasDaPergunta(pergunta: Pick<PerguntaMl, "id" | "contaId">, motivo: string): Promise<number> {
  const abertas = await prisma.propostaEquipeIa.findMany({
    where: { contaId: pergunta.contaId, referenciaTipo: "PERGUNTA_ML", referenciaId: pergunta.id, status: "ABERTA" },
  });
  for (const proposta of abertas) {
    const { count } = await prisma.propostaEquipeIa.updateMany({ where: { id: proposta.id, status: "ABERTA" }, data: { status: "EXPIRADA", erro: motivo } });
    if (count === 0) continue;
    await prisma.trabalhoEquipeIa.updateMany({
      where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "NA_FILA", "EM_ANDAMENTO"] } },
      data: { status: "CANCELADO", concluidoEm: new Date(), erro: motivo },
    });
    await registrarEvento({ contaId: proposta.contaId, agente: "nina", tipo: "EXPIROU", texto: `deixou de lado: ${proposta.titulo}. ${motivo}`, propostaId: proposta.id, trabalhoId: proposta.trabalhoId });
  }
  return abertas.length;
}

export async function enfileirarResposta(pergunta: PerguntaMl, origem: "AVISO_ML" | "SISTEMA") {
  return enfileirar({
    contaId: pergunta.contaId,
    agente: "nina",
    tipo: "responder_pergunta",
    origem,
    chave: `pergunta:${pergunta.mercadoLivreAccountId}:${pergunta.mlQuestionId}`,
    titulo: (pergunta.texto ?? "Pergunta sem texto").slice(0, 160),
    referenciaTipo: "PERGUNTA_ML",
    referenciaId: pergunta.id,
    prioridade: 10,
    textoEvento: `recebeu uma pergunta: ${(pergunta.texto ?? "").slice(0, 100)}`,
  });
}

export async function receberAvisoDePergunta(contaMlId: string, resource: string, cliente: ClienteMl = obterClienteMl()): Promise<boolean> {
  const id = idDoRecurso(resource);
  if (!id) return false;
  const conta = await prisma.mercadoLivreAccount.findUnique({ where: { id: contaMlId }, select: { userId: true } });
  if (!conta || !(await ninaTrabalhaNaConta(conta.userId))) return false;
  const pergunta = await cliente.lerPergunta(contaMlId, id);
  if (!pergunta) return false;
  const linha = await registrarPerguntaDoMl(conta.userId, contaMlId, pergunta);
  if (pergunta.status !== "UNANSWERED") return false;
  await enfileirarResposta(linha, "AVISO_ML");
  return true;
}

export async function receberAvisoDeMensagem(contaMlId: string, resource: string, cliente: ClienteMl = obterClienteMl()): Promise<boolean> {
  const id = idDoRecurso(resource) ?? resource.split("/").filter(Boolean).pop() ?? null;
  if (!id) return false;
  const conta = await prisma.mercadoLivreAccount.findUnique({ where: { id: contaMlId }, select: { userId: true, mlUserId: true } });
  if (!conta || !(await ninaTrabalhaNaConta(conta.userId))) return false;
  const mensagem = await cliente.lerMensagem(contaMlId, id);
  if (!mensagem?.packId || mensagem.deUsuarioId === conta.mlUserId) return false;
  return registrarConversa(conta.userId, contaMlId, conta.mlUserId, mensagem.packId, cliente);
}

export async function registrarConversa(contaId: string, contaMlId: string, vendedorId: string, packId: string, cliente: ClienteMl, agora: Date = new Date()): Promise<boolean> {
  const conversa = await cliente.lerConversa(contaMlId, packId, vendedorId);
  if (!conversa) return false;
  const comprador = await cliente.lerCompradorDoPacote(contaMlId, packId);
  const ultima = conversa.mensagens[conversa.mensagens.length - 1] ?? null;
  const doComprador = Boolean(ultima && comprador && ultima.deUsuarioId === comprador);
  const linha = await prisma.conversaMl.upsert({
    where: { mercadoLivreAccountId_packId: { mercadoLivreAccountId: contaMlId, packId } },
    create: {
      contaId,
      mercadoLivreAccountId: contaMlId,
      packId,
      pedidoId: packId,
      compradorId: comprador,
      ultimaMensagem: ultima?.texto ?? null,
      ultimaMensagemEm: ultima?.criadaEm ? new Date(ultima.criadaEm) : agora,
      ultimaMensagemId: ultima?.id ?? null,
      ultimaDoComprador: doComprador,
      bloqueada: conversa.bloqueada,
      motivoBloqueio: conversa.motivoBloqueio,
      textoApagarEm: new Date(agora.getTime() + RETENCAO_TEXTO_COMPRADOR_MS),
    },
    update: {
      compradorId: comprador,
      ultimaMensagem: ultima?.texto ?? null,
      ultimaMensagemEm: ultima?.criadaEm ? new Date(ultima.criadaEm) : agora,
      ultimaMensagemId: ultima?.id ?? null,
      ultimaDoComprador: doComprador,
      bloqueada: conversa.bloqueada,
      motivoBloqueio: conversa.motivoBloqueio,
      textoApagarEm: new Date(agora.getTime() + RETENCAO_TEXTO_COMPRADOR_MS),
    },
  });
  if (!doComprador || conversa.bloqueada || !ultima) return false;
  await enfileirar({
    contaId,
    agente: "nina",
    tipo: "responder_mensagem",
    origem: "AVISO_ML",
    chave: `mensagem:${contaMlId}:${ultima.id || `${packId}:${ultima.criadaEm}`}`,
    titulo: `Mensagem de pós-venda: ${(ultima.texto ?? "").slice(0, 120)}`,
    referenciaTipo: "CONVERSA_ML",
    referenciaId: linha.id,
    prioridade: 8,
    textoEvento: "recebeu uma mensagem de pós-venda.",
  });
  return true;
}

export async function buscarPerguntasPendentes(contaId: string, cliente: ClienteMl = obterClienteMl(), agora: Date = new Date()): Promise<number> {
  const contas = await prisma.mercadoLivreAccount.findMany({ where: { userId: contaId, isActive: true }, select: { id: true, mlUserId: true } });
  let enfileiradas = 0;
  for (const conta of contas) {
    const perguntas = await cliente.listarPerguntasSemResposta(conta.id, conta.mlUserId, new Date(agora.getTime() - SETE_DIAS_MS));
    for (const pergunta of perguntas) {
      const linha = await registrarPerguntaDoMl(contaId, conta.id, { ...pergunta, status: "UNANSWERED" }, agora);
      const { novo } = await enfileirarResposta(linha, "SISTEMA");
      if (novo) enfileiradas++;
    }
  }
  return enfileiradas;
}

export function janelaDeQuinzeMinutos(agora: Date): string {
  return new Date(Math.floor(agora.getTime() / (15 * 60_000)) * 15 * 60_000).toISOString();
}

