import type { Prisma, PropostaEquipeIa, TrabalhoEquipeIa, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar } from "@/lib/permissoes";
import { AGENTES, nomeDoAgente, type IdAgente } from "./agentes";
import { agentesDaLoja, emSilencio, obterConfiguracaoDaLoja } from "./configuracao";
import { registrarEvento } from "./eventos";
import { registrarPasso } from "./rastro";
import { implementacaoDe } from "./agentes/registro";
import { executar, type ResultadoExecucao } from "./executor";
import { decidirCaminho, dentroDoLimite, lerLimites, ofereceFazComLimite, registrarDecisao } from "./politica";

export const VALIDADE_PROPOSTA_MS = 72 * 60 * 60 * 1000;

export interface NovaProposta {
  trabalho: Pick<TrabalhoEquipeIa, "id" | "contaId">;
  agente: IdAgente;
  tipoAcao: string;
  titulo: string;
  texto: string;
  contexto: Record<string, unknown>;
  memoria: Array<{ rotulo: string; valor: string }>;
  motivo: string;
  risco: string | null;
  referenciaTipo: string;
  referenciaId: string;
  modelo: string | null;
  versaoPrompt: string | null;
  precisaPessoa: boolean;
  agora?: Date;
  expiraEm?: Date | null;
  urgente?: { titulo: string } | null;
  antes?: Record<string, unknown> | null;
}

export interface ResultadoProposta {
  proposta: PropostaEquipeIa;
  caminho: "EXECUTOU" | "PESSOA";
  execucao: ResultadoExecucao | null;
}

async function aprovadoresDaConta(contaId: string, agente: IdAgente, escolhidos: string[]): Promise<Array<{ id: string; role: UserRole }>> {
  const pessoas = await prisma.user.findMany({
    where: { OR: [{ id: contaId }, { contaId }], bloqueadoEm: null },
    select: { id: true, role: true },
  });
  const podem = pessoas.filter((p) => podeEditar(p.role, AGENTES[agente].permissaoAprovar));
  if (escolhidos.length === 0) return podem;
  const filtrados = podem.filter((p) => escolhidos.includes(p.id));
  return filtrados.length > 0 ? filtrados : podem;
}

export async function avisarAprovadores(proposta: PropostaEquipeIa, agora: Date = new Date(), urgente: { titulo: string } | null = null): Promise<number> {
  const config = await obterConfiguracaoDaLoja(proposta.contaId);
  if (!urgente && emSilencio(config, agora)) return 0;
  const agente = proposta.agente as IdAgente;
  const nome = nomeDoAgente(agente, config.nomes as Record<string, unknown>);
  const pessoas = await aprovadoresDaConta(proposta.contaId, agente, config.avisarUsuarioIds);
  const recentes = await prisma.notification.findMany({
    where: { userId: { in: pessoas.map((p) => p.id) }, type: "EQUIPE_IA", readAt: null, createdAt: { gte: new Date(agora.getTime() - 30 * 60_000) } },
    select: { userId: true },
  });
  const jaAvisados = new Set(recentes.map((r) => r.userId));
  const destino = urgente ? pessoas : pessoas.filter((p) => !jaAvisados.has(p.id));
  if (destino.length === 0) return 0;
  await prisma.notification.createMany({
    data: destino.map((pessoa) => ({
      userId: pessoa.id,
      type: "EQUIPE_IA" as const,
      title: urgente ? `${nome}: ${urgente.titulo}` : `${nome} deixou algo para você decidir`,
      body: proposta.titulo.slice(0, 140),
      link: `/equipe-ia/aprovacoes?proposta=${proposta.id}`,
    })),
  });
  return destino.length;
}

export async function criarProposta(nova: NovaProposta): Promise<ResultadoProposta> {
  const agora = nova.agora ?? new Date();
  const proposta = await prisma.propostaEquipeIa.create({
    data: {
      contaId: nova.trabalho.contaId,
      trabalhoId: nova.trabalho.id,
      agente: nova.agente,
      tipoAcao: nova.tipoAcao,
      titulo: nova.titulo.slice(0, 200),
      depois: { texto: nova.texto, ...nova.contexto } as Prisma.InputJsonValue,
      ...(nova.antes ? { antes: nova.antes as Prisma.InputJsonValue } : {}),
      memoria: nova.memoria as unknown as Prisma.InputJsonValue,
      motivo: nova.motivo.slice(0, 500),
      risco: nova.risco?.slice(0, 500) ?? null,
      referenciaTipo: nova.referenciaTipo,
      referenciaId: nova.referenciaId,
      expiraEm: nova.expiraEm ?? new Date(agora.getTime() + VALIDADE_PROPOSTA_MS),
      modelo: nova.modelo,
      versaoPrompt: nova.versaoPrompt,
    },
  });

  const estado = (await agentesDaLoja(nova.trabalho.contaId)).find((a) => a.agente === nova.agente);
  const cabeNoLimite =
    estado?.nivel === "FAZ_COM_LIMITE" && !nova.precisaPessoa
      ? await dentroDoLimite({
          contaId: nova.trabalho.contaId,
          agente: nova.agente,
          tipoAcao: nova.tipoAcao,
          referenciaId: nova.referenciaId,
          limites: lerLimites(implementacaoDe(nova.agente)?.limitesPadrao ?? { porDia: null, porAnuncioPorSemana: null }, estado.limites),
          agora,
        })
      : true;
  const caminho = estado && !nova.precisaPessoa ? decidirCaminho({ nivel: estado.nivel, tipoAcao: nova.tipoAcao, dentroDoLimite: cabeNoLimite }) : "PESSOA";
  await registrarPasso({
    trabalhoId: nova.trabalho.id,
    contaId: nova.trabalho.contaId,
    tipo: "PROPOSTA",
    inicio: agora,
    duracaoMs: Date.now() - agora.getTime(),
    ok: true,
    resumo: `${nova.tipoAcao}, caminho ${caminho}${nova.precisaPessoa ? ", precisa da pessoa" : ""}`,
  });
  if (caminho === "EXECUTAR") {
    const execucao = await executar(proposta.id, { agora });
    if (execucao.status === "EXECUTADA" || execucao.status === "SIMULADA") {
      return { proposta, caminho: "EXECUTOU", execucao };
    }
  }

  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: nova.trabalho.id, status: { in: ["EM_ANDAMENTO", "NA_FILA"] } },
    data: { status: "ESPERANDO_PESSOA" },
  });
  await registrarEvento({
    contaId: nova.trabalho.contaId,
    agente: nova.agente,
    tipo: nova.texto ? "PROPOSTA" : "ESPERANDO_PESSOA",
    texto: nova.texto ? `deixou pronta para você: ${nova.titulo}` : `separou para você responder: ${nova.titulo}`,
    trabalhoId: nova.trabalho.id,
    propostaId: proposta.id,
  });
  await avisarAprovadores(proposta, agora, nova.urgente ?? null).catch(() => 0);
  return { proposta, caminho: "PESSOA", execucao: null };
}

export async function registrarDecisaoDoAgente(
  contaId: string,
  agente: IdAgente,
  decisao: { aprovada: boolean; mudou: boolean; correcaoDeFato: boolean },
  agora: Date = new Date()
): Promise<{ rebaixou: boolean; ofereceu: boolean }> {
  const linha = await prisma.agenteLoja.findUnique({ where: { contaId_agente: { contaId, agente } } });
  if (!linha) return { rebaixou: false, ofereceu: false };
  const { contadores, rebaixar } = registrarDecisao(
    {
      nivel: linha.nivel,
      aprovadosTotal: linha.aprovadosTotal,
      aprovadosSemMudanca: linha.aprovadosSemMudanca,
      aprovadosSeguidos: linha.aprovadosSeguidos,
      recusadosSeguidos: linha.recusadosSeguidos,
      correcoesDeFato: linha.correcoesDeFato,
    },
    decisao,
    agora
  );
  const oferece = !rebaixar && !linha.ofertaNivelEm && ofereceFazComLimite(contadores);
  await prisma.agenteLoja.update({
    where: { id: linha.id },
    data: {
      nivel: contadores.nivel,
      aprovadosTotal: contadores.aprovadosTotal,
      aprovadosSemMudanca: contadores.aprovadosSemMudanca,
      aprovadosSeguidos: contadores.aprovadosSeguidos,
      recusadosSeguidos: contadores.recusadosSeguidos,
      correcoesDeFato: contadores.correcoesDeFato,
      ...(oferece ? { ofertaNivelEm: agora } : {}),
    },
  });
  const config = await obterConfiguracaoDaLoja(contaId);
  const nome = nomeDoAgente(agente, config.nomes as Record<string, unknown>);
  if (rebaixar) {
    await registrarEvento({ contaId, agente, tipo: "NIVEL", texto: "voltou para o nível Sugere depois de recusas ou correções seguidas." });
    await prisma.notification.create({
      data: { userId: contaId, type: "EQUIPE_IA", title: `${nome} voltou para o nível Sugere`, body: "Houve recusas ou correções seguidas. Ela volta a esperar o seu ok em tudo.", link: "/equipe-ia" },
    });
  }
  if (oferece) {
    await prisma.notification.create({
      data: {
        userId: contaId,
        type: "EQUIPE_IA",
        title: `${nome} pode responder sozinha`,
        body: `Das últimas ${contadores.aprovadosTotal} respostas, ${contadores.aprovadosSemMudanca} saíram sem mudança. Quer liberar o nível Faz com limite?`,
        link: "/equipe-ia",
      },
    });
  }
  return { rebaixou: rebaixar, ofereceu: oferece };
}
