import { Prisma, type PropostaEquipeIa, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar, SemPermissaoError } from "@/lib/permissoes";
import { removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import { removerDadosPessoais } from "@/modules/ia/seguranca";
import { AGENTES, ehAgente, type IdAgente } from "./agentes";
import { obterAcessoEquipe } from "./acesso";
import { obterClienteMl, TempoEsgotadoMlError, type ClienteMl, type RespostaEscrita } from "./clienteMl";
import { escritaNoMlLigada } from "./config";
import { agentesDaLoja, obterConfiguracaoDaLoja } from "./configuracao";
import { registrarEvento } from "./eventos";
import { acaoExecutavel, acaoProibida, decidirCaminho } from "./politica";
import { registrarPasso } from "./rastro";
import { atualizarResumoDoDia } from "./resumoDiario";
import { lembrarRespostaAprovada } from "./conhecimento/memoria";

export const LIMITE_RESPOSTA_PERGUNTA = 2000;
export const LIMITE_MENSAGEM_POS_VENDA = 350;
export const LIMITE_MENSAGEM_RECLAMACAO = 1000;
export const LIMITE_DESCRICAO_ANUNCIO = 5000;
const DESFAZER_MS = 24 * 60 * 60 * 1000;

export type StatusExecucao = "EXECUTADA" | "SIMULADA" | "EXPIRADA" | "RECUSADA" | "FALHOU" | "REPETIDA";

export interface ResultadoExecucao {
  status: StatusExecucao;
  mensagem: string;
}

export interface Aprovador {
  id: string;
  role: UserRole;
}

export interface OpcoesExecucao {
  aprovador?: Aprovador | null;
  textoAjustado?: string | null;
  agora?: Date;
  cliente?: ClienteMl;
  esperaConferenciaMs?: number[];
}

const STATUS_FINAIS = new Set(["EXECUTADA", "SIMULADA", "EXPIRADA", "RECUSADA", "DESFEITA", "FALHOU", "SUBSTITUIDA"]);

interface Alvo {
  tipo: "PERGUNTA" | "MENSAGEM" | "RECLAMACAO" | "DESCRICAO";
  textoAnterior?: string;
  contaMlId: string;
  vendedorId: string;
  externoId: string;
  compradorId: string | null;
  limite: number;
  linhaId: string;
}

async function alvoDaProposta(proposta: PropostaEquipeIa): Promise<Alvo | null> {
  if (proposta.referenciaTipo === "PERGUNTA_ML" && proposta.referenciaId) {
    const pergunta = await prisma.perguntaMl.findFirst({ where: { id: proposta.referenciaId, contaId: proposta.contaId } });
    if (!pergunta) return null;
    const conta = await prisma.mercadoLivreAccount.findFirst({ where: { id: pergunta.mercadoLivreAccountId, userId: proposta.contaId } });
    if (!conta) return null;
    return {
      tipo: "PERGUNTA",
      contaMlId: conta.id,
      vendedorId: conta.mlUserId,
      externoId: pergunta.mlQuestionId,
      compradorId: pergunta.compradorId,
      limite: LIMITE_RESPOSTA_PERGUNTA,
      linhaId: pergunta.id,
    };
  }
  if (proposta.referenciaTipo === "CONVERSA_ML" && proposta.referenciaId) {
    const conversa = await prisma.conversaMl.findFirst({ where: { id: proposta.referenciaId, contaId: proposta.contaId } });
    if (!conversa || !conversa.compradorId) return null;
    const conta = await prisma.mercadoLivreAccount.findFirst({ where: { id: conversa.mercadoLivreAccountId, userId: proposta.contaId } });
    if (!conta) return null;
    return {
      tipo: "MENSAGEM",
      contaMlId: conta.id,
      vendedorId: conta.mlUserId,
      externoId: conversa.packId,
      compradorId: conversa.compradorId,
      limite: LIMITE_MENSAGEM_POS_VENDA,
      linhaId: conversa.id,
    };
  }
  if (proposta.referenciaTipo === "ANUNCIO_ML" && proposta.referenciaId && proposta.tipoAcao === "ATUALIZAR_DESCRICAO") {
    const anuncio = await prisma.produtoMercadoLivre.findFirst({
      where: { mlItemId: proposta.referenciaId, mercadoLivreAccount: { userId: proposta.contaId } },
      select: { id: true, mlItemId: true, mercadoLivreAccount: { select: { id: true, mlUserId: true } } },
    });
    if (!anuncio) return null;
    const antes = (proposta.antes ?? {}) as Record<string, unknown>;
    return {
      tipo: "DESCRICAO",
      contaMlId: anuncio.mercadoLivreAccount.id,
      vendedorId: anuncio.mercadoLivreAccount.mlUserId,
      externoId: anuncio.mlItemId,
      compradorId: null,
      limite: LIMITE_DESCRICAO_ANUNCIO,
      linhaId: anuncio.id,
      textoAnterior: typeof antes.texto === "string" ? antes.texto : "",
    };
  }
  if (proposta.referenciaTipo === "RECLAMACAO_ML" && proposta.referenciaId) {
    const reclamacao = await prisma.reclamacaoMl.findFirst({ where: { id: proposta.referenciaId, contaId: proposta.contaId } });
    if (!reclamacao) return null;
    const conta = await prisma.mercadoLivreAccount.findFirst({ where: { id: reclamacao.mercadoLivreAccountId, userId: proposta.contaId } });
    if (!conta) return null;
    return {
      tipo: "RECLAMACAO",
      contaMlId: conta.id,
      vendedorId: conta.mlUserId,
      externoId: reclamacao.claimId,
      compradorId: null,
      limite: LIMITE_MENSAGEM_RECLAMACAO,
      linhaId: reclamacao.id,
    };
  }
  return null;
}

async function aindaPrecisaResposta(cliente: ClienteMl, alvo: Alvo, textoEnviado: string | null): Promise<{ precisa: boolean; jaTemNossoTexto: boolean; motivo: string | null }> {
  if (alvo.tipo === "PERGUNTA") {
    const pergunta = await cliente.lerPergunta(alvo.contaMlId, alvo.externoId);
    if (!pergunta) return { precisa: false, jaTemNossoTexto: false, motivo: "A pergunta saiu do Mercado Livre." };
    if (pergunta.status === "UNANSWERED") return { precisa: true, jaTemNossoTexto: false, motivo: null };
    const nosso = Boolean(textoEnviado && pergunta.resposta && pergunta.resposta.trim() === textoEnviado.trim());
    return { precisa: false, jaTemNossoTexto: nosso, motivo: nosso ? null : "A pergunta já foi respondida ou fechada no Mercado Livre." };
  }
  if (alvo.tipo === "DESCRICAO") {
    const anuncio = await cliente.lerAnuncio(alvo.contaMlId, alvo.externoId);
    if (!anuncio) return { precisa: false, jaTemNossoTexto: false, motivo: "O anúncio saiu do Mercado Livre." };
    const atual = anuncio.descricao.trim();
    if (textoEnviado && atual === textoEnviado.trim()) return { precisa: false, jaTemNossoTexto: true, motivo: null };
    if (atual !== (alvo.textoAnterior ?? "").trim()) return { precisa: false, jaTemNossoTexto: false, motivo: "A descrição mudou desde a proposta. A Lia faz uma nova revisão." };
    return { precisa: true, jaTemNossoTexto: false, motivo: null };
  }
  if (alvo.tipo === "RECLAMACAO") {
    const reclamacao = await cliente.lerReclamacao(alvo.contaMlId, alvo.externoId);
    if (!reclamacao) return { precisa: false, jaTemNossoTexto: false, motivo: "A reclamação saiu do Mercado Livre." };
    const nossa = Boolean(textoEnviado && reclamacao.mensagens.some((m) => m.de === "VENDEDOR" && m.texto.trim() === textoEnviado.trim()));
    if (nossa) return { precisa: false, jaTemNossoTexto: true, motivo: null };
    if (reclamacao.status !== "opened") return { precisa: false, jaTemNossoTexto: false, motivo: "A reclamação já foi encerrada no Mercado Livre." };
    if (!reclamacao.podeEnviarMensagem) return { precisa: false, jaTemNossoTexto: false, motivo: "O Mercado Livre não aceita mais mensagem nesta reclamação." };
    return { precisa: true, jaTemNossoTexto: false, motivo: null };
  }
  const conversa = await cliente.lerConversa(alvo.contaMlId, alvo.externoId, alvo.vendedorId);
  if (!conversa) return { precisa: false, jaTemNossoTexto: false, motivo: "A conversa não está mais disponível." };
  if (conversa.bloqueada) return { precisa: false, jaTemNossoTexto: false, motivo: `O Mercado Livre bloqueou a conversa (${conversa.motivoBloqueio ?? "sem motivo"}).` };
  const ultima = conversa.mensagens[conversa.mensagens.length - 1];
  const nosso = Boolean(textoEnviado && conversa.mensagens.some((m) => m.deUsuarioId === alvo.vendedorId && m.texto.trim() === textoEnviado.trim()));
  if (nosso) return { precisa: false, jaTemNossoTexto: true, motivo: null };
  if (!ultima || ultima.deUsuarioId !== alvo.compradorId) {
    return { precisa: false, jaTemNossoTexto: false, motivo: "A última mensagem da conversa não é mais do comprador." };
  }
  return { precisa: true, jaTemNossoTexto: false, motivo: null };
}

function textoDaProposta(proposta: PropostaEquipeIa, ajustado: string | null | undefined): string {
  if (ajustado && ajustado.trim()) return ajustado.trim();
  const depois = (proposta.depois ?? {}) as Record<string, unknown>;
  return typeof depois.texto === "string" ? depois.texto.trim() : "";
}

async function marcar(proposta: PropostaEquipeIa, status: "EXPIRADA" | "FALHOU" | "RECUSADA", erro: string, tipoEvento: "EXPIROU" | "FALHOU") {
  await prisma.propostaEquipeIa.updateMany({
    where: { id: proposta.id, status: { in: ["ABERTA", "APROVADA", "AJUSTADA"] } },
    data: { status, erro: erro.slice(0, 500) },
  });
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } },
    data: { status: tipoEvento === "EXPIROU" ? "CANCELADO" : "FALHOU", concluidoEm: new Date(), erro: erro.slice(0, 500) },
  });
  await registrarEvento({
    contaId: proposta.contaId,
    agente: proposta.agente as IdAgente,
    tipo: tipoEvento,
    texto: tipoEvento === "EXPIROU" ? `deixou de lado: ${proposta.titulo}. ${erro}` : `não conseguiu enviar: ${proposta.titulo}. ${erro}`,
    trabalhoId: proposta.trabalhoId,
    propostaId: proposta.id,
  });
}

async function enviar(cliente: ClienteMl, alvo: Alvo, texto: string): Promise<RespostaEscrita> {
  if (alvo.tipo === "RECLAMACAO") return cliente.enviarMensagemNaReclamacao(alvo.contaMlId, alvo.externoId, texto);
  if (alvo.tipo === "DESCRICAO") return cliente.atualizarDescricao(alvo.contaMlId, alvo.externoId, texto);
  return alvo.tipo === "PERGUNTA"
    ? cliente.responderPergunta(alvo.contaMlId, alvo.externoId, texto)
    : cliente.enviarMensagem(alvo.contaMlId, alvo.externoId, alvo.vendedorId, alvo.compradorId!, texto);
}

function esperar(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function resumoDaResposta(corpo: unknown): Prisma.InputJsonValue {
  const limpo = removerDadosPessoais(corpo);
  const texto = removerSegredosDoTexto(JSON.stringify(limpo ?? null) ?? "null").slice(0, 1500);
  return { resumo: texto };
}

export async function executar(propostaId: string, opcoes: OpcoesExecucao = {}): Promise<ResultadoExecucao> {
  const inicio = new Date();
  const resultado = await executarSemRastro(propostaId, opcoes);
  const proposta = await prisma.propostaEquipeIa.findUnique({
    where: { id: propostaId },
    select: { trabalhoId: true, contaId: true, tipoAcao: true, depois: true, valorAjustado: true, referenciaId: true },
  });
  if (proposta && proposta.tipoAcao === "RESPONDER_PERGUNTA" && (resultado.status === "EXECUTADA" || resultado.status === "SIMULADA")) {
    const depois = (proposta.depois ?? {}) as Record<string, unknown>;
    const ajustado = (proposta.valorAjustado ?? null) as Record<string, unknown> | null;
    const pergunta = proposta.referenciaId ? await prisma.perguntaMl.findUnique({ where: { id: proposta.referenciaId }, select: { textoApagarEm: true } }) : null;
    await lembrarRespostaAprovada({
      contaId: proposta.contaId,
      propostaId,
      pergunta: String(depois.pergunta ?? ""),
      resposta: String(ajustado?.texto ?? depois.texto ?? ""),
      validoAte: pergunta?.textoApagarEm ?? null,
    }).catch(() => undefined);
  }
  if (proposta) {
    const execucao = await prisma.execucaoMl.findFirst({ where: { propostaId }, orderBy: { createdAt: "desc" }, select: { httpStatus: true } });
    await registrarPasso({
      trabalhoId: proposta.trabalhoId,
      contaId: proposta.contaId,
      tipo: "EXECUCAO",
      inicio,
      duracaoMs: Date.now() - inicio.getTime(),
      ok: resultado.status === "EXECUTADA" || resultado.status === "SIMULADA",
      resumo: `${proposta.tipoAcao} ${resultado.status}${execucao?.httpStatus ? ` · HTTP ${execucao.httpStatus}` : ""}${opcoes.aprovador ? " · aprovada por pessoa" : " · dentro do limite"}`,
    });
    await atualizarResumoDoDia(proposta.contaId, opcoes.agora ?? new Date()).catch(() => undefined);
  }
  return resultado;
}

async function executarSemRastro(propostaId: string, opcoes: OpcoesExecucao): Promise<ResultadoExecucao> {
  const agora = opcoes.agora ?? new Date();
  const cliente = opcoes.cliente ?? obterClienteMl();
  const proposta = await prisma.propostaEquipeIa.findUnique({ where: { id: propostaId } });
  if (!proposta) return { status: "RECUSADA", mensagem: "Proposta não encontrada." };
  if (STATUS_FINAIS.has(proposta.status)) return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };
  if (!ehAgente(proposta.agente)) return { status: "RECUSADA", mensagem: "Agente desconhecido." };
  const agente = proposta.agente;

  if (acaoProibida(proposta.tipoAcao) || !acaoExecutavel(proposta.tipoAcao)) {
    return { status: "RECUSADA", mensagem: "A equipe nunca faz esta ação. Ela fica pronta para você fazer no Mercado Livre." };
  }

  const acesso = await obterAcessoEquipe(proposta.contaId, agora);
  if (!acesso.disponivel) return { status: "RECUSADA", mensagem: acesso.texto ?? "A Equipe IA não está disponível." };
  const config = await obterConfiguracaoDaLoja(proposta.contaId);
  if (config.pausada || config.pausadaPeloAdminEm) return { status: "RECUSADA", mensagem: "A equipe está pausada." };
  const estado = (await agentesDaLoja(proposta.contaId)).find((a) => a.agente === agente);
  if (!estado) return { status: "RECUSADA", mensagem: `${AGENTES[agente].nome} está fora da equipe agora. Ligue na Sala de comando para aprovar.` };
  const terminaTrabalhoDeAntes = Boolean(opcoes.aprovador) && estado.ligadoNaLoja && !estado.noPlano;
  if (!estado.ligado && !terminaTrabalhoDeAntes) return { status: "RECUSADA", mensagem: `${AGENTES[agente].nome} está fora da equipe agora. Ligue na Sala de comando para aprovar.` };
  if (estado.nivel === "OBSERVA") return { status: "RECUSADA", mensagem: "No nível Observa a equipe só mostra o que faria." };

  if (opcoes.aprovador) {
    if (!podeEditar(opcoes.aprovador.role, AGENTES[agente].permissaoAprovar)) throw new SemPermissaoError(AGENTES[agente].permissaoAprovar);
  } else if (decidirCaminho({ nivel: estado.nivel, tipoAcao: proposta.tipoAcao, dentroDoLimite: true }) !== "EXECUTAR") {
    return { status: "RECUSADA", mensagem: "Fora do limite: a proposta espera o seu ok." };
  }

  if (proposta.expiraEm && proposta.expiraEm.getTime() < agora.getTime()) {
    await marcar(proposta, "EXPIRADA", "O prazo da proposta acabou.", "EXPIROU");
    return { status: "EXPIRADA", mensagem: "O prazo da proposta acabou." };
  }

  const alvo = await alvoDaProposta(proposta);
  if (!alvo) {
    await marcar(proposta, "EXPIRADA", "O que esta proposta respondia não existe mais.", "EXPIROU");
    return { status: "EXPIRADA", mensagem: "O que esta proposta respondia não existe mais." };
  }
  const texto = textoDaProposta(proposta, opcoes.textoAjustado);
  if (!texto) return { status: "RECUSADA", mensagem: "A resposta está vazia." };
  if (texto.length > alvo.limite) return { status: "RECUSADA", mensagem: `A resposta passa de ${alvo.limite} caracteres, o limite do Mercado Livre.` };

  const antes = await aindaPrecisaResposta(cliente, alvo, null);
  if (!antes.precisa) {
    const motivo = antes.motivo ?? "Nada mais a responder.";
    await marcar(proposta, "EXPIRADA", motivo, "EXPIROU");
    return { status: "EXPIRADA", mensagem: motivo };
  }

  const ajustada = Boolean(opcoes.textoAjustado && opcoes.textoAjustado.trim() && opcoes.textoAjustado.trim() !== textoDaProposta(proposta, null));
  const { count } = await prisma.propostaEquipeIa.updateMany({
    where: { id: proposta.id, status: "ABERTA" },
    data: {
      status: ajustada ? "AJUSTADA" : "APROVADA",
      decididaPorId: opcoes.aprovador?.id ?? null,
      decididaEm: agora,
      ...(ajustada ? { valorAjustado: { texto } } : {}),
    },
  });
  if (count === 0) return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };

  const recurso =
    alvo.tipo === "PERGUNTA" ? "/answers" : alvo.tipo === "RECLAMACAO" ? "/post-purchase/v1/claims/{claim}/actions/send-message" : alvo.tipo === "DESCRICAO" ? "/items/{item}/description" : `/messages/packs/{pack}/sellers/{seller}`;
  const metodo = alvo.tipo === "DESCRICAO" ? "PUT" : "POST";
  const corpo = { tipo: alvo.tipo, externoId: alvo.externoId, texto };
  const anteriores = await prisma.execucaoMl.count({ where: { propostaId: proposta.id } });
  const chave = anteriores === 0 ? `proposta:${proposta.id}` : `proposta:${proposta.id}:${anteriores + 1}`;

  if (!escritaNoMlLigada()) {
    try {
      await prisma.execucaoMl.create({ data: { contaId: proposta.contaId, propostaId: proposta.id, metodo, recurso, corpo, status: "SIMULADA", chaveIdempotencia: chave } });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };
      throw error;
    }
    await prisma.propostaEquipeIa.update({ where: { id: proposta.id }, data: { status: "SIMULADA", executadaEm: agora } });
    await concluirTrabalho(proposta.trabalhoId, agora);
    await registrarEvento({
      contaId: proposta.contaId,
      agente,
      tipo: "SIMULADO",
      texto: `deixou a resposta pronta, sem enviar (a escrita no Mercado Livre está desligada): ${proposta.titulo}`,
      trabalhoId: proposta.trabalhoId,
      propostaId: proposta.id,
    });
    return { status: "SIMULADA", mensagem: "Escrita no Mercado Livre desligada: a resposta foi registrada como simulação e nada foi enviado." };
  }

  let execucao;
  try {
    execucao = await prisma.execucaoMl.create({
      data: { contaId: proposta.contaId, propostaId: proposta.id, metodo, recurso, corpo, status: "ENVIANDO", chaveIdempotencia: chave },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };
    throw error;
  }

  let resposta: RespostaEscrita | null = null;
  let publicadaPorReleitura = false;
  for (let tentativa = 1; tentativa <= 2 && !resposta && !publicadaPorReleitura; tentativa++) {
    try {
      await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { tentativas: tentativa } });
      resposta = await enviar(cliente, alvo, texto);
    } catch (error) {
      if (!(error instanceof TempoEsgotadoMlError)) throw error;
      const releitura = await aindaPrecisaResposta(cliente, alvo, texto);
      if (releitura.jaTemNossoTexto) publicadaPorReleitura = true;
      else if (!releitura.precisa) {
        await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "FALHOU", erro: releitura.motivo } });
        await marcar(proposta, "EXPIRADA", releitura.motivo ?? "Nada mais a responder.", "EXPIROU");
        return { status: "EXPIRADA", mensagem: releitura.motivo ?? "Nada mais a responder." };
      }
    }
  }

  if (!publicadaPorReleitura && (!resposta || resposta.status >= 400)) {
    const erro = resposta
      ? `O Mercado Livre recusou (${resposta.status}): ${removerSegredosDoTexto(String((resposta.corpo as Record<string, unknown> | null)?.message ?? "")).slice(0, 200)}`
      : "O Mercado Livre não respondeu depois de duas tentativas.";
    await prisma.execucaoMl.update({
      where: { id: execucao.id },
      data: { status: "FALHOU", httpStatus: resposta?.status ?? null, erro, respostaResumo: resposta ? resumoDaResposta(resposta.corpo) : undefined },
    });
    await marcar(proposta, "FALHOU", erro, "FALHOU");
    return { status: "FALHOU", mensagem: erro };
  }

  let conferida = publicadaPorReleitura;
  for (const espera of opcoes.esperaConferenciaMs ?? [400, 1500]) {
    if (conferida) break;
    const releitura = await aindaPrecisaResposta(cliente, alvo, texto);
    conferida = releitura.jaTemNossoTexto;
    if (!conferida) await esperar(espera);
  }
  if (!conferida) conferida = (await aindaPrecisaResposta(cliente, alvo, texto)).jaTemNossoTexto;

  await prisma.execucaoMl.update({
    where: { id: execucao.id },
    data: {
      status: conferida ? "CONFERIDA" : "SEM_CONFERENCIA",
      httpStatus: resposta?.status ?? null,
      conferidoEm: conferida ? new Date() : null,
      respostaResumo: resposta ? resumoDaResposta(resposta.corpo) : { resumo: "publicada, confirmada na releitura" },
    },
  });
  await prisma.propostaEquipeIa.update({ where: { id: proposta.id }, data: { status: "EXECUTADA", executadaEm: new Date(), ...(alvo.tipo === "DESCRICAO" ? { desfazerAte: new Date(Date.now() + DESFAZER_MS) } : {}) } });
  if (alvo.tipo === "PERGUNTA") {
    await prisma.perguntaMl.update({ where: { id: alvo.linhaId }, data: { status: "ANSWERED", resposta: texto, respondidaEm: new Date(), respondidaPeloSkubo: true } });
  } else if (alvo.tipo === "MENSAGEM") {
    await prisma.conversaMl.update({ where: { id: alvo.linhaId }, data: { ultimaDoComprador: false } });
  }
  await concluirTrabalho(proposta.trabalhoId, new Date());
  await registrarEvento({
    contaId: proposta.contaId,
    agente,
    tipo: "EXECUTADO",
    texto: conferida
      ? `${alvo.tipo === "PERGUNTA" ? "respondeu" : alvo.tipo === "RECLAMACAO" ? "respondeu na reclamação" : alvo.tipo === "DESCRICAO" ? "publicou a descrição nova" : "mandou a mensagem"}: ${proposta.titulo}`
      : `enviou, e o Mercado Livre ainda não mostrou: ${proposta.titulo}`,
    trabalhoId: proposta.trabalhoId,
    propostaId: proposta.id,
  });
  return {
    status: "EXECUTADA",
    mensagem: conferida ? "Feito. A resposta já aparece no Mercado Livre." : "Enviada. O Mercado Livre ainda não mostrou a resposta na releitura.",
  };
}

async function concluirTrabalho(trabalhoId: string, agora: Date) {
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } },
    data: { status: "CONCLUIDO", concluidoEm: agora, travadoAte: null },
  });
}

export async function recusarProposta(propostaId: string, contaId: string, autor: Aprovador, motivo: string, agora: Date = new Date()): Promise<ResultadoExecucao> {
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: propostaId, contaId } });
  if (!proposta || !ehAgente(proposta.agente)) return { status: "RECUSADA", mensagem: "Proposta não encontrada." };
  if (!podeEditar(autor.role, AGENTES[proposta.agente].permissaoAprovar)) throw new SemPermissaoError(AGENTES[proposta.agente].permissaoAprovar);
  const { count } = await prisma.propostaEquipeIa.updateMany({
    where: { id: propostaId, status: "ABERTA" },
    data: { status: "RECUSADA", decididaPorId: autor.id, decididaEm: agora, motivoRecusa: motivo.trim().slice(0, 300) || "Sem motivo" },
  });
  if (count === 0) return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } },
    data: { status: "CANCELADO", concluidoEm: agora, erro: `Recusada: ${motivo.slice(0, 200)}` },
  });
  await registrarEvento({
    contaId,
    agente: proposta.agente,
    tipo: "RECUSADO",
    texto: "anotou a recusa para não repetir a sugestão.",
    trabalhoId: proposta.trabalhoId,
    propostaId: proposta.id,
    dados: { motivo: motivo.slice(0, 200) },
  });
  return { status: "RECUSADA", mensagem: "Recusada. A equipe não repete a sugestão." };
}

export type ResultadoNovaTentativa = "REENVIADA" | "DEVOLVIDA" | "JA_PUBLICADA" | "NAO_PRECISA" | "NAO_PERMITIDA";

const MINUTOS_PARA_ENVIO_PRESO = 10;

export function execucaoPodeTentarDeNovo(execucao: { status: string; updatedAt: Date }, agora: Date = new Date()): boolean {
  if (execucao.status === "FALHOU") return true;
  return execucao.status === "ENVIANDO" && agora.getTime() - execucao.updatedAt.getTime() > MINUTOS_PARA_ENVIO_PRESO * 60_000;
}

async function reabrirProposta(proposta: PropostaEquipeIa, texto: string, agora: Date): Promise<boolean> {
  const { count } = await prisma.propostaEquipeIa.updateMany({
    where: { id: proposta.id, status: { in: ["FALHOU", "APROVADA", "AJUSTADA"] } },
    data: { status: "ABERTA", decididaPorId: null, decididaEm: null, erro: null, depois: { ...((proposta.depois ?? {}) as Record<string, unknown>), texto } },
  });
  if (count === 0) return false;
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: proposta.trabalhoId },
    data: { status: "ESPERANDO_PESSOA", concluidoEm: null, erro: null, updatedAt: agora },
  });
  return true;
}

export async function tentarDeNovoExecucao(
  execucaoId: string,
  opcoes: { cliente?: ClienteMl; agora?: Date; esperaConferenciaMs?: number[] } = {}
): Promise<{ resultado: ResultadoNovaTentativa; mensagem: string; execucao?: ResultadoExecucao }> {
  const agora = opcoes.agora ?? new Date();
  const cliente = opcoes.cliente ?? obterClienteMl();
  const execucao = await prisma.execucaoMl.findUnique({ where: { id: execucaoId } });
  if (!execucao || !execucaoPodeTentarDeNovo(execucao, agora)) {
    return { resultado: "NAO_PERMITIDA", mensagem: "Só dá para tentar de novo um envio que falhou ou ficou preso." };
  }
  const proposta = await prisma.propostaEquipeIa.findUnique({ where: { id: execucao.propostaId } });
  const alvo = proposta ? await alvoDaProposta(proposta) : null;
  if (!proposta || !alvo) {
    await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "FALHOU", erro: "O que a proposta respondia não existe mais." } });
    return { resultado: "NAO_PRECISA", mensagem: "O que a proposta respondia não existe mais." };
  }
  const texto = typeof (execucao.corpo as Record<string, unknown>)?.texto === "string" ? String((execucao.corpo as Record<string, unknown>).texto) : "";
  const releitura = await aindaPrecisaResposta(cliente, alvo, texto);

  if (releitura.jaTemNossoTexto) {
    await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "CONFERIDA", conferidoEm: agora, erro: null } });
    await prisma.propostaEquipeIa.update({ where: { id: proposta.id }, data: { status: "EXECUTADA", executadaEm: proposta.executadaEm ?? agora, erro: null } });
    if (alvo.tipo === "PERGUNTA") {
      await prisma.perguntaMl.update({ where: { id: alvo.linhaId }, data: { status: "ANSWERED", resposta: texto, respondidaEm: agora, respondidaPeloSkubo: true } });
    }
    await prisma.trabalhoEquipeIa.updateMany({ where: { id: proposta.trabalhoId }, data: { status: "CONCLUIDO", concluidoEm: agora, erro: null } });
    return { resultado: "JA_PUBLICADA", mensagem: "A resposta já estava no Mercado Livre. O Skubo só acertou o registro." };
  }
  if (!releitura.precisa) {
    await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "FALHOU", erro: releitura.motivo } });
    return { resultado: "NAO_PRECISA", mensagem: releitura.motivo ?? "Nada mais a responder." };
  }

  const falhaTecnica = execucao.status === "ENVIANDO" || execucao.httpStatus === null || execucao.httpStatus >= 500 || execucao.httpStatus === 429;
  if (!falhaTecnica) {
    await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "DEVOLVIDA" } });
    await reabrirProposta(proposta, texto, agora);
    await registrarEvento({
      contaId: proposta.contaId,
      agente: proposta.agente as IdAgente,
      tipo: "ESPERANDO_PESSOA",
      texto: `devolveu para você: o Mercado Livre recusou a resposta de "${proposta.titulo}". Ajuste o texto e aprove de novo.`,
      trabalhoId: proposta.trabalhoId,
      propostaId: proposta.id,
    });
    return { resultado: "DEVOLVIDA", mensagem: "O Mercado Livre recusou o conteúdo. A proposta voltou para Aprovações da loja para ajustar o texto." };
  }

  const decisor = proposta.decididaPorId ? await prisma.user.findUnique({ where: { id: proposta.decididaPorId }, select: { id: true, role: true } }) : null;
  const ajustada = proposta.status === "AJUSTADA" || Boolean(proposta.valorAjustado);
  await prisma.execucaoMl.update({ where: { id: execucao.id }, data: { status: "SUBSTITUIDA" } });
  if (!(await reabrirProposta(proposta, ajustada ? textoDaProposta(proposta, null) : texto, agora))) {
    return { resultado: "NAO_PERMITIDA", mensagem: "A proposta mudou de situação enquanto isso." };
  }
  try {
    const nova = await executar(proposta.id, {
      aprovador: decisor ?? null,
      textoAjustado: ajustada ? texto : null,
      agora,
      cliente,
      esperaConferenciaMs: opcoes.esperaConferenciaMs,
    });
    return { resultado: "REENVIADA", mensagem: nova.mensagem, execucao: nova };
  } catch (error) {
    if (error instanceof SemPermissaoError) {
      return { resultado: "DEVOLVIDA", mensagem: "Quem aprovou não pode mais aprovar. A proposta voltou para Aprovações da loja." };
    }
    throw error;
  }
}

export interface ResultadoDesfazer {
  status: "DESFEITA" | "RECUSADA";
  mensagem: string;
}

export async function desfazer(contaId: string, propostaId: string, autor: Aprovador, opcoes: { agora?: Date; cliente?: ClienteMl } = {}): Promise<ResultadoDesfazer> {
  const agora = opcoes.agora ?? new Date();
  const cliente = opcoes.cliente ?? obterClienteMl();
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: propostaId, contaId } });
  if (!proposta || !ehAgente(proposta.agente) || proposta.tipoAcao !== "ATUALIZAR_DESCRICAO") return { status: "RECUSADA", mensagem: "Esta proposta não tem desfazer." };
  if (!podeEditar(autor.role, AGENTES[proposta.agente].permissaoAprovar)) throw new SemPermissaoError(AGENTES[proposta.agente].permissaoAprovar);
  if (proposta.status !== "EXECUTADA" || !proposta.desfazerAte || proposta.desfazerAte.getTime() < agora.getTime()) return { status: "RECUSADA", mensagem: "O prazo de 24 horas para desfazer acabou." };
  const alvo = await alvoDaProposta(proposta);
  if (!alvo) return { status: "RECUSADA", mensagem: "O anúncio não está mais na loja." };
  const nosso = textoDaProposta(proposta, (proposta.valorAjustado as Record<string, unknown> | null)?.texto as string | undefined);
  const anuncio = await cliente.lerAnuncio(alvo.contaMlId, alvo.externoId);
  if (!anuncio || anuncio.descricao.trim() !== nosso.trim()) return { status: "RECUSADA", mensagem: "A descrição mudou depois da Lia. Não desfiz para não apagar essa mudança." };
  const { count } = await prisma.propostaEquipeIa.updateMany({ where: { id: proposta.id, status: "EXECUTADA" }, data: { status: "DESFEITA", desfeitaEm: agora } });
  if (count === 0) return { status: "RECUSADA", mensagem: "Já foi desfeita." };
  const anterior = alvo.textoAnterior ?? "";
  if (escritaNoMlLigada()) {
    const resposta = await cliente.atualizarDescricao(alvo.contaMlId, alvo.externoId, anterior);
    await prisma.execucaoMl.create({ data: { contaId, propostaId: proposta.id, metodo: "PUT", recurso: "/items/{item}/description", corpo: { desfazer: true }, status: resposta.status < 300 ? "CONFERIDA" : "FALHOU", chaveIdempotencia: `desfazer:${proposta.id}`, httpStatus: resposta.status } });
    if (resposta.status >= 300) {
      await prisma.propostaEquipeIa.update({ where: { id: proposta.id }, data: { status: "EXECUTADA", desfeitaEm: null } });
      return { status: "RECUSADA", mensagem: `O Mercado Livre recusou (HTTP ${resposta.status}). A descrição da Lia continua no anúncio.` };
    }
  }
  await registrarEvento({ contaId, agente: proposta.agente, tipo: "DESFEITO", texto: `voltou a descrição de antes: ${proposta.titulo}`, trabalhoId: proposta.trabalhoId, propostaId: proposta.id });
  return { status: "DESFEITA", mensagem: "A descrição de antes voltou para o anúncio." };
}

export function podeDesfazer(tipoAcao: string): boolean {
  return tipoAcao !== "RESPONDER_PERGUNTA" && tipoAcao !== "RESPONDER_MENSAGEM" && tipoAcao !== "RESPONDER_RECLAMACAO";
}
