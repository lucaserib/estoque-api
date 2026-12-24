import type { PrioridadeTarefa, TipoVinculoTarefa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { humanizarTexto } from "@/lib/textoHumano";
import { garantirEstruturaPadrao, type ContextoOperacao } from "@/modules/operacao/contexto";
import { LIMITES } from "@/modules/operacao/dominio/esquemas";
import { ESPACO_POSICAO, posicaoNoFim } from "@/modules/operacao/dominio/posicao";
import { criarTarefa, executarAcao, moverTarefa, registrarAtividade } from "@/modules/operacao/tarefas";
import { diaDe, fimDoDiaSp, inicioDoDiaSp, type Dia } from "./dominio/dias";
import { semPontoDuplo } from "./dominio/textos";
import {
  CHAVE_DA_COMPRA,
  CHAVE_DA_TAREFA_DIARIA_DO_FULL,
  CHAVE_DO_ENVIO,
  COLUNAS_DO_QUADRO,
  colunaDoPapel,
  DESCRICAO_DO_QUADRO,
  ETIQUETA_DE_REPOSICAO,
  NOME_DO_QUADRO,
  papelDaColuna,
  type ColunaDoQuadro,
  type PapelNoQuadro,
} from "./dominio/quadro";

export const AGENTE_DO_QUADRO = "beto";

export function contextoDoBeto(contaId: string): ContextoOperacao {
  return { contaId, userId: contaId, nome: "Beto (Equipe IA)", papel: "ADMIN", podeEditar: true, podeAdministrar: true };
}

export interface QuadroDeReposicao {
  quadroId: string;
  colunas: ColunaDoQuadro[];
  etiquetaId: string | null;
  proprio: boolean;
}

const colunasSelect = { id: true, papel: true, posicao: true } as const;

export async function garantirQuadroDeReposicao(contaId: string): Promise<QuadroDeReposicao> {
  await garantirEstruturaPadrao(contaId, contaId);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`reposicao:quadro:${contaId}`}))`;
    const config = await tx.configuracaoGeral.findUnique({ where: { userId: contaId }, select: { quadroReposicaoId: true, quadroReposicaoCriadoEm: true } });
    if (config?.quadroReposicaoId) {
      const quadro = await tx.quadroTarefas.findFirst({ where: { id: config.quadroReposicaoId, contaId, arquivadoEm: null }, select: { id: true, colunas: { select: colunasSelect } } });
      if (quadro) return { quadroId: quadro.id, colunas: quadro.colunas, etiquetaId: null, proprio: true };
    }
    if (!config?.quadroReposicaoCriadoEm) {
      const ativos = await tx.quadroTarefas.count({ where: { contaId, arquivadoEm: null } });
      if (ativos < LIMITES.quadrosPorConta) {
        const ultima = await tx.quadroTarefas.aggregate({ where: { contaId }, _max: { posicao: true } });
        const quadro = await tx.quadroTarefas.create({
          data: {
            contaId,
            nome: NOME_DO_QUADRO,
            descricao: DESCRICAO_DO_QUADRO,
            cor: "verde",
            posicao: posicaoNoFim(ultima._max.posicao),
            criadoPorId: contaId,
            colunas: { create: COLUNAS_DO_QUADRO.map((coluna, indice) => ({ nome: coluna.nome, papel: coluna.papel, posicao: (indice + 1) * ESPACO_POSICAO })) },
          },
          select: { id: true, colunas: { select: colunasSelect } },
        });
        const agora = new Date();
        await tx.configuracaoGeral.upsert({
          where: { userId: contaId },
          create: { userId: contaId, quadroReposicaoId: quadro.id, quadroReposicaoCriadoEm: agora },
          update: { quadroReposicaoId: quadro.id, quadroReposicaoCriadoEm: agora },
        });
        return { quadroId: quadro.id, colunas: quadro.colunas, etiquetaId: null, proprio: true };
      }
    }
    const padrao = await tx.quadroTarefas.findFirstOrThrow({
      where: { contaId, arquivadoEm: null },
      orderBy: [{ padrao: "desc" }, { posicao: "asc" }],
      select: { id: true, colunas: { select: colunasSelect } },
    });
    let etiqueta = await tx.etiquetaTarefa.findFirst({ where: { contaId, nome: { equals: ETIQUETA_DE_REPOSICAO, mode: "insensitive" } }, select: { id: true } });
    if (!etiqueta && (await tx.etiquetaTarefa.count({ where: { contaId } })) < LIMITES.etiquetasPorConta) {
      etiqueta = await tx.etiquetaTarefa.create({ data: { contaId, nome: ETIQUETA_DE_REPOSICAO, cor: "verde" }, select: { id: true } });
    }
    return { quadroId: padrao.id, colunas: padrao.colunas, etiquetaId: etiqueta?.id ?? null, proprio: false };
  });
}

export async function quadroDeReposicaoAtual(contaId: string): Promise<{ id: string; nome: string } | null> {
  const config = await prisma.configuracaoGeral.findUnique({ where: { userId: contaId }, select: { quadroReposicaoId: true } });
  if (!config?.quadroReposicaoId) return null;
  return prisma.quadroTarefas.findFirst({ where: { id: config.quadroReposicaoId, contaId, arquivadoEm: null }, select: { id: true, nome: true } });
}

export interface NovoCartao {
  chave: string;
  titulo: string;
  descricao: string;
  prazo: Dia;
  prioridade: PrioridadeTarefa;
  checklist: string[];
  vinculo: { tipo: TipoVinculoTarefa; id: string; rotulo: string; href: string };
  papel?: PapelNoQuadro;
}

export interface CartaoCriado {
  tarefaId: string;
  quadroId: string;
  itens: Array<{ id: string; texto: string }>;
}

export async function criarCartao(contaId: string, novo: NovoCartao): Promise<CartaoCriado> {
  const quadro = await garantirQuadroDeReposicao(contaId);
  const coluna = colunaDoPapel(quadro.colunas, novo.papel ?? "PARA_FAZER");
  const { tarefa } = await criarTarefa(
    contextoDoBeto(contaId),
    {
      titulo: novo.titulo.slice(0, LIMITES.titulo),
      descricao: novo.descricao.slice(0, LIMITES.descricao),
      quadroId: quadro.quadroId,
      colunaId: coluna?.id,
      prioridade: novo.prioridade,
      prazo: { data: novo.prazo },
      etiquetaIds: quadro.etiquetaId ? [quadro.etiquetaId] : [],
      checklist: novo.checklist.slice(0, LIMITES.itensChecklist),
      chaveOrigem: novo.chave,
      vinculo: { ...novo.vinculo, rotulo: novo.vinculo.rotulo.slice(0, 120) },
    },
    { origem: "EQUIPE_IA", agenteEquipe: AGENTE_DO_QUADRO }
  );
  const itens = await prisma.itemChecklistTarefa.findMany({ where: { tarefaId: tarefa.id }, orderBy: { posicao: "asc" }, select: { id: true, texto: true } });
  return { tarefaId: tarefa.id, quadroId: tarefa.quadroId, itens };
}

export interface MudancasNoCartao {
  titulo?: string;
  descricao?: string;
  prazo?: Dia;
  prioridade?: PrioridadeTarefa;
}

export async function atualizarCartao(tarefaId: string, mudancas: MudancasNoCartao): Promise<boolean> {
  const atual = await prisma.tarefa.findUnique({ where: { id: tarefaId }, select: { titulo: true, descricao: true, prazo: true, prioridade: true, arquivadaEm: true } });
  if (!atual || atual.arquivadaEm) return false;
  const titulo = mudancas.titulo?.slice(0, LIMITES.titulo);
  const descricao = mudancas.descricao?.slice(0, LIMITES.descricao);
  const prazo = mudancas.prazo ? fimDoDiaSp(mudancas.prazo) : undefined;
  const prazoMudou = prazo !== undefined && atual.prazo?.getTime() !== prazo.getTime();
  const dados = {
    ...(titulo !== undefined && titulo !== atual.titulo ? { titulo } : {}),
    ...(descricao !== undefined && descricao !== atual.descricao ? { descricao } : {}),
    ...(prazoMudou ? { prazo, prazoComHora: false } : {}),
    ...(mudancas.prioridade !== undefined && mudancas.prioridade !== atual.prioridade ? { prioridade: mudancas.prioridade } : {}),
  };
  if (Object.keys(dados).length === 0) return false;
  await prisma.$transaction(async (tx) => {
    await tx.tarefa.update({ where: { id: tarefaId }, data: { ...dados, versao: { increment: 1 } } });
    if (prazoMudou) {
      await registrarAtividade(tx, tarefaId, null, "PRAZO", { de: atual.prazo ? diaDe(atual.prazo) : null, para: mudancas.prazo ?? null, agente: AGENTE_DO_QUADRO });
    }
  });
  return true;
}

export interface ItemDoChecklist {
  chave: string;
  texto: string;
  itemChecklistId: string | null;
}

export async function sincronizarChecklist(tarefaId: string, desejados: ItemDoChecklist[], removidos: string[]): Promise<Map<string, string>> {
  const existentes = await prisma.itemChecklistTarefa.findMany({ where: { tarefaId }, orderBy: { posicao: "asc" }, select: { id: true, texto: true, concluido: true, posicao: true } });
  const porId = new Map(existentes.map((item) => [item.id, item]));
  const resultado = new Map<string, string>();
  let ultima = existentes.at(-1)?.posicao ?? 0;
  for (const desejado of desejados) {
    const texto = desejado.texto.slice(0, LIMITES.textoChecklist);
    const atual = desejado.itemChecklistId ? porId.get(desejado.itemChecklistId) : undefined;
    if (atual) {
      if (atual.texto !== texto) await prisma.itemChecklistTarefa.update({ where: { id: atual.id }, data: { texto } });
      resultado.set(desejado.chave, atual.id);
      continue;
    }
    if (existentes.length + resultado.size >= LIMITES.itensChecklist) continue;
    ultima += ESPACO_POSICAO;
    const criado = await prisma.itemChecklistTarefa.create({ data: { tarefaId, texto, posicao: ultima }, select: { id: true } });
    resultado.set(desejado.chave, criado.id);
  }
  const apagar = removidos.filter((id) => porId.get(id)?.concluido === false);
  if (apagar.length > 0) await prisma.itemChecklistTarefa.deleteMany({ where: { id: { in: apagar }, tarefaId } });
  return resultado;
}

export async function moverCartaoPara(contaId: string, tarefaId: string, papel: PapelNoQuadro): Promise<boolean> {
  const tarefa = await prisma.tarefa.findFirst({
    where: { id: tarefaId, contaId, arquivadaEm: null },
    select: { colunaId: true, quadro: { select: { arquivadoEm: true, colunas: { select: colunasSelect } } } },
  });
  if (!tarefa || tarefa.quadro.arquivadoEm) return false;
  const destino = colunaDoPapel(tarefa.quadro.colunas, papel);
  if (!destino || destino.id === tarefa.colunaId) return false;
  await moverTarefa(contextoDoBeto(contaId), tarefaId, { colunaId: destino.id });
  return true;
}

export async function papelDoCartao(contaId: string, tarefaId: string, colunaId?: string): Promise<PapelNoQuadro | null> {
  const tarefa = await prisma.tarefa.findFirst({ where: { id: tarefaId, contaId }, select: { colunaId: true, quadroId: true } });
  if (!tarefa) return null;
  const alvo = colunaId ?? tarefa.colunaId;
  const coluna = await prisma.colunaTarefas.findFirst({ where: { id: alvo, quadro: { contaId } }, select: { quadro: { select: { colunas: { select: colunasSelect } } } } });
  return coluna ? papelDaColuna(coluna.quadro.colunas, alvo) : null;
}

export async function comentarDoBeto(tarefaId: string, corpo: string, opcoes: { agora: Date; umPorDia?: boolean }): Promise<boolean> {
  if (opcoes.umPorDia) {
    const hoje = await prisma.comentarioTarefa.count({ where: { tarefaId, agenteEquipe: AGENTE_DO_QUADRO, createdAt: { gte: inicioDoDiaSp(diaDe(opcoes.agora)) } } });
    if (hoje > 0) return false;
  }
  await prisma.$transaction(async (tx) => {
    const criado = await tx.comentarioTarefa.create({
      data: { tarefaId, autorId: null, agenteEquipe: AGENTE_DO_QUADRO, corpo: semPontoDuplo(humanizarTexto(corpo)).slice(0, LIMITES.comentario), createdAt: opcoes.agora },
      select: { id: true },
    });
    await registrarAtividade(tx, tarefaId, null, "COMENTARIO", { comentarioId: criado.id, agente: AGENTE_DO_QUADRO });
  });
  return true;
}

export async function arquivarCartao(contaId: string, tarefaId: string): Promise<void> {
  const tarefa = await prisma.tarefa.findFirst({ where: { id: tarefaId, contaId }, select: { arquivadaEm: true } });
  if (!tarefa || tarefa.arquivadaEm) return;
  await executarAcao(contextoDoBeto(contaId), tarefaId, "arquivar");
}

const cartoesDoBeto = (contaId: string) => ({
  contaId,
  agenteEquipe: AGENTE_DO_QUADRO,
  arquivadaEm: null,
  OR: [{ chaveOrigem: { startsWith: CHAVE_DO_ENVIO } }, { chaveOrigem: { startsWith: CHAVE_DA_COMPRA } }],
});

export async function ordenarCartoesParaFazer(contaId: string): Promise<number> {
  const cartoes = await prisma.tarefa.findMany({
    where: { ...cartoesDoBeto(contaId), concluidaEm: null, coluna: { papel: "A_FAZER" } },
    select: { id: true, colunaId: true, posicao: true, prazo: true, numero: true },
  });
  const porColuna = new Map<string, typeof cartoes>();
  for (const cartao of cartoes) porColuna.set(cartao.colunaId, [...(porColuna.get(cartao.colunaId) ?? []), cartao]);
  let movidos = 0;
  for (const lista of porColuna.values()) {
    const posicoes = lista.map((c) => c.posicao).sort((a, b) => a - b);
    const desejada = [...lista].sort((a, b) => (a.prazo?.getTime() ?? Number.MAX_SAFE_INTEGER) - (b.prazo?.getTime() ?? Number.MAX_SAFE_INTEGER) || a.numero - b.numero);
    for (const [indice, cartao] of desejada.entries()) {
      if (cartao.posicao === posicoes[indice]) continue;
      await prisma.tarefa.update({ where: { id: cartao.id }, data: { posicao: posicoes[indice] } });
      movidos++;
    }
  }
  return movidos;
}

export async function realocarCartoesDeQuadroArquivado(contaId: string): Promise<number> {
  const presos = await prisma.tarefa.findMany({
    where: { ...cartoesDoBeto(contaId), concluidaEm: null, quadro: { arquivadoEm: { not: null } } },
    select: { id: true, colunaId: true, quadro: { select: { colunas: { select: colunasSelect } } } },
  });
  if (presos.length === 0) return 0;
  const destino = await garantirQuadroDeReposicao(contaId);
  for (const cartao of presos) {
    const papel = papelDaColuna(cartao.quadro.colunas, cartao.colunaId) ?? "PARA_FAZER";
    const coluna = colunaDoPapel(destino.colunas, papel);
    if (!coluna) continue;
    await moverTarefa(contextoDoBeto(contaId), cartao.id, { colunaId: coluna.id });
    if (destino.etiquetaId) {
      await prisma.tarefaEtiqueta.createMany({ data: [{ tarefaId: cartao.id, etiquetaId: destino.etiquetaId }], skipDuplicates: true });
    }
  }
  return presos.length;
}

export async function aposentarTarefasDiariasDoFull(contaId: string, agora: Date): Promise<number> {
  const abertas = await prisma.tarefa.findMany({
    where: { contaId, agenteEquipe: AGENTE_DO_QUADRO, chaveOrigem: { startsWith: CHAVE_DA_TAREFA_DIARIA_DO_FULL }, arquivadaEm: null, concluidaEm: null },
    select: { id: true },
  });
  for (const tarefa of abertas) {
    await comentarDoBeto(
      tarefa.id,
      `Esta lista diária deixou de existir. Os envios ao Full agora ficam no quadro ${NOME_DO_QUADRO}, um cartão por envio, com a data limite de cada um.`,
      { agora }
    );
    await arquivarCartao(contaId, tarefa.id);
  }
  return abertas.length;
}
