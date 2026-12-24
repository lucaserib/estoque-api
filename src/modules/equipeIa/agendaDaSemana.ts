import { prisma } from "@/lib/prisma";
import { AGENTES, ehAgente, IDS_AGENTES, nomeDoAgente, type IdAgente } from "./agentes";
import { agentesDaLoja, obterConfiguracaoDaLoja } from "./configuracao";
import { diaEmSaoPaulo, segundaDaSemana } from "./rotinas/agenda";
import { sincronizarRotinasDaConta } from "./rotinas/cron";
import { previaDaRotina, quandoEmTexto, lerChaveDaLoja } from "./rotinas/daLoja";
import { ITENS } from "./rotinas/rotinaDaLoja";

const DIA_MS = 86_400_000;
const ROTULO_DO_DIA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export type SituacaoNaAgenda = "FEITA" | "EM_ANDAMENTO" | "FALHOU" | "NAO_RODOU" | "PREVISTA";

export interface OcorrenciaNaAgenda {
  rotinaId: string;
  titulo: string;
  hora: string;
  situacao: SituacaoNaAgenda;
  daLoja: boolean;
}

export interface LinhaDaAgenda {
  agente: IdAgente;
  nome: string;
  papel: string;
  cor: string;
  dias: OcorrenciaNaAgenda[][];
}

export interface AgendaDaSemana {
  inicio: string;
  dias: Array<{ data: string; rotulo: string; hoje: boolean }>;
  linhas: LinhaDaAgenda[];
  silencio: { inicioMin: number; fimMin: number } | null;
  tarefas: Array<{ id: string; titulo: string; agente: string | null; agenteNome: string | null; responsavel: string | null; prazo: string | null; concluida: boolean }>;
  rotinasDaLoja: Array<{ id: string; titulo: string; agente: string; agenteNome: string; quando: string; gastoTexto: string; ativa: boolean }>;
  podeConfigurar: boolean;
}

function meioDiaDe(data: string): Date {
  return new Date(`${data}T15:00:00Z`);
}

function diaDaSemana(data: string): number {
  return meioDiaDe(data).getUTCDay();
}


function hora(horaMin: number | null, aCadaMin: number | null): string {
  if (aCadaMin) return `a cada ${aCadaMin} min`;
  if (horaMin === null) return "";
  return `${Math.floor(horaMin / 60)}h${horaMin % 60 ? String(horaMin % 60).padStart(2, "0") : ""}`;
}

function situacaoDoTrabalho(status: string): SituacaoNaAgenda {
  if (status === "CONCLUIDO" || status === "ESPERANDO_PESSOA") return "FEITA";
  if (status === "FALHOU") return "FALHOU";
  return "EM_ANDAMENTO";
}

export async function montarAgenda(contaId: string, podeConfigurar: boolean, referencia: Date = new Date(), agora: Date = new Date()): Promise<AgendaDaSemana> {
  const inicio = segundaDaSemana(referencia);
  const datas = Array.from({ length: 7 }, (_, i) => diaEmSaoPaulo(new Date(meioDiaDe(inicio).getTime() + i * DIA_MS)));
  const hoje = diaEmSaoPaulo(agora);
  const config = await obterConfiguracaoDaLoja(contaId);
  if ((await prisma.rotinaAgente.count({ where: { contaId, origem: "PADRAO" } })) === 0) await sincronizarRotinasDaConta(contaId, agora);
  const desde = new Date(meioDiaDe(datas[0]).getTime() - DIA_MS);
  const ate = new Date(meioDiaDe(datas[6]).getTime() + DIA_MS);
  const [estados, rotinas, trabalhos, tarefas] = await Promise.all([
    agentesDaLoja(contaId),
    prisma.rotinaAgente.findMany({ where: { contaId, ativa: true }, orderBy: [{ horaMin: "asc" }, { titulo: "asc" }] }),
    prisma.trabalhoEquipeIa.findMany({ where: { contaId, origem: "ROTINA", createdAt: { gte: desde, lte: ate } }, select: { agente: true, tipo: true, status: true, createdAt: true, instrucao: true } }),
    prisma.tarefa.findMany({
      where: { contaId, origem: "EQUIPE_IA", arquivadaEm: null, OR: [{ concluidaEm: null }, { concluidaEm: { gte: desde } }] },
      orderBy: [{ concluidaEm: { sort: "asc", nulls: "first" } }, { prazo: { sort: "asc", nulls: "last" } }],
      take: 20,
      select: { id: true, titulo: true, agenteEquipe: true, prazo: true, concluidaEm: true, responsavel: { select: { name: true, email: true } } },
    }),
  ]);
  const nomes = config.nomes as Record<string, unknown>;
  const ligados = new Set(estados.filter((e) => e.ligado).map((e) => e.agente));
  ligados.add("kubo");
  const daLoja = rotinas.filter((r) => r.origem === "LOJA");
  const doTrabalho = (rotina: (typeof rotinas)[number], data: string) =>
    trabalhos.filter((t) => {
      if (t.agente !== rotina.agente || t.tipo !== rotina.tipo || diaEmSaoPaulo(t.createdAt) !== data) return false;
      if (rotina.origem !== "LOJA") return true;
      try {
        return (JSON.parse(t.instrucao ?? "{}") as { titulo?: string }).titulo === rotina.titulo;
      } catch {
        return false;
      }
    });

  const linhas: LinhaDaAgenda[] = IDS_AGENTES.filter((id) => ligados.has(id) || daLoja.some((r) => r.agente === id)).map((agente) => ({
    agente,
    nome: nomeDoAgente(agente, nomes),
    papel: AGENTES[agente].papel,
    cor: AGENTES[agente].cor,
    dias: datas.map((data) =>
      rotinas
        .filter((r) => r.agente === agente && (r.origem === "LOJA" || ligados.has(agente)) && (r.aCadaMin || r.dias.includes(diaDaSemana(data))) && diaEmSaoPaulo(r.createdAt) <= data)
        .map((rotina) => {
          const feitos = doTrabalho(rotina, data);
          const situacao: SituacaoNaAgenda = feitos.length > 0 ? situacaoDoTrabalho(feitos.some((f) => f.status === "FALHOU") ? "FALHOU" : feitos[feitos.length - 1].status) : data < hoje ? "NAO_RODOU" : "PREVISTA";
          return { rotinaId: rotina.id, titulo: rotina.titulo, hora: hora(rotina.horaMin, rotina.aCadaMin), situacao, daLoja: rotina.origem === "LOJA" };
        })
    ),
  }));

  return {
    inicio,
    dias: datas.map((data) => ({ data, rotulo: `${ROTULO_DO_DIA[diaDaSemana(data)]} ${Number(data.slice(8, 10))}`, hoje: data === hoje })),
    linhas,
    silencio: config.silencioInicioMin !== null && config.silencioFimMin !== null ? { inicioMin: config.silencioInicioMin, fimMin: config.silencioFimMin } : null,
    tarefas: tarefas.map((t) => ({
      id: t.id,
      titulo: t.titulo,
      agente: t.agenteEquipe,
      agenteNome: t.agenteEquipe && ehAgente(t.agenteEquipe) ? nomeDoAgente(t.agenteEquipe, nomes) : null,
      responsavel: t.responsavel?.name ?? t.responsavel?.email ?? null,
      prazo: t.prazo?.toISOString() ?? null,
      concluida: Boolean(t.concluidaEm),
    })),
    rotinasDaLoja: daLoja.map((r) => {
      const lida = lerChaveDaLoja(r.chave);
      const agente = ehAgente(r.agente) ? r.agente : "kubo";
      const previa = lida ? previaDaRotina({ item: lida.item, parametro: lida.parametro, dias: r.dias, horaMin: r.horaMin ?? 0, agente, titulo: r.titulo }) : null;
      return { id: r.id, titulo: r.titulo || (lida ? ITENS[lida.item].titulo(lida.parametro) : ""), agente, agenteNome: nomeDoAgente(agente, nomes), quando: quandoEmTexto(r.dias, r.horaMin), gastoTexto: previa?.gastoTexto ?? "0 créditos por mês", ativa: r.ativa };
    }),
    podeConfigurar,
  };
}
