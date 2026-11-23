import { randomUUID } from "node:crypto";
import type {
  AlteracaoAgente,
  CanalMensagemAgente,
  MensagemAgente,
  OrigemSessaoAgente,
  Prisma,
  SessaoAgente,
  TipoMensagemAgente,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { ProvedorIa } from "@/modules/ia/cliente";
import { concederLote, validadeEmDias } from "@/modules/ia/creditos";
import { EfeitosCadastro, aplicarEfeitos, type ContextoCadastro, type Instantaneo } from "@/modules/cadastro/contexto";
import { type ConfiguracaoAgente, obterConfiguracaoAgente } from "./configuracao";
import { type PerguntaApresentada, apresentarPergunta, buscarPergunta, montarFila, pularPergunta, textosDoTipo } from "./fila";
import { FRASES_DE_LIGACAO_PADRAO, escolherSemRepetir } from "./variacoes";
import { lembrar, lerMemoriaDaLoja, type MemoriaDaLoja } from "./memoriaLoja";
import { calcularMargensDosAnuncios } from "@/modules/financeiro/margemAnuncios";
import { interpretarResposta, type RespostaCliente } from "./interpretacao";
import { type ItemPlano, type LinhaPlano, type OperacaoAgente, aplicarOperacao, desfazerOperacao, mudouDepois, planejarOperacao } from "./operacoes";
import { tipoDaPergunta } from "./perguntas";
import type { CampoFormulario, ContextoAgente, PerguntaConfiguracao } from "./tipos";

export const SESSAO_ABERTA_MS = 2 * 60 * 60 * 1000;
export const DESFAZER_ATE_MS = 24 * 60 * 60 * 1000;
export const DIAS_RESPONDIDA = 3650;

export class ErroAgente extends Error {
  constructor(
    mensagem: string,
    readonly status: 400 | 403 | 404 | 409 | 429 | 503 = 400,
    readonly codigo: string = "AGENTE"
  ) {
    super(mensagem);
    this.name = "ErroAgente";
  }
}

export interface MensagemVisivel {
  id: string;
  autor: "AGENTE" | "CLIENTE" | "SISTEMA";
  tipo: TipoMensagemAgente;
  conteudo: string;
  dados: unknown;
  canal: CanalMensagemAgente | null;
  perguntaChave: string | null;
  createdAt: string;
}

export interface ItemCartao {
  alteracaoId: string;
  titulo: string;
  linhas: LinhaPlano[];
  substitui: boolean;
}

export interface CartaoConfirmacao {
  propostaId: string;
  perguntaChave: string;
  itens: ItemCartao[];
  avisos: string[];
  divergencias: string[];
  exigeConfirmacaoExtra: boolean;
  interpretadoPor: string;
}

export interface FormularioPergunta {
  perguntaChave: string;
  motivo: string;
  campos: CampoFormulario[];
  valores: Record<string, unknown>;
  faltando: string[];
  erros: string[];
}

export interface RespostaAgente {
  sessaoId: string;
  percentual: number;
  pendentes: number;
  criticas: number;
  mensagens: MensagemVisivel[];
  pergunta: PerguntaApresentada | null;
  cartao: CartaoConfirmacao | null;
  formulario: FormularioPergunta | null;
  acao: { href: string } | null;
  ajuda: { texto: string } | null;
  concluido: { bonus: number } | null;
}

interface MemoriaSessao {
  ultimoFornecedor?: { id: string; nome: string };
  variacoesUsadas?: Record<string, number[]>;
  ligacoesUsadas?: number[];
  confirmadas?: number;
  resumo?: Record<string, number>;
}

function visivel(mensagem: MensagemAgente): MensagemVisivel {
  return {
    id: mensagem.id,
    autor: mensagem.autor,
    tipo: mensagem.tipo,
    conteudo: mensagem.conteudo,
    dados: mensagem.dados ?? null,
    canal: mensagem.canal,
    perguntaChave: mensagem.perguntaChave,
    createdAt: mensagem.createdAt.toISOString(),
  };
}

export async function registrar(
  sessaoId: string,
  dados: { autor: "AGENTE" | "CLIENTE" | "SISTEMA"; tipo: TipoMensagemAgente; conteudo: string; dados?: unknown; canal?: CanalMensagemAgente | null; perguntaChave?: string | null }
): Promise<MensagemVisivel> {
  const criada = await prisma.mensagemAgente.create({
    data: {
      sessaoId,
      autor: dados.autor,
      tipo: dados.tipo,
      conteudo: dados.conteudo.slice(0, 4000),
      dados: dados.dados === undefined ? undefined : (JSON.parse(JSON.stringify(dados.dados)) as Prisma.InputJsonValue),
      canal: dados.canal ?? null,
      perguntaChave: dados.perguntaChave ?? null,
    },
  });
  await prisma.sessaoAgente.update({ where: { id: sessaoId }, data: { ultimaAtividadeEm: new Date() } });
  return visivel(criada);
}

export async function sessaoDoUsuario(contexto: ContextoAgente, sessaoId: string): Promise<SessaoAgente> {
  const sessao = await prisma.sessaoAgente.findFirst({ where: { id: sessaoId, contaId: contexto.contaId, userId: contexto.userId } });
  if (!sessao) throw new ErroAgente("Conversa não encontrada. Abra o Kubo de novo.", 404, "SESSAO");
  return sessao;
}

export async function chavesJaFeitas(sessaoId: string): Promise<Set<string>> {
  const [mensagens, alteracoes] = await Promise.all([
    prisma.mensagemAgente.findMany({
      where: { sessaoId, autor: "CLIENTE", perguntaChave: { not: null } },
      select: { perguntaChave: true },
    }),
    prisma.alteracaoAgente.findMany({ where: { sessaoId, status: { in: ["APLICADA", "PROPOSTA"] } }, select: { perguntaChave: true } }),
  ]);
  return new Set([...mensagens.map((m) => m.perguntaChave!), ...alteracoes.map((a) => a.perguntaChave)]);
}

function comMemoria(pergunta: PerguntaConfiguracao, sessao: SessaoAgente, daLoja: MemoriaDaLoja = {}): PerguntaConfiguracao {
  const memoria = (sessao.memoria as MemoriaSessao | null) ?? {};
  const fornecedor = memoria.ultimoFornecedor ?? daLoja.fornecedorPreferido;
  return fornecedor ? { ...pergunta, apoio: { ...pergunta.apoio, ultimoFornecedor: fornecedor } } : pergunta;
}

async function salvarMemoriaSessao(sessao: SessaoAgente, memoria: MemoriaSessao): Promise<void> {
  sessao.memoria = memoria as Prisma.JsonValue;
  await prisma.sessaoAgente.update({ where: { id: sessao.id }, data: { memoria: memoria as Prisma.InputJsonValue } });
}

async function proximaPergunta(
  contexto: ContextoAgente,
  sessao: SessaoAgente,
  configuracao: ConfiguracaoAgente,
  preferida?: string | null,
  ultimaMensagem?: MensagemVisivel
): Promise<{ pergunta: PerguntaApresentada | null; percentual: number; pendentes: number; criticas: number; mensagem: MensagemVisivel | null }> {
  const fila = await montarFila(contexto, new Date(), { jaFeitas: await chavesJaFeitas(sessao.id), incluirTodas: Boolean(preferida) });
  const casa = (chave: string) => chave === preferida || chave.startsWith(`${preferida}:`) || chave.startsWith(`${preferida}-`);
  const escolhida =
    (preferida ? fila.perguntas.find((p) => p.chave === preferida) ?? fila.perguntas.find((p) => casa(p.chave)) : null) ??
    fila.perguntas[0] ??
    null;
  if (!escolhida) return { pergunta: null, percentual: fila.percentual, pendentes: 0, criticas: 0, mensagem: null };
  const memoria = (sessao.memoria as MemoriaSessao | null) ?? {};
  const textos = textosDoTipo(escolhida.tipo, configuracao);
  const usadas = memoria.variacoesUsadas?.[escolhida.tipo] ?? [];
  const variacao = escolherSemRepetir(textos.length, usadas);
  const frases = configuracao.frasesDeLigacao?.length ? configuracao.frasesDeLigacao : FRASES_DE_LIGACAO_PADRAO;
  const ligacoesUsadas = memoria.ligacoesUsadas ?? [];
  const indiceLigacao = ultimaMensagem?.tipo === "RESULTADO" ? escolherSemRepetir(frases.length, ligacoesUsadas) : null;
  const daLoja = await lerMemoriaDaLoja(contexto.contaId);
  const apresentada = apresentarPergunta(comMemoria(escolhida, sessao, daLoja), configuracao, {
    variacao,
    ligacao: indiceLigacao == null ? null : frases[indiceLigacao],
  });
  const repetida = ultimaMensagem?.tipo === "PERGUNTA" && ultimaMensagem.perguntaChave === apresentada.chave;
  if (!repetida) {
    const novasVariacoes = usadas.length + 1 >= textos.length ? [] : [...usadas, variacao];
    const novasLigacoes =
      indiceLigacao == null ? ligacoesUsadas : ligacoesUsadas.length + 1 >= frases.length ? [] : [...ligacoesUsadas, indiceLigacao];
    await salvarMemoriaSessao(sessao, {
      ...memoria,
      variacoesUsadas: { ...(memoria.variacoesUsadas ?? {}), [escolhida.tipo]: novasVariacoes },
      ligacoesUsadas: novasLigacoes,
    });
  }
  const mensagem = repetida
    ? null
    : await registrar(sessao.id, {
        autor: "AGENTE",
        tipo: "PERGUNTA",
        conteudo: apresentada.texto,
        dados: apresentada,
        perguntaChave: apresentada.chave,
      });
  return { pergunta: apresentada, percentual: fila.percentual, pendentes: fila.total, criticas: fila.criticas, mensagem };
}

const LIMITE_HISTORICO = 60;

async function historicoDaSessao(sessaoId: string, agora: Date): Promise<MensagemVisivel[]> {
  const mensagens = (await prisma.mensagemAgente.findMany({ where: { sessaoId }, orderBy: { createdAt: "desc" }, take: LIMITE_HISTORICO })).reverse();
  const propostas = mensagens.flatMap((m) => {
    const dados = m.dados as { propostaId?: unknown } | null;
    return m.tipo === "RESULTADO" && typeof dados?.propostaId === "string" ? [dados.propostaId] : [];
  });
  const aplicadas = new Set(
    propostas.length === 0
      ? []
      : (
          await prisma.alteracaoAgente.findMany({
            where: { sessaoId, propostaId: { in: propostas }, status: "APLICADA" },
            select: { propostaId: true },
          })
        ).map((a) => a.propostaId)
  );
  return mensagens.map((mensagem) => {
    const atual = visivel(mensagem);
    if (mensagem.tipo !== "RESULTADO") return atual;
    const dados = (mensagem.dados ?? {}) as Record<string, unknown>;
    const podeDesfazer =
      dados.podeDesfazer === true &&
      typeof dados.propostaId === "string" &&
      aplicadas.has(dados.propostaId) &&
      agora.getTime() - mensagem.createdAt.getTime() < DESFAZER_ATE_MS;
    return { ...atual, dados: { ...dados, podeDesfazer } };
  });
}

export function respostaBase(sessaoId: string): RespostaAgente {
  return {
    sessaoId,
    percentual: 0,
    pendentes: 0,
    criticas: 0,
    mensagens: [],
    pergunta: null,
    cartao: null,
    formulario: null,
    acao: null,
    ajuda: null,
    concluido: null,
  };
}

async function comProxima(
  contexto: ContextoAgente,
  sessao: SessaoAgente,
  configuracao: ConfiguracaoAgente,
  resposta: RespostaAgente,
  preferida?: string | null
): Promise<RespostaAgente> {
  const proxima = await proximaPergunta(contexto, sessao, configuracao, preferida, resposta.mensagens.at(-1));
  return {
    ...resposta,
    percentual: proxima.percentual,
    pendentes: proxima.pendentes,
    criticas: proxima.criticas,
    pergunta: proxima.pergunta,
    mensagens: [...resposta.mensagens, ...(proxima.mensagem ? [proxima.mensagem] : [])],
  };
}

export async function abrirSessao(
  contexto: ContextoAgente,
  origem: OrigemSessaoAgente,
  opcoes: { perguntaChave?: string | null; agora?: Date } = {}
): Promise<RespostaAgente> {
  const agora = opcoes.agora ?? new Date();
  const configuracao = await obterConfiguracaoAgente();
  const aberta = await prisma.sessaoAgente.findFirst({
    where: { contaId: contexto.contaId, userId: contexto.userId, concluidaEm: null, ultimaAtividadeEm: { gt: new Date(agora.getTime() - SESSAO_ABERTA_MS) } },
    orderBy: { ultimaAtividadeEm: "desc" },
  });
  if (aberta) {
    const resposta = { ...respostaBase(aberta.id), mensagens: await historicoDaSessao(aberta.id, agora) };
    const pendente = await prisma.alteracaoAgente.findFirst({
      where: { sessaoId: aberta.id, status: "PROPOSTA" },
      orderBy: { createdAt: "desc" },
      select: { propostaId: true },
    });
    if (pendente) {
      const cartao = await cartaoDaProposta(contexto, pendente.propostaId);
      const fila = await montarFila(contexto, agora, { jaFeitas: await chavesJaFeitas(aberta.id) });
      return { ...resposta, cartao, percentual: fila.percentual, pendentes: fila.total, criticas: fila.criticas };
    }
    return comProxima(contexto, aberta, configuracao, resposta, opcoes.perguntaChave);
  }
  const fila = await montarFila(contexto, agora);
  const sessao = await prisma.sessaoAgente.create({
    data: { contaId: contexto.contaId, userId: contexto.userId, origem, percentualInicial: fila.percentual },
  });
  const saudacao = await registrar(sessao.id, { autor: "AGENTE", tipo: "TEXTO", conteudo: configuracao.saudacao });
  return comProxima(contexto, sessao, configuracao, { ...respostaBase(sessao.id), mensagens: [saudacao] }, opcoes.perguntaChave);
}

export async function obterEstado(contexto: ContextoAgente, agora: Date = new Date()) {
  const [configuracao, fila] = await Promise.all([obterConfiguracaoAgente(), montarFila(contexto, agora)]);
  const proxima = fila.perguntas[0] ? apresentarPergunta(fila.perguntas[0], configuracao) : null;
  return {
    ligado: configuracao.ligado,
    nome: configuracao.nome,
    imagemUrl: configuracao.imagemUrl,
    percentual: fila.percentual,
    pendentes: fila.total,
    criticas: fila.criticas,
    proxima,
  };
}

export function cartaoDeItens(
  propostaId: string,
  perguntaChave: string,
  itens: Array<{ alteracaoId: string; plano: Pick<ItemPlano, "titulo" | "linhas" | "substitui"> }>,
  extra: { avisos: string[]; divergencias: string[]; interpretadoPor: string }
): CartaoConfirmacao {
  return {
    propostaId,
    perguntaChave,
    itens: itens.map((i) => ({ alteracaoId: i.alteracaoId, titulo: i.plano.titulo, linhas: i.plano.linhas, substitui: i.plano.substitui })),
    avisos: extra.avisos,
    divergencias: extra.divergencias,
    exigeConfirmacaoExtra: extra.avisos.length > 0 || extra.divergencias.length > 0,
    interpretadoPor: extra.interpretadoPor,
  };
}

async function cartaoDaProposta(contexto: ContextoAgente, propostaId: string): Promise<CartaoConfirmacao | null> {
  const mensagem = await prisma.mensagemAgente.findFirst({
    where: { tipo: "CONFIRMACAO", sessao: { contaId: contexto.contaId }, dados: { path: ["propostaId"], equals: propostaId } },
    orderBy: { createdAt: "desc" },
  });
  return (mensagem?.dados as CartaoConfirmacao | null) ?? null;
}

export interface EntradaResposta {
  sessaoId: string;
  perguntaChave: string;
  resposta: RespostaCliente;
  canal: CanalMensagemAgente;
  provedor?: ProvedorIa;
}

function conteudoDoCliente(resposta: RespostaCliente, rotuloBotao: string | null): string {
  if (resposta.tipo === "TEXTO") return resposta.texto.slice(0, 1000);
  if (resposta.tipo === "BOTAO") return rotuloBotao ?? resposta.botaoId;
  return "Respondi pelo formulário.";
}

export async function responder(contexto: ContextoAgente, entrada: EntradaResposta): Promise<RespostaAgente> {
  const sessao = await sessaoDoUsuario(contexto, entrada.sessaoId);
  const configuracao = await obterConfiguracaoAgente();
  const pergunta = await buscarPergunta(contexto, entrada.perguntaChave);
  const resposta = respostaBase(sessao.id);
  if (!pergunta) {
    const aviso = await registrar(sessao.id, { autor: "AGENTE", tipo: "TEXTO", conteudo: "Essa pergunta já foi resolvida. Vamos para a próxima." });
    return comProxima(contexto, sessao, configuracao, { ...resposta, mensagens: [aviso] });
  }
  const tipo = tipoDaPergunta(pergunta.tipo)!;
  const comMem = comMemoria(pergunta, sessao);
  const apresentada = apresentarPergunta(comMem, configuracao);
  const rotuloBotao = entrada.resposta.tipo === "BOTAO" ? apresentada.botoes.find((b) => b.id === (entrada.resposta as { botaoId: string }).botaoId)?.rotulo ?? null : null;
  const doCliente = await registrar(sessao.id, {
    autor: "CLIENTE",
    tipo: "TEXTO",
    conteudo: conteudoDoCliente(entrada.resposta, rotuloBotao),
    canal: entrada.canal,
    perguntaChave: pergunta.chave,
    dados: entrada.resposta.tipo === "FORMULARIO" ? { campos: entrada.resposta.campos } : undefined,
  });
  resposta.mensagens.push(doCliente);

  const interpretacao = await interpretarResposta({
    contexto,
    pergunta: comMem,
    textoDaPergunta: apresentada.texto,
    resposta: entrada.resposta,
    configuracao,
    provedor: entrada.provedor,
  });

  const numeros = async () => {
    const fila = await montarFila(contexto, new Date(), { jaFeitas: await chavesJaFeitas(sessao.id) });
    return { percentual: fila.percentual, pendentes: fila.total, criticas: fila.criticas };
  };
  const falar = async (conteudo: string, tipoMensagem: TipoMensagemAgente = "TEXTO", dados?: unknown) => {
    resposta.mensagens.push(await registrar(sessao.id, { autor: "AGENTE", tipo: tipoMensagem, conteudo, dados, perguntaChave: pergunta.chave }));
  };

  switch (interpretacao.intencao) {
    case "PULAR":
    case "NAO_SEI":
      await pularPergunta(contexto, pergunta.chave, 7, interpretacao.intencao === "NAO_SEI" ? "NAO_SEI" : "PULOU");
      await falar(interpretacao.intencao === "NAO_SEI" ? "Tudo bem. Pergunto de novo daqui a uma semana." : "Sem problema, deixo para depois.");
      return comProxima(contexto, sessao, configuracao, resposta);
    case "CONFIRMAR":
      await pularPergunta(contexto, pergunta.chave, tipo.diasDoPuloAoConfirmar ?? 30, "CONFIRMADO");
      await falar("Anotado.");
      return comProxima(contexto, sessao, configuracao, resposta);
    case "ABRIR":
      return { ...resposta, ...(await numeros()), acao: { href: interpretacao.href ?? "/" }, pergunta: apresentada };
    case "DUVIDA":
      return { ...resposta, ...(await numeros()), ajuda: { texto: entrada.resposta.tipo === "TEXTO" ? entrada.resposta.texto : "" }, pergunta: apresentada };
    case "FORMULARIO":
    case "OUTRO": {
      const motivo = interpretacao.formulario?.motivo ?? interpretacao.erros[0] ?? "Preencha os campos abaixo.";
      await falar(motivo);
      return {
        ...resposta,
        ...(await numeros()),
        pergunta: apresentada,
        formulario: {
          perguntaChave: pergunta.chave,
          motivo,
          campos: tipo.campos(comMem),
          valores: interpretacao.campos,
          faltando: interpretacao.faltando,
          erros: interpretacao.erros,
        },
      };
    }
    case "RESPOSTA":
      break;
  }

  const operacoes = tipo.paraOperacoes?.(interpretacao.campos, comMem) ?? [];
  const planos: ItemPlano[] = [];
  for (const operacao of operacoes) planos.push(await planejarOperacao(contexto.contaId, operacao));
  if (planos.length === 0 || planos.every((p) => p.semMudanca)) {
    await pularPergunta(contexto, pergunta.chave, tipo.respostaUnica ? DIAS_RESPONDIDA : 30, "RESPONDIDA");
    await falar("Isso já está salvo assim.");
    return comProxima(contexto, sessao, configuracao, resposta);
  }

  const propostaId = randomUUID();
  const textoCliente = entrada.resposta.tipo === "TEXTO" ? entrada.resposta.texto.slice(0, 1000) : null;
  const avisos = interpretacao.avisos;
  const criadas: Array<{ alteracaoId: string; plano: ItemPlano }> = [];
  for (const plano of planos.filter((p) => !p.semMudanca)) {
    const criada = await prisma.alteracaoAgente.create({
      data: {
        sessaoId: sessao.id,
        contaId: contexto.contaId,
        userId: contexto.userId,
        propostaId,
        perguntaChave: pergunta.chave,
        tipoPergunta: pergunta.tipo,
        operacao: plano.operacao as unknown as Prisma.InputJsonValue,
        campos: interpretacao.campos as Prisma.InputJsonValue,
        alvoTipo: plano.alvoTipo,
        alvoId: plano.alvoId,
        antes: plano.antes as Prisma.InputJsonValue,
        depois: plano.depois as Prisma.InputJsonValue,
        substitui: plano.substitui,
        avisos: [...avisos, ...interpretacao.divergencias] as Prisma.InputJsonValue,
        interpretadoPor: interpretacao.interpretadoPor,
        confianca: interpretacao.confianca,
        versaoPrompt: interpretacao.versaoPrompt,
        textoCliente,
      },
    });
    criadas.push({ alteracaoId: criada.id, plano });
  }
  const cartao = cartaoDeItens(propostaId, pergunta.chave, criadas, {
    avisos,
    divergencias: interpretacao.divergencias,
    interpretadoPor: interpretacao.interpretadoPor,
  });
  await falar("Vou salvar:", "CONFIRMACAO", cartao);
  return { ...resposta, ...(await numeros()), cartao, pergunta: apresentada };
}

function contextoCadastro(contexto: ContextoAgente, origem: ContextoCadastro["origem"] = "AGENTE"): ContextoCadastro {
  return { contaId: contexto.contaId, userId: contexto.userId, papel: contexto.papel, origem };
}

class PropostaJaTratada extends Error {}

function resumoDeItens(alteracoes: AlteracaoAgente[]): string[] {
  return alteracoes.flatMap((a) => {
    const operacao = a.operacao as unknown as OperacaoAgente;
    return operacao.tipo === "CONFIRMACAO" || operacao.tipo === "ITEM_NFE_RESOLVIDO" ? [] : [a.alvoTipo];
  });
}

async function resultadoDaProposta(contexto: ContextoAgente, propostaId: string): Promise<MensagemVisivel | null> {
  const mensagem = await prisma.mensagemAgente.findFirst({
    where: { tipo: "RESULTADO", sessao: { contaId: contexto.contaId }, dados: { path: ["propostaId"], equals: propostaId } },
    orderBy: { createdAt: "desc" },
  });
  return mensagem ? visivel(mensagem) : null;
}

export interface EntradaConfirmacao {
  sessaoId: string;
  propostaId: string;
  substituir?: string[];
  confirmoAvisos?: boolean;
  agora?: Date;
}

export async function confirmar(contexto: ContextoAgente, entrada: EntradaConfirmacao): Promise<RespostaAgente> {
  const sessao = await sessaoDoUsuario(contexto, entrada.sessaoId);
  const configuracao = await obterConfiguracaoAgente();
  const agora = entrada.agora ?? new Date();
  const alteracoes = await prisma.alteracaoAgente.findMany({
    where: { propostaId: entrada.propostaId, contaId: contexto.contaId, sessaoId: sessao.id },
    orderBy: { createdAt: "asc" },
  });
  if (alteracoes.length === 0) throw new ErroAgente("Proposta não encontrada.", 404, "PROPOSTA");
  const resposta = respostaBase(sessao.id);

  const pendentes = alteracoes.filter((a) => a.status === "PROPOSTA");
  if (pendentes.length === 0) {
    const anterior = await resultadoDaProposta(contexto, entrada.propostaId);
    return comProxima(contexto, sessao, configuracao, { ...resposta, mensagens: anterior ? [anterior] : [] });
  }

  const avisos = pendentes.flatMap((a) => (Array.isArray(a.avisos) ? (a.avisos as string[]) : []));
  if (avisos.length > 0 && !entrada.confirmoAvisos) {
    throw new ErroAgente("Confira o aviso no cartão e confirme de novo para salvar.", 409, "AVISO_PENDENTE");
  }

  const substituir = new Set(entrada.substituir ?? []);
  const manter = pendentes.filter((a) => a.substitui && !substituir.has(a.id));
  const aplicar = pendentes.filter((a) => !a.substitui || substituir.has(a.id));
  if (manter.length > 0) {
    await prisma.alteracaoAgente.updateMany({ where: { id: { in: manter.map((a) => a.id) }, status: "PROPOSTA" }, data: { status: "DESCARTADA" } });
  }

  const efeitos = new EfeitosCadastro();
  const cadastro = contextoCadastro(contexto, alteracoes[0].tipoPergunta === "nfe" ? "IMPORTACAO" : "AGENTE");
  const posCommit: Array<{ id: string; executar: () => Promise<void> }> = [];
  let aplicadas: AlteracaoAgente[] = [];
  try {
    aplicadas = await prisma.$transaction(
      async (tx) => {
        if (aplicar.length > 0) {
          const reivindicadas = await tx.alteracaoAgente.updateMany({
            where: { id: { in: aplicar.map((a) => a.id) }, status: "PROPOSTA" },
            data: { status: "APLICADA", aplicadaEm: agora },
          });
          if (reivindicadas.count !== aplicar.length) throw new PropostaJaTratada();
        }
        const atualizadas: AlteracaoAgente[] = [];
        for (const alteracao of aplicar) {
          const resultado = await aplicarOperacao(cadastro, alteracao.operacao as unknown as OperacaoAgente, { db: tx, efeitos });
          if (resultado.posCommit) posCommit.push({ id: alteracao.id, executar: resultado.posCommit });
          atualizadas.push(
            await tx.alteracaoAgente.update({
              where: { id: alteracao.id },
              data: {
                alvoId: resultado.alvoId ?? alteracao.alvoId,
                antes: resultado.antes as Prisma.InputJsonValue,
                depois: resultado.depois as Prisma.InputJsonValue,
              },
            })
          );
        }
        return atualizadas;
      },
      { timeout: 30_000 }
    );
  } catch (error) {
    if (error instanceof PropostaJaTratada) {
      const anterior = await resultadoDaProposta(contexto, entrada.propostaId);
      return comProxima(contexto, sessao, configuracao, { ...resposta, mensagens: anterior ? [anterior] : [] });
    }
    throw error;
  }

  const falhas: string[] = [];
  for (const passo of posCommit) {
    try {
      await passo.executar();
    } catch (error) {
      const mensagem = error instanceof Error ? error.message : "Falha ao concluir.";
      falhas.push(mensagem);
      await prisma.alteracaoAgente.update({ where: { id: passo.id }, data: { erro: mensagem.slice(0, 500) } });
    }
  }
  await aplicarEfeitos(contexto.contaId, efeitos);

  const perguntaChave = alteracoes[0].perguntaChave;
  const tipo = tipoDaPergunta(alteracoes[0].tipoPergunta);
  if (tipo?.respostaUnica) await pularPergunta(contexto, perguntaChave, DIAS_RESPONDIDA, "RESPONDIDA");

  const fornecedorAplicado = aplicadas.find((a) => (a.operacao as unknown as OperacaoAgente).tipo === "VINCULO_FORNECEDOR");
  if (fornecedorAplicado) {
    const depois = fornecedorAplicado.depois as Instantaneo;
    const fornecedor = depois.fornecedorId
      ? await prisma.fornecedor.findUnique({ where: { id: String(depois.fornecedorId) }, select: { id: true, nome: true } })
      : null;
    if (fornecedor) {
      await salvarMemoriaSessao(sessao, { ...((sessao.memoria as MemoriaSessao | null) ?? {}), ultimoFornecedor: fornecedor });
      await lembrar(contexto.contaId, "fornecedorPreferido", fornecedor).catch(() => undefined);
    }
  }

  for (const a of aplicadas) {
    const operacao = a.operacao as unknown as OperacaoAgente;
    if (operacao.tipo === "ALIQUOTA_MES") {
      await lembrar(contexto.contaId, "aliquota", { competencia: operacao.competencia, aliquota: operacao.aliquota }).catch(() => undefined);
    }
    if (operacao.tipo === "VINCULO_FORNECEDOR" && (operacao.multiplicador ?? 1) > 1) {
      await lembrar(contexto.contaId, "unidadeCompra", { multiplicador: operacao.multiplicador as number }).catch(() => undefined);
    }
  }

  const linhas = aplicadas.length === 0 ? "Mantive como estava." : `Salvei ${aplicadas.length === 1 ? "a alteração" : `${aplicadas.length} alterações`}.`;
  const efeito = aplicadas.length > 0 && falhas.length === 0 ? await efeitoNaMargem(contexto, aplicadas).catch(() => null) : null;
  const resultado = await registrar(sessao.id, {
    autor: "AGENTE",
    tipo: "RESULTADO",
    conteudo: falhas.length > 0 ? `${linhas} Mas uma parte falhou: ${falhas[0]}` : efeito ? `${linhas} ${efeito}` : linhas,
    dados: { propostaId: entrada.propostaId, alteracoes: aplicadas.map((a) => a.id), tipos: resumoDeItens(aplicadas), podeDesfazer: aplicadas.length > 0 },
    perguntaChave,
  });
  resposta.mensagens.push(resultado);

  if (aplicadas.length > 0) {
    const memoria = (sessao.memoria as MemoriaSessao | null) ?? {};
    const resumo = { ...(memoria.resumo ?? {}) };
    for (const a of aplicadas) {
      const tipoOperacao = (a.operacao as unknown as OperacaoAgente).tipo;
      resumo[tipoOperacao] = (resumo[tipoOperacao] ?? 0) + 1;
    }
    const confirmadas = (memoria.confirmadas ?? 0) + 1;
    await salvarMemoriaSessao(sessao, { ...memoria, resumo, confirmadas });
    if (confirmadas % RESPOSTAS_POR_RESUMO === 0) {
      const texto = textoDoResumo(resumo);
      if (texto) resposta.mensagens.push(await registrar(sessao.id, { autor: "AGENTE", tipo: "TEXTO", conteudo: texto }));
    }
  }

  const continuacao = await comProxima(contexto, sessao, configuracao, resposta);
  if (!continuacao.pergunta && continuacao.percentual >= 100) return concluir(contexto, sessao, configuracao, continuacao);
  return continuacao;
}

export const RESPOSTAS_POR_RESUMO = 5;

const ROTULO_RESUMO: Record<string, [string, string]> = {
  CUSTO: ["custo", "custos"],
  PRECO: ["preço", "preços"],
  EAN: ["código de barras", "códigos de barras"],
  VINCULO_FORNECEDOR: ["fornecedor ligado", "fornecedores ligados"],
  PRINCIPAL: ["fornecedor principal", "fornecedores principais"],
  PRAZO_FORNECEDOR: ["prazo de entrega", "prazos de entrega"],
  CONFIGURACAO: ["ajuste da loja", "ajustes da loja"],
  DESPESA_FIXA: ["despesa fixa", "despesas fixas"],
  VINCULO_ANUNCIO: ["anúncio ligado", "anúncios ligados"],
  PRODUTO_NOVO: ["produto cadastrado", "produtos cadastrados"],
  ALIQUOTA_MES: ["alíquota do mês", "alíquotas do mês"],
  PREFERENCIA_LOJA: ["preferência da loja", "preferências da loja"],
};

export function textoDoResumo(resumo: Record<string, number>): string | null {
  const partes = Object.entries(resumo)
    .filter(([tipo, n]) => n > 0 && ROTULO_RESUMO[tipo])
    .map(([tipo, n]) => `${n} ${ROTULO_RESUMO[tipo][n === 1 ? 0 : 1]}`);
  if (partes.length === 0) return null;
  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes.at(-1)}`;
  return `Até aqui nesta conversa: ${lista}. Isso já entrou nos números do Financeiro.`;
}

async function efeitoNaMargem(contexto: ContextoAgente, aplicadas: AlteracaoAgente[]): Promise<string | null> {
  const produtoIds = [
    ...new Set(
      aplicadas.flatMap((a) => {
        const operacao = a.operacao as unknown as OperacaoAgente;
        return (operacao.tipo === "CUSTO" || operacao.tipo === "PRECO") && "produtoId" in operacao ? [operacao.produtoId] : [];
      })
    ),
  ].slice(0, 3);
  if (produtoIds.length === 0) return null;
  const [margens, produtos] = await Promise.all([
    calcularMargensDosAnuncios(contexto.contaId, { produtoIds }),
    prisma.produto.findMany({ where: { id: { in: produtoIds }, userId: contexto.contaId }, select: { id: true, nome: true } }),
  ]);
  const frases = produtos.flatMap((produto) => {
    const ativa = (margens.porProduto.get(produto.id) ?? []).find((m) => m.mlStatus === "active" && m.margemAntesAdsPercentual != null);
    if (!ativa) return [];
    return [`Margem do ${produto.nome}: ${((ativa.margemAntesAdsPercentual ?? 0) * 100).toFixed(1).replace(".", ",")}%.`];
  });
  return frases.length > 0 ? `Pronto. ${frases.join(" ")}` : null;
}

async function concluir(
  contexto: ContextoAgente,
  sessao: SessaoAgente,
  configuracao: ConfiguracaoAgente,
  resposta: RespostaAgente
): Promise<RespostaAgente> {
  let bonus = 0;
  if (configuracao.bonusPerguntasAoConcluir > 0) {
    const { novo } = await concederLote({
      contaId: contexto.contaId,
      origem: "BONUS_ADMIN",
      quantidade: configuracao.bonusPerguntasAoConcluir,
      validoAte: validadeEmDias(365),
      chaveIdempotencia: `agente-100:${contexto.contaId}`,
      descricao: "Bônus do Kubo: loja 100% configurada",
      autorId: contexto.userId,
    });
    bonus = novo ? configuracao.bonusPerguntasAoConcluir : 0;
  }
  await prisma.sessaoAgente.update({ where: { id: sessao.id }, data: { concluidaEm: new Date(), percentualFinal: resposta.percentual } });
  const mensagem = await registrar(sessao.id, {
    autor: "AGENTE",
    tipo: "TEXTO",
    conteudo:
      bonus > 0
        ? `Pronto, a loja está 100% configurada. Ganhou ${bonus} perguntas extras para usar em "Perguntar sobre a loja".`
        : "Pronto, a loja está 100% configurada.",
  });
  return { ...resposta, mensagens: [...resposta.mensagens, mensagem], concluido: { bonus } };
}

export async function corrigir(contexto: ContextoAgente, entrada: { sessaoId: string; propostaId: string }): Promise<RespostaAgente> {
  const sessao = await sessaoDoUsuario(contexto, entrada.sessaoId);
  const configuracao = await obterConfiguracaoAgente();
  const alteracoes = await prisma.alteracaoAgente.findMany({
    where: { propostaId: entrada.propostaId, contaId: contexto.contaId, sessaoId: sessao.id },
  });
  if (alteracoes.length === 0) throw new ErroAgente("Proposta não encontrada.", 404, "PROPOSTA");
  await prisma.alteracaoAgente.updateMany({
    where: { propostaId: entrada.propostaId, status: "PROPOSTA" },
    data: { status: "DESCARTADA", corrigidaEm: new Date() },
  });
  const pergunta = await buscarPergunta(contexto, alteracoes[0].perguntaChave);
  const resposta = respostaBase(sessao.id);
  if (!pergunta) return comProxima(contexto, sessao, configuracao, resposta);
  const tipo = tipoDaPergunta(pergunta.tipo)!;
  const comMem = comMemoria(pergunta, sessao);
  const mensagem = await registrar(sessao.id, { autor: "AGENTE", tipo: "TEXTO", conteudo: "Corrija o que precisar e confirme.", perguntaChave: pergunta.chave });
  const fila = await montarFila(contexto, new Date(), { jaFeitas: await chavesJaFeitas(sessao.id) });
  return {
    ...resposta,
    percentual: fila.percentual,
    pendentes: fila.total,
    criticas: fila.criticas,
    mensagens: [mensagem],
    pergunta: apresentarPergunta(comMem, configuracao),
    formulario: {
      perguntaChave: pergunta.chave,
      motivo: "Corrija o que precisar e confirme.",
      campos: tipo.campos(comMem),
      valores: (alteracoes[0].campos as Record<string, unknown>) ?? {},
      faltando: [],
      erros: [],
    },
  };
}

export async function pular(contexto: ContextoAgente, entrada: { sessaoId: string; perguntaChave: string }): Promise<RespostaAgente> {
  const sessao = await sessaoDoUsuario(contexto, entrada.sessaoId);
  const configuracao = await obterConfiguracaoAgente();
  await pularPergunta(contexto, entrada.perguntaChave);
  const cliente = await registrar(sessao.id, { autor: "CLIENTE", tipo: "TEXTO", conteudo: "Pular por agora", canal: "BOTAO", perguntaChave: entrada.perguntaChave });
  return comProxima(contexto, sessao, configuracao, { ...respostaBase(sessao.id), mensagens: [cliente] });
}

export interface EntradaDesfazer {
  propostaId: string;
  sessaoId?: string;
  porAdmin?: string;
  agora?: Date;
}

export async function desfazer(contexto: ContextoAgente, entrada: EntradaDesfazer): Promise<{ desfeitas: number; mensagem: MensagemVisivel | null }> {
  const agora = entrada.agora ?? new Date();
  const alteracoes = await prisma.alteracaoAgente.findMany({
    where: { propostaId: entrada.propostaId, contaId: contexto.contaId, ...(entrada.sessaoId ? { sessaoId: entrada.sessaoId } : {}) },
    include: { sessao: true },
    orderBy: { createdAt: "desc" },
  });
  if (alteracoes.length === 0) throw new ErroAgente("Alteração não encontrada.", 404, "PROPOSTA");
  const sessao = alteracoes[0].sessao;
  if (!entrada.porAdmin) {
    if (sessao.userId !== contexto.userId) throw new ErroAgente("Só quem fez a alteração pode desfazer pelo Kubo.", 403, "SEM_PERMISSAO");
    if (sessao.concluidaEm && agora.getTime() - sessao.concluidaEm.getTime() > DESFAZER_ATE_MS) {
      throw new ErroAgente("Essa conversa já terminou. Ajuste direto na tela do produto.", 409, "SESSAO_ENCERRADA");
    }
  }
  const aplicadas = alteracoes.filter((a) => a.status === "APLICADA");
  if (aplicadas.length === 0) {
    const jaDesfeitas = alteracoes.filter((a) => a.status === "DESFEITA").length;
    return { desfeitas: jaDesfeitas, mensagem: null };
  }
  for (const alteracao of aplicadas) {
    const mudou = await mudouDepois(contexto.contaId, {
      operacao: alteracao.operacao as unknown as OperacaoAgente,
      alvoId: alteracao.alvoId,
      antes: alteracao.antes as Instantaneo,
      depois: alteracao.depois as Instantaneo,
    });
    if (mudou) throw new ErroAgente("Esse dado mudou depois por outra tela, então não desfiz para não apagar a mudança nova.", 409, "MUDOU_DEPOIS");
  }

  const efeitos = new EfeitosCadastro();
  const cadastro: ContextoCadastro = { contaId: contexto.contaId, userId: contexto.userId, papel: entrada.porAdmin ? "ADMIN" : contexto.papel, origem: "AGENTE" };
  const posCommit: Array<() => Promise<void>> = [];
  try {
    await prisma.$transaction(
      async (tx) => {
        const reivindicadas = await tx.alteracaoAgente.updateMany({
          where: { id: { in: aplicadas.map((a) => a.id) }, status: "APLICADA" },
          data: { status: "DESFEITA", desfeitaEm: agora, desfeitaPor: entrada.porAdmin ?? contexto.userId },
        });
        if (reivindicadas.count !== aplicadas.length) throw new PropostaJaTratada();
        for (const alteracao of aplicadas) {
          const resultado = await desfazerOperacao(
            cadastro,
            {
              operacao: alteracao.operacao as unknown as OperacaoAgente,
              alvoId: alteracao.alvoId,
              antes: alteracao.antes as Instantaneo,
              depois: alteracao.depois as Instantaneo,
            },
            { db: tx, efeitos }
          );
          if (resultado.posCommit) posCommit.push(resultado.posCommit);
        }
      },
      { timeout: 30_000 }
    );
  } catch (error) {
    if (error instanceof PropostaJaTratada) return { desfeitas: aplicadas.length, mensagem: null };
    throw error;
  }
  for (const passo of posCommit) await passo();
  await aplicarEfeitos(contexto.contaId, efeitos);
  await prisma.puloConfiguracao.deleteMany({
    where: { contaId: contexto.contaId, perguntaChave: aplicadas[0].perguntaChave, motivo: "RESPONDIDA" },
  });
  const mensagem = await registrar(sessao.id, {
    autor: entrada.porAdmin ? "SISTEMA" : "AGENTE",
    tipo: "RESULTADO",
    conteudo: entrada.porAdmin ? "A equipe do Skubo desfez esta alteração." : "Desfiz. Voltou como estava.",
    dados: { propostaId: entrada.propostaId, desfeita: true },
    perguntaChave: aplicadas[0].perguntaChave,
  });
  return { desfeitas: aplicadas.length, mensagem };
}
