import { Prisma, type ConfiguracaoEquipeIa, type RotinaAgente } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "../acesso";
import { ehAgente } from "../agentes";
import type { QuandoRotina } from "../agentes/contrato";
import { agentesImplementados, implementacaoDe } from "../agentes/registro";
import { agentesDaLoja } from "../configuracao";
import { enfileirar } from "../fila";
import { decidirRotina, proximoSlot } from "./agenda";
import { lerChaveDaLoja } from "./daLoja";
import { agenteAcimaDaFatia } from "../orcamento";

const LOTE_PADRAO = 200;
const PARALELO_PADRAO = 10;
const ORCAMENTO_PADRAO_MS = 20_000;

export interface OpcoesDaRodada {
  lote?: number;
  orcamentoMs?: number;
  paralelo?: number;
}

type Resultado = "ENFILEIRADA" | "ADIADA" | "NADA";

interface ContextoDaRodada {
  agentes(contaId: string): ReturnType<typeof agentesDaLoja>;
  config(contaId: string): Promise<ConfiguracaoEquipeIa | null>;
  disponivel(contaId: string): Promise<boolean>;
}

function memo<T>(fazer: (contaId: string) => Promise<T>): (contaId: string) => Promise<T> {
  const guardados = new Map<string, Promise<T>>();
  return (contaId) => {
    const existente = guardados.get(contaId);
    if (existente) return existente;
    const novo = fazer(contaId);
    guardados.set(contaId, novo);
    return novo;
  };
}

function contextoDaRodada(agora: Date): ContextoDaRodada {
  const config = memo((contaId) => prisma.configuracaoEquipeIa.findUnique({ where: { contaId } }));
  const acesso = memo((contaId) => obterAcessoEquipe(contaId, agora).then((a) => a.disponivel));
  return {
    agentes: memo((contaId) => agentesDaLoja(contaId)),
    config,
    disponivel: async (contaId) => {
      const lida = await config(contaId);
      return Boolean(lida?.ligada && !lida.pausada && !lida.pausadaPeloAdminEm) && (await acesso(contaId));
    },
  };
}

async function emParalelo<T>(itens: T[], limite: number, fazer: (item: T) => Promise<void>): Promise<void> {
  let proximo = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, async () => {
      while (proximo < itens.length) await fazer(itens[proximo++]);
    })
  );
}

function quandoDa(rotina: Pick<RotinaAgente, "aCadaMin" | "dias" | "horaMin">): QuandoRotina {
  return rotina.aCadaMin ? { aCadaMin: rotina.aCadaMin } : { dias: rotina.dias, horaMin: rotina.horaMin ?? 0 };
}

export async function sincronizarRotinasDaConta(contaId: string, agora: Date = new Date()): Promise<void> {
  const estados = await agentesDaLoja(contaId);
  for (const agente of agentesImplementados()) {
    const ligado = estados.some((e) => e.agente === agente.id && e.ligado);
    for (const rotina of agente.rotinas) {
      const onde = { contaId_agente_chave: { contaId, agente: agente.id, chave: rotina.chave } };
      const existente = await prisma.rotinaAgente.findUnique({ where: onde });
      if (!ligado) {
        if (existente?.ativa) await prisma.rotinaAgente.update({ where: onde, data: { ativa: false } });
        continue;
      }
      const forma = {
        tipo: rotina.tipo,
        titulo: rotina.titulo,
        faixa: rotina.faixa,
        urgente: rotina.urgente,
        prioridade: rotina.prioridade,
        dias: "dias" in rotina.quando ? rotina.quando.dias : [],
        horaMin: "horaMin" in rotina.quando ? rotina.quando.horaMin : null,
        aCadaMin: "aCadaMin" in rotina.quando ? rotina.quando.aCadaMin : null,
      };
      if (!existente) {
        await prisma.rotinaAgente.createMany({ data: [{ contaId, agente: agente.id, chave: rotina.chave, ...forma, proximaEm: proximoSlot(rotina.quando, agora) }], skipDuplicates: true });
      } else if (!existente.ativa) {
        await prisma.rotinaAgente.update({ where: onde, data: { ...forma, ativa: true, proximaEm: proximoSlot(rotina.quando, agora) } });
      }
    }
  }
}

async function garantirRotinasFaltantes(agora: Date, somenteContas?: string[]): Promise<void> {
  const ROTINAS_DO_KUBO = implementacaoDe("kubo")?.rotinas.length ?? 1;
  const daConta = somenteContas?.length ? Prisma.sql`AND c."contaId" IN (${Prisma.join(somenteContas)})` : Prisma.empty;
  const semRotina = await prisma.$queryRaw<{ contaId: string }[]>`
    SELECT c."contaId" FROM "configuracoes_equipe_ia" c
    WHERE c."ligada" = true ${daConta}
      AND (SELECT COUNT(*) FROM "rotinas_agente" r WHERE r."contaId" = c."contaId" AND r."agente" = 'kubo' AND r."origem" = 'PADRAO') < ${ROTINAS_DO_KUBO}
    LIMIT 100`;
  for (const { contaId } of semRotina) await sincronizarRotinasDaConta(contaId, agora);
}

async function avancar(rotina: RotinaAgente, dados: { proximaEm: Date; ultimaEm?: Date; ativa?: boolean }): Promise<boolean> {
  const { count } = await prisma.rotinaAgente.updateMany({ where: { id: rotina.id, proximaEm: rotina.proximaEm }, data: dados });
  return count === 1;
}

async function rodarRotinaDaLoja(rotina: RotinaAgente, agora: Date, contexto: ContextoDaRodada): Promise<boolean> {
  const proxima = proximoSlot(quandoDa(rotina), agora);
  const lida = lerChaveDaLoja(rotina.chave);
  if (!lida || !ehAgente(rotina.agente)) {
    await avancar(rotina, { proximaEm: proxima, ativa: false });
    return false;
  }
  const config = await contexto.config(rotina.contaId);
  if (!config || !(await contexto.disponivel(rotina.contaId))) {
    await avancar(rotina, { proximaEm: proxima });
    return false;
  }
  const decisao = decidirRotina(rotina, agora, config);
  if (decisao.acao === "ADIAR") {
    await avancar(rotina, { proximaEm: decisao.ate });
    return false;
  }
  if (!(await avancar(rotina, { proximaEm: proxima, ultimaEm: agora }))) return false;
  const { novo } = await enfileirar({
    contaId: rotina.contaId,
    agente: rotina.agente,
    tipo: rotina.tipo,
    origem: "ROTINA",
    chave: `${rotina.chave}:${rotina.proximaEm.toISOString()}`,
    titulo: rotina.titulo,
    instrucao: JSON.stringify({ ...lida, titulo: rotina.titulo }),
    prioridade: rotina.prioridade,
    faixa: rotina.faixa,
    textoEvento: null,
  });
  return novo;
}

async function rodarUma(rotina: RotinaAgente, agora: Date, contexto: ContextoDaRodada): Promise<Resultado> {
  if (rotina.origem === "LOJA") return (await rodarRotinaDaLoja(rotina, agora, contexto)) ? "ENFILEIRADA" : "NADA";
  const agente = ehAgente(rotina.agente) ? implementacaoDe(rotina.agente) : undefined;
  const padrao = agente?.rotinas.find((r) => r.chave === rotina.chave);
  const proxima = proximoSlot(quandoDa(rotina), agora);
  const estado = agente ? (await contexto.agentes(rotina.contaId)).find((a) => a.agente === rotina.agente) : undefined;
  if (!agente || !padrao || !estado?.ligado) {
    await avancar(rotina, { proximaEm: proxima, ativa: false });
    return "NADA";
  }
  const config = await contexto.config(rotina.contaId);
  if (!config || !(await contexto.disponivel(rotina.contaId))) {
    await avancar(rotina, { proximaEm: proxima });
    return "NADA";
  }
  if (!rotina.urgente && (await agenteAcimaDaFatia(rotina.contaId, agente.id, agora))) {
    await avancar(rotina, { proximaEm: proxima });
    return "NADA";
  }
  const decisao = decidirRotina(rotina, agora, config);
  if (decisao.acao === "ADIAR") return (await avancar(rotina, { proximaEm: decisao.ate })) ? "ADIADA" : "NADA";
  if (!(await avancar(rotina, { proximaEm: proxima, ultimaEm: agora }))) return "NADA";
  const { novo } = await enfileirar({
    contaId: rotina.contaId,
    agente: agente.id,
    tipo: rotina.tipo,
    origem: "ROTINA",
    chave: padrao.chaveDoTrabalho(rotina.proximaEm),
    titulo: rotina.titulo,
    prioridade: rotina.prioridade,
    faixa: rotina.faixa,
    textoEvento: null,
  });
  return novo ? "ENFILEIRADA" : "NADA";
}

export async function rodarRotinas(agora: Date = new Date(), somenteContas?: string[], opcoes: OpcoesDaRodada = {}): Promise<{ enfileiradas: number; adiadas: number }> {
  const inicio = Date.now();
  const lote = Math.max(1, opcoes.lote ?? LOTE_PADRAO);
  const orcamentoMs = opcoes.orcamentoMs ?? ORCAMENTO_PADRAO_MS;
  const paralelo = Math.max(1, opcoes.paralelo ?? PARALELO_PADRAO);
  await garantirRotinasFaltantes(agora, somenteContas);
  const contexto = contextoDaRodada(agora);
  const vistas = new Set<string>();
  let enfileiradas = 0;
  let adiadas = 0;
  for (;;) {
    const devidas = (
      await prisma.rotinaAgente.findMany({
        where: { ativa: true, proximaEm: { lte: agora }, ...(somenteContas ? { contaId: { in: somenteContas } } : {}) },
        orderBy: [{ proximaEm: "asc" }, { id: "asc" }],
        take: lote,
      })
    ).filter((r) => !vistas.has(r.id));
    if (devidas.length === 0) break;
    await emParalelo(devidas, paralelo, async (rotina) => {
      vistas.add(rotina.id);
      const resultado = await rodarUma(rotina, agora, contexto);
      if (resultado === "ENFILEIRADA") enfileiradas++;
      else if (resultado === "ADIADA") adiadas++;
    });
    if (devidas.length < lote || Date.now() - inicio >= orcamentoMs) break;
  }
  return { enfileiradas, adiadas };
}
