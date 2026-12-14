import type { ConfiguracaoEquipeIa, TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { removerDadosPessoais } from "@/modules/ia/seguranca";
import { obterAcessoEquipe } from "../acesso";
import { nomeDoAgente } from "../agentes";
import { obterClienteMl, type ClienteMl } from "../clienteMl";
import { agentesDaLoja, obterConfiguracaoDaLoja, obterConfiguracaoPlataforma } from "../configuracao";
import { cobrarTrabalho, devolverTrabalho } from "../creditos";
import { registrarEvento } from "../eventos";
import { ErroDefinitivo, type ResultadoTrabalho } from "../fila";
import { planoDaConta } from "../plano";
import { criarProposta } from "../propostas";
import { aprendizadosAtivos } from "../aprendizados";
import { montarContextoDaPergunta, type ContextoResposta } from "./contexto";
import { buscarPerguntasPendentes, registrarPerguntaDoMl } from "./entrada";
import { VERSAO_PROMPT_NINA } from "./prompt";
import { gerarRascunhoDaPergunta, rascunhoSemIa, type Chamador, type Rascunho } from "./rascunho";
import { lerModelosDeResposta } from "./regrasLocais";
import { respostaReaproveitavel } from "./reaproveitar";
import { classificarPergunta } from "./classes";
import { comRastro, registrarPasso } from "../rastro";
import { fatosDaLoja } from "../conhecimento/fatos";

export interface OpcoesNina {
  cliente?: ClienteMl;
  chamar?: Chamador;
  agora?: Date;
}

const INSTRUCAO_POS_VENDA =
  "Esta é uma mensagem de pós-venda de um comprador que já comprou. Responda em até 350 caracteres, sem acento estranho, sem emoji e sem prometer prazo de entrega. Se ele pedir troca, devolução ou reembolso, marque precisaPessoa.";

interface Preparo {
  config: ConfiguracaoEquipeIa;
  pausada: boolean;
  modeloInicial: "RAPIDO" | "PRINCIPAL";
}

async function preparar(trabalho: TrabalhoEquipeIa): Promise<Preparo | ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const plataforma = await obterConfiguracaoPlataforma();
  const nina = (await agentesDaLoja(trabalho.contaId, plataforma)).find((a) => a.agente === "nina");
  if (!nina?.ligado) return { status: "CANCELADO", motivo: "A Nina está desligada." };
  const config = await obterConfiguracaoDaLoja(trabalho.contaId);
  return { config, pausada: config.pausada || Boolean(config.pausadaPeloAdminEm), modeloInicial: plataforma.agentes.nina.modelo };
}

function memoriaDoRascunho(rascunho: Rascunho): Array<{ rotulo: string; valor: string }> {
  return [
    ...rascunho.fatosUsados.map((fato) => ({ rotulo: "Fato usado", valor: fato })),
    ...(rascunho.regra
      ? [{ rotulo: "Origem", valor: rascunho.regra === "estoque" ? "Regra de estoque, sem IA" : rascunho.regra === "reaproveitada" ? "Resposta aprovada antes para a mesma pergunta, sem IA" : "Modelo de texto da loja, sem IA" }]
      : []),
    ...(rascunho.escalou ? [{ rotulo: "Revisão", valor: "Reescrita pelo modelo principal depois da conferência" }] : []),
    ...rascunho.problemas.map((problema) => ({ rotulo: "Conferência", valor: problema })),
  ];
}

async function rascunhar(
  trabalho: TrabalhoEquipeIa,
  contexto: ContextoResposta,
  preparo: Preparo,
  opcoes: OpcoesNina,
  instrucaoExtra?: string
): Promise<{ rascunho: Rascunho; creditos: number }> {
  const { config, pausada } = preparo;
  const modelos = lerModelosDeResposta(config.modelosResposta);
  if (pausada) {
    return {
      rascunho: { texto: "", classe: "OUTRO", fatosUsados: [], precisaPessoa: true, motivoPessoa: "A equipe está pausada. Ficou para você.", problemas: [], modelo: null, escalou: false, regra: null, usouIa: false, semIaPorque: null },
      creditos: 0,
    };
  }
  const semIa = contexto.limite < 2000 ? null : rascunhoSemIa(contexto, modelos);
  if (semIa) return { rascunho: semIa, creditos: 0 };
  const mlItemId = trabalho.referenciaTipo === "PERGUNTA_ML" ? (await prisma.perguntaMl.findUnique({ where: { id: trabalho.referenciaId ?? "" }, select: { mlItemId: true } }))?.mlItemId : null;
  const reaproveitada = mlItemId ? await respostaReaproveitavel(trabalho.contaId, mlItemId, contexto, opcoes.agora) : null;
  if (reaproveitada) {
    return {
      rascunho: {
        texto: reaproveitada.texto,
        classe: classificarPergunta(contexto.pergunta),
        fatosUsados: ["resposta aprovada antes para a mesma pergunta"],
        precisaPessoa: false,
        motivoPessoa: null,
        problemas: [],
        modelo: null,
        escalou: false,
        regra: "reaproveitada",
        usouIa: false,
        semIaPorque: null,
      },
      creditos: 0,
    };
  }
  const plano = await planoDaConta(trabalho.contaId, opcoes.agora);
  const cobranca = await cobrarTrabalho(trabalho.contaId, trabalho.id, "resposta", "EQUIPE_RESPOSTA", plano);
  if (!cobranca.ok) {
    await registrarEvento({
      contaId: trabalho.contaId,
      agente: "nina",
      tipo: "SEM_CREDITO",
      texto: `está sem créditos. A pergunta "${contexto.pergunta.slice(0, 60)}" foi para a sua fila.`,
      trabalhoId: trabalho.id,
    });
  }
  const rascunho = await gerarRascunhoDaPergunta({
    contexto,
    modelos: contexto.limite < 2000 ? [] : modelos,
    base: { contaId: trabalho.contaId, agente: "nina", trabalhoId: trabalho.id, plano },
    prefixo: `${trabalho.id}:${trabalho.tentativas}`,
    podeUsarIa: cobranca.ok,
    chamar: opcoes.chamar,
    instrucaoExtra,
    modeloInicial: preparo.modeloInicial,
  });
  if (cobranca.ok && !rascunho.usouIa) await devolverTrabalho(trabalho.id);
  return { rascunho, creditos: cobranca.ok && rascunho.usouIa ? cobranca.creditos : 0 };
}

export async function processarPergunta(trabalho: TrabalhoEquipeIa, opcoes: OpcoesNina = {}): Promise<ResultadoTrabalho> {
  const pergunta = trabalho.referenciaId ? await prisma.perguntaMl.findFirst({ where: { id: trabalho.referenciaId, contaId: trabalho.contaId } }) : null;
  if (!pergunta) return { status: "CANCELADO", motivo: "Pergunta não encontrada." };
  if (pergunta.status !== "UNANSWERED") return { status: "CANCELADO", motivo: "A pergunta já foi respondida." };
  const preparo = await preparar(trabalho);
  if ("status" in preparo) return preparo;
  const cliente = opcoes.cliente ?? obterClienteMl();
  const noMl = await cliente.lerPergunta(pergunta.mercadoLivreAccountId, pergunta.mlQuestionId);
  if (!noMl || noMl.status !== "UNANSWERED") {
    if (noMl) await registrarPerguntaDoMl(pergunta.contaId, pergunta.mercadoLivreAccountId, noMl);
    return { status: "CANCELADO", motivo: "A pergunta já foi respondida ou fechada no Mercado Livre." };
  }
  await registrarEvento({ contaId: trabalho.contaId, agente: "nina", tipo: "TRABALHANDO", texto: `está lendo a pergunta: ${(pergunta.texto ?? "").slice(0, 80)}`, trabalhoId: trabalho.id });
  const contexto = await comRastro(
    { trabalhoId: trabalho.id, contaId: trabalho.contaId },
    "CONTEXTO",
    () => montarContextoDaPergunta(pergunta, preparo.config, cliente),
    (c) => `${c.anuncio.atributos.length} atributos do anúncio, ${c.respondidas.length} respostas anteriores, ${c.aprendizados.length} aprendizados, regras da loja: ${c.regrasLoja ? "sim" : "não"}`
  );
  const instrucao = trabalho.instrucao ? `Pedido do dono da loja para esta resposta: ${trabalho.instrucao}` : undefined;
  const { rascunho, creditos } = await rascunhar(trabalho, contexto, preparo, opcoes, instrucao);
  await registrarPasso({
    trabalhoId: trabalho.id,
    contaId: trabalho.contaId,
    tipo: "CONFERENCIA",
    inicio: new Date(),
    duracaoMs: 0,
    ok: !rascunho.precisaPessoa,
    resumo: `classe ${rascunho.classe}, ${rascunho.fatosUsados.length} fatos usados, ${rascunho.problemas.length} problemas, ${rascunho.escalou ? "reescrita no modelo principal" : "sem reescrita"}, ${rascunho.precisaPessoa ? "vai para a pessoa" : "pronta"}${rascunho.regra ? `, regra ${rascunho.regra}` : ""}`,
  });
  const resultado = await criarProposta({
    trabalho,
    agente: "nina",
    tipoAcao: "RESPONDER_PERGUNTA",
    titulo: pergunta.texto ?? "Pergunta sem texto",
    texto: rascunho.texto,
    contexto: { pergunta: pergunta.texto, anuncio: contexto.anuncio.titulo, itemId: pergunta.mlItemId, classe: rascunho.classe, limite: 2000 },
    memoria: memoriaDoRascunho(rascunho),
    motivo: rascunho.regra === "reaproveitada" ? "Mesma pergunta já respondida e aprovada antes neste anúncio." : rascunho.regra ? "Pergunta repetida respondida pela regra da loja." : `Respondida com a ficha do anúncio (${rascunho.classe.toLowerCase().replace(/_/g, " ")}).`,
    risco: rascunho.motivoPessoa,
    referenciaTipo: "PERGUNTA_ML",
    referenciaId: pergunta.id,
    modelo: rascunho.modelo,
    versaoPrompt: rascunho.usouIa ? VERSAO_PROMPT_NINA : null,
    precisaPessoa: rascunho.precisaPessoa,
    agora: opcoes.agora,
  });
  if (creditos > 0) await prisma.trabalhoEquipeIa.update({ where: { id: trabalho.id }, data: { creditosGastos: { increment: creditos } } });
  return resultado.caminho === "EXECUTOU" ? { status: "CONCLUIDO" } : { status: "ESPERANDO_PESSOA" };
}

export async function processarMensagem(trabalho: TrabalhoEquipeIa, opcoes: OpcoesNina = {}): Promise<ResultadoTrabalho> {
  const conversa = trabalho.referenciaId ? await prisma.conversaMl.findFirst({ where: { id: trabalho.referenciaId, contaId: trabalho.contaId } }) : null;
  if (!conversa) return { status: "CANCELADO", motivo: "Conversa não encontrada." };
  const preparo = await preparar(trabalho);
  if ("status" in preparo) return preparo;
  const conta = await prisma.mercadoLivreAccount.findFirst({ where: { id: conversa.mercadoLivreAccountId, userId: trabalho.contaId }, select: { mlUserId: true } });
  if (!conta) return { status: "CANCELADO", motivo: "Conta do Mercado Livre não encontrada." };
  const cliente = opcoes.cliente ?? obterClienteMl();
  const noMl = await cliente.lerConversa(conversa.mercadoLivreAccountId, conversa.packId, conta.mlUserId);
  if (!noMl) throw new ErroDefinitivo("Conversa não está mais disponível.");
  if (noMl.bloqueada) return { status: "CANCELADO", motivo: `O Mercado Livre bloqueou a conversa (${noMl.motivoBloqueio ?? "sem motivo"}).` };
  const ultima = noMl.mensagens[noMl.mensagens.length - 1];
  if (!ultima || !conversa.compradorId || ultima.deUsuarioId !== conversa.compradorId) {
    return { status: "CANCELADO", motivo: "A última mensagem não é do comprador do pedido." };
  }
  const venda = await prisma.vendaCanal.findFirst({
    where: { userId: trabalho.contaId, OR: [{ pacoteExternoId: conversa.packId }, { pedidoExternoId: conversa.packId }] },
    select: { status: true, itens: { select: { titulo: true, quantidade: true } } },
  });
  const historico = removerDadosPessoais(noMl.mensagens.slice(-6).map((m) => ({ de: m.deUsuarioId === conta.mlUserId ? "loja" : "comprador", texto: m.texto.slice(0, 500) })));
  const contexto: ContextoResposta = {
    pergunta: ultima.texto,
    anuncio: {
      titulo: venda?.itens.map((i) => `${i.quantidade}x ${i.titulo ?? "item"}`).join(", ") || "Pedido do Mercado Livre",
      atributos: [{ nome: "Situação do pedido", valor: venda?.status ?? "sem informação" }],
      descricao: JSON.stringify(historico),
      variacoes: [],
      garantia: null,
      estoqueVendavel: 0,
      frete: { gratis: false, logistica: null },
      disponibilidade: null,
    },
    respondidas: [],
    regrasLoja: preparo.config.regrasLoja,
    aprendizados: (await aprendizadosAtivos(trabalho.contaId, "nina")).map((a) => a.regra),
    tom: preparo.config.tom,
    limite: 350,
    fatos: await fatosDaLoja(trabalho.contaId),
  };
  const { rascunho, creditos } = await rascunhar(trabalho, contexto, preparo, opcoes, INSTRUCAO_POS_VENDA);
  const config = preparo.config;
  const resultado = await criarProposta({
    trabalho,
    agente: "nina",
    tipoAcao: "RESPONDER_MENSAGEM",
    titulo: `Mensagem de pós-venda: ${ultima.texto.slice(0, 120)}`,
    texto: rascunho.texto,
    contexto: { pergunta: ultima.texto, anuncio: contexto.anuncio.titulo, classe: rascunho.classe, limite: 350 },
    memoria: memoriaDoRascunho(rascunho),
    motivo: `${nomeDoAgente("nina", config.nomes as Record<string, unknown>)} respondeu com o pedido e a conversa.`,
    risco: rascunho.motivoPessoa,
    referenciaTipo: "CONVERSA_ML",
    referenciaId: conversa.id,
    modelo: rascunho.modelo,
    versaoPrompt: rascunho.usouIa ? VERSAO_PROMPT_NINA : null,
    precisaPessoa: rascunho.precisaPessoa,
    agora: opcoes.agora,
  });
  if (creditos > 0) await prisma.trabalhoEquipeIa.update({ where: { id: trabalho.id }, data: { creditosGastos: { increment: creditos } } });
  return resultado.caminho === "EXECUTOU" ? { status: "CONCLUIDO" } : { status: "ESPERANDO_PESSOA" };
}

export async function processarBusca(trabalho: TrabalhoEquipeIa, opcoes: OpcoesNina = {}): Promise<ResultadoTrabalho> {
  const preparo = await preparar(trabalho);
  if ("status" in preparo) return preparo;
  await buscarPerguntasPendentes(trabalho.contaId, opcoes.cliente ?? obterClienteMl(), opcoes.agora);
  return { status: "CONCLUIDO" };
}
