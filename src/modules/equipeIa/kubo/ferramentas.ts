import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { FerramentaIa } from "@/modules/ia/cliente";
import { embrulharDadosExternos, removerDadosPessoais } from "@/modules/ia/seguranca";
import { AGENTES, ESPECIALISTAS_DISPONIVEIS, type IdAgente } from "../agentes";
import { enfileirar } from "../fila";
import { enfileirarResposta } from "../nina/entrada";
import { MAX_TRABALHOS_POR_ORDEM } from "./prompt";

export const TIPOS_DE_ORDEM = ["responder_perguntas_em_aberto", "responder_pergunta", "resumo_do_dia"] as const;

const criarTrabalhoSchema = z.object({
  agente: z.string(),
  tipo: z.enum(TIPOS_DE_ORDEM),
  perguntaId: z.string().nullish(),
  instrucao: z.string().max(600).default(""),
});

const esclarecimentoSchema = z.object({
  pergunta: z.string().min(3).max(200),
  opcoes: z.array(z.string().min(1).max(80)).min(2).max(4),
});

export const FERRAMENTAS_DA_EQUIPE: FerramentaIa[] = [
  {
    name: "criar_trabalho",
    description:
      "Põe um agente da equipe para trabalhar. Tipos: responder_perguntas_em_aberto (Nina busca e responde as perguntas sem resposta), responder_pergunta (Nina responde uma pergunta específica; use o id de perguntas_em_aberto), resumo_do_dia (Kubo monta o resumo do dia agora).",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["agente", "tipo", "instrucao"],
      properties: {
        agente: { type: "string", enum: ["kubo", ...ESPECIALISTAS_DISPONIVEIS] },
        tipo: { type: "string", enum: [...TIPOS_DE_ORDEM] },
        perguntaId: { type: "string" },
        instrucao: { type: "string", description: "O que o dono pediu, em uma frase." },
      },
    },
  },
  {
    name: "pedir_esclarecimento",
    description: "Quando o pedido está ambíguo, faz uma pergunta curta com 2 a 4 opções para a pessoa escolher.",
    input_schema: {
      type: "object",
      additionalProperties: false,
      required: ["pergunta", "opcoes"],
      properties: { pergunta: { type: "string" }, opcoes: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 4 } },
    },
  },
  {
    name: "perguntas_em_aberto",
    description: "Lista as perguntas de compradores ainda sem resposta que a equipe conhece, com id, anúncio e quanto tempo faz.",
    input_schema: { type: "object", additionalProperties: false, properties: {} },
  },
  {
    name: "fila_da_equipe",
    description: "Mostra o que a equipe está fazendo e o que espera aprovação agora.",
    input_schema: { type: "object", additionalProperties: false, properties: {} },
  },
];

export const NOMES_FERRAMENTAS_DA_EQUIPE = new Set(FERRAMENTAS_DA_EQUIPE.map((f) => f.name));

export interface ContextoDaFerramentaDaEquipe {
  contaId: string;
  autorId: string;
  ordemId: string;
  pausada: boolean;
  desligados: IdAgente[];
  criados: Array<{ trabalhoId: string; agente: IdAgente; titulo: string }>;
}

export interface ResultadoFerramentaDaEquipe {
  conteudo: string;
  erro: boolean;
  esclarecimento?: { pergunta: string; opcoes: string[] };
  trabalho?: { trabalhoId: string; agente: IdAgente; titulo: string };
}

function falha(conteudo: string): ResultadoFerramentaDaEquipe {
  return { conteudo, erro: true };
}

export async function executarFerramentaDaEquipe(nome: string, entrada: unknown, contexto: ContextoDaFerramentaDaEquipe): Promise<ResultadoFerramentaDaEquipe> {
  if (nome === "pedir_esclarecimento") {
    const lido = esclarecimentoSchema.safeParse(entrada);
    if (!lido.success) return falha("Mande uma pergunta curta com 2 a 4 opções.");
    return { conteudo: "Pergunta mostrada para a pessoa. Pare aqui e espere a escolha.", erro: false, esclarecimento: lido.data };
  }
  if (nome === "perguntas_em_aberto") {
    const perguntas = await prisma.perguntaMl.findMany({
      where: { contaId: contexto.contaId, status: "UNANSWERED" },
      orderBy: { criadaNoMlEm: "asc" },
      take: 20,
      select: { id: true, texto: true, mlItemId: true, criadaNoMlEm: true },
    });
    return { conteudo: embrulharDadosExternos(removerDadosPessoais(perguntas.map((p) => ({ id: p.id, pergunta: p.texto, anuncio: p.mlItemId, desde: p.criadaNoMlEm.toISOString() })))), erro: false };
  }
  if (nome === "fila_da_equipe") {
    const [andamento, esperando] = await Promise.all([
      prisma.trabalhoEquipeIa.findMany({ where: { contaId: contexto.contaId, status: { in: ["NA_FILA", "EM_ANDAMENTO"] } }, take: 20, select: { agente: true, titulo: true, status: true } }),
      prisma.propostaEquipeIa.count({ where: { contaId: contexto.contaId, status: "ABERTA" } }),
    ]);
    return { conteudo: embrulharDadosExternos({ trabalhos: andamento, esperandoAprovacao: esperando }), erro: false };
  }
  if (nome !== "criar_trabalho") return falha(`Ferramenta desconhecida: ${nome}`);

  const lido = criarTrabalhoSchema.safeParse(entrada);
  if (!lido.success) return falha("Entrada inválida para criar_trabalho.");
  if (contexto.pausada) return falha("A equipe está pausada. Nenhum trabalho novo agora. Diga isso à pessoa.");
  if (contexto.criados.length >= MAX_TRABALHOS_POR_ORDEM) return falha(`Limite de ${MAX_TRABALHOS_POR_ORDEM} trabalhos por pedido.`);
  const agente = lido.data.agente as IdAgente;
  if (!(agente in AGENTES) || (!AGENTES[agente].disponivel && agente !== "kubo")) {
    return falha(`${AGENTES[agente]?.nome ?? lido.data.agente} ainda não está na equipe desta loja.`);
  }
  if (agente !== "kubo" && contexto.desligados.includes(agente)) {
    return falha(`${AGENTES[agente].nome} está fora da equipe desta loja agora. Diga à pessoa que dá para ligar na Sala de comando.`);
  }
  const instrucao = lido.data.instrucao.trim() || null;

  if (lido.data.tipo === "resumo_do_dia") {
    const { trabalho } = await enfileirar({
      contaId: contexto.contaId,
      agente: "kubo",
      tipo: "resumo_do_dia",
      origem: "ORDEM",
      chave: `ordem:${contexto.ordemId}:resumo`,
      titulo: "Resumo do dia",
      instrucao,
      autorId: contexto.autorId,
      ordemId: contexto.ordemId,
      prioridade: 6,
      textoEvento: "ficou de montar o resumo do dia.",
    });
    const criado = { trabalhoId: trabalho.id, agente: "kubo" as IdAgente, titulo: "Resumo do dia" };
    contexto.criados.push(criado);
    return { conteudo: "Trabalho criado: resumo do dia.", erro: false, trabalho: criado };
  }

  if (agente !== "nina") return falha("Esse tipo de trabalho é da Nina.");

  if (lido.data.tipo === "responder_pergunta") {
    if (!lido.data.perguntaId) return falha("Informe perguntaId (use perguntas_em_aberto).");
    const pergunta = await prisma.perguntaMl.findFirst({ where: { id: lido.data.perguntaId, contaId: contexto.contaId } });
    if (!pergunta) return falha("Pergunta não encontrada nesta loja.");
    if (pergunta.status !== "UNANSWERED") return falha("Essa pergunta já foi respondida.");
    const { trabalho, novo } = await enfileirarResposta(pergunta, "SISTEMA");
    if (instrucao && novo) await prisma.trabalhoEquipeIa.update({ where: { id: trabalho.id }, data: { instrucao, ordemId: contexto.ordemId, origem: "ORDEM", autorId: contexto.autorId } });
    const criado = { trabalhoId: trabalho.id, agente: "nina" as IdAgente, titulo: trabalho.titulo };
    contexto.criados.push(criado);
    return { conteudo: novo ? "Trabalho criado para a Nina." : "A Nina já estava com essa pergunta.", erro: false, trabalho: criado };
  }

  const { trabalho } = await enfileirar({
    contaId: contexto.contaId,
    agente: "nina",
    tipo: "buscar_perguntas",
    origem: "ORDEM",
    chave: `ordem:${contexto.ordemId}:buscar`,
    titulo: "Responder as perguntas em aberto",
    instrucao,
    autorId: contexto.autorId,
    ordemId: contexto.ordemId,
    prioridade: 6,
    textoEvento: "recebeu do Kubo: responder as perguntas em aberto.",
  });
  const criado = { trabalhoId: trabalho.id, agente: "nina" as IdAgente, titulo: "Responder as perguntas em aberto" };
  contexto.criados.push(criado);
  return { conteudo: "Trabalho criado para a Nina: buscar e responder as perguntas em aberto.", erro: false, trabalho: criado };
}
