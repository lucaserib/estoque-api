import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar } from "@/lib/permissoes";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { AGENTES, nomeDoAgente, type IdAgente } from "./agentes";
import { agentesDoPlanoId, planoQueInclui } from "./agentesDoPlano";
import { implementacaoDe } from "./agentes/registro";
import type { LimitesDoAgente } from "./agentes/contrato";
import { agentesDaLoja, obterConfiguracaoDaLoja } from "./configuracao";
import { montarPainel } from "./painel";
import { FRACAO_SEM_MUDANCA, lerLimites, MINIMO_APROVADAS_PARA_FAZER, ofereceFazComLimite, type ContadoresAgente } from "./politica";
import { planoDaConta } from "./plano";
import { diaDoResumo } from "./resumoDiario";
import { estadosDosAgentes, type EstadoAgente } from "./sala";

const DIA_MS = 24 * 60 * 60 * 1000;
const NOMES_DOS_DIAS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

export interface ResumoDoDiaDoAgente {
  dia: string;
  trabalhos: number;
  perguntasRespondidas: number;
  mensagensRespondidas: number;
  ordens: number;
  aprovadas: number;
  aprovadasSemEdicao: number;
}

export interface DiaDoAgente {
  dia: string;
  feitos: number;
  semMudanca: number | null;
}

function feitosNoDia(agente: string, resumo: ResumoDoDiaDoAgente | undefined): number {
  if (!resumo) return 0;
  if (agente === "nina") return resumo.perguntasRespondidas + resumo.mensagensRespondidas;
  if (agente === "kubo") return resumo.trabalhos + resumo.ordens;
  return resumo.trabalhos;
}

export function serieDoMes(agente: string, resumos: ResumoDoDiaDoAgente[], agora: Date): DiaDoAgente[] {
  const hoje = new Date(`${diaDoResumo(agora)}T12:00:00Z`).getTime();
  return Array.from({ length: 30 }, (_, indice) => {
    const dia = new Date(hoje - (29 - indice) * DIA_MS).toISOString().slice(0, 10);
    const resumo = resumos.find((r) => r.dia === dia);
    return { dia, feitos: feitosNoDia(agente, resumo), semMudanca: resumo && resumo.aprovadas > 0 ? resumo.aprovadasSemEdicao / resumo.aprovadas : null };
  });
}

export function progressoParaFazer(contadores: ContadoresAgente): string | null {
  if (contadores.nivel === "FAZ_COM_LIMITE") return null;
  if (ofereceFazComLimite(contadores)) return "Faz com limite está liberado.";
  const faltam = MINIMO_APROVADAS_PARA_FAZER - contadores.aprovadosTotal;
  if (faltam > 0) return `Faz com limite libera com ${MINIMO_APROVADAS_PARA_FAZER} aprovadas e ${Math.round(FRACAO_SEM_MUDANCA * 100)}% sem mudança. Faltam ${faltam} ${faltam === 1 ? "aprovada" : "aprovadas"}.`;
  const atual = Math.floor((contadores.aprovadosSemMudanca / contadores.aprovadosTotal) * 100);
  return `Faz com limite libera com ${Math.round(FRACAO_SEM_MUDANCA * 100)}% das aprovadas sem mudança. Hoje está em ${atual}%.`;
}

function hora(minutos: number): string {
  const h = Math.floor(minutos / 60);
  const m = minutos % 60;
  return m === 0 ? `${h}h` : `${h}h${String(m).padStart(2, "0")}`;
}

export function rotinaEmTexto(rotina: { dias: number[]; horaMin: number | null; aCadaMin: number | null }): string {
  if (rotina.aCadaMin) return rotina.aCadaMin % 60 === 0 ? `a cada ${rotina.aCadaMin / 60} h` : `a cada ${rotina.aCadaMin} min`;
  const quando = rotina.horaMin === null ? "" : ` às ${hora(rotina.horaMin)}`;
  const dias = [...new Set(rotina.dias)].sort();
  if (dias.length === 7) return `todo dia${quando}`;
  if (dias.join(",") === "1,2,3,4,5") return `de segunda a sexta${quando}`;
  const nomes = dias.map((d) => NOMES_DOS_DIAS[d]);
  const lista = nomes.length > 1 ? `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}` : (nomes[0] ?? "");
  return `${lista}${quando}`;
}

export interface ResultadoDaDecisao {
  texto: string;
  tom: "ok" | "ajuste" | "recusa";
}

export function resultadoDaDecisao(proposta: { status: string; tipoAcao: string; valorAjustado: unknown }): ResultadoDaDecisao {
  if (proposta.tipoAcao === "PEDIDO_PARA_PESSOA") {
    if (proposta.status === "APROVADA") return { texto: "feito por você", tom: "ok" };
    if (proposta.status === "RECUSADA") return { texto: "dispensado", tom: "recusa" };
  }
  const ajustada = proposta.valorAjustado !== null && proposta.valorAjustado !== undefined;
  const aprovada = ajustada ? { texto: "aprovada com ajuste", tom: "ajuste" as const } : { texto: "aprovada sem mudança", tom: "ok" as const };
  switch (proposta.status) {
    case "EXECUTADA":
    case "APROVADA":
    case "AJUSTADA":
      return aprovada;
    case "SIMULADA":
      return { ...aprovada, texto: `${aprovada.texto}, sem envio (simulação)` };
    case "RECUSADA":
      return { texto: "recusada", tom: "recusa" };
    case "EXPIRADA":
      return { texto: "venceu sem decisão", tom: "recusa" };
    case "DESFEITA":
      return { texto: "desfeita", tom: "recusa" };
    case "SUBSTITUIDA":
      return { texto: "juntada pelo Kubo", tom: "ajuste" };
    case "FALHOU":
      return { texto: "não foi enviada", tom: "recusa" };
    default:
      return { texto: "esperando você", tom: "ajuste" };
  }
}

export interface PaginaDoAgente {
  agente: {
    id: IdAgente;
    nome: string;
    papel: string;
    faz: string;
    nunca: string;
    cor: string;
    disponivel: boolean;
    noPlano: boolean;
    planoQueInclui: string | null;
    estado: EstadoAgente | null;
    trabalhoAtual: string | null;
    ligado: boolean;
    nivel: string;
    nivelMaximo: string;
    ofereceFazComLimite: boolean;
    progresso: string | null;
  };
  hoje: { feitos: number; medianaMin: number | null; semMudanca30: number | null; custoCentavos: number | null };
  serie: DiaDoAgente[];
  decisoes: Array<{ id: string; titulo: string; resultado: ResultadoDaDecisao; motivo: string | null; em: string }>;
  rotinas: Array<{ titulo: string; quando: string; ativa: boolean }>;
  limites: LimitesDoAgente | null;
  silencio: { inicioMin: number; fimMin: number } | null;
  fatiaPercentual: number | null;
  aprendizados: Array<{ id: string; regra: string; ativa: boolean }>;
  custoCiclo: { centavos: number; fatiaCentavos: number; cacheFracao: number | null } | null;
  encontraria: string | null;
  podeConfigurar: boolean;
}

export async function montarPaginaDoAgente(usuario: { id: string; contaId: string; role: UserRole; podeVerCusto: boolean }, id: IdAgente, agora: Date = new Date()): Promise<PaginaDoAgente> {
  const contaId = usuario.contaId;
  const definicao = AGENTES[id];
  const config = await obterConfiguracaoDaLoja(contaId);
  const nomes = config.nomes as Record<string, unknown>;
  const silencio = config.silencioInicioMin !== null && config.silencioFimMin !== null ? { inicioMin: config.silencioInicioMin, fimMin: config.silencioFimMin } : null;
  const podeConfigurar = podeEditar(usuario.role, "EQUIPE_IA_CONFIGURAR");
  const plano = await planoDaConta(contaId, agora);
  const noPlano = agentesDoPlanoId(plano.oferta, plano.planoId).includes(id);
  const base = { id, nome: nomeDoAgente(id, nomes), papel: definicao.papel, faz: definicao.faz, nunca: definicao.nunca, cor: definicao.cor, disponivel: definicao.disponivel, noPlano, planoQueInclui: planoQueInclui(plano.oferta, id) };

  if (!definicao.disponivel || !noPlano) {
    const painel = await montarPainel(usuario, agora);
    return {
      agente: { ...base, estado: null, trabalhoAtual: null, ligado: false, nivel: "OBSERVA", nivelMaximo: "OBSERVA", ofereceFazComLimite: false, progresso: null },
      hoje: { feitos: 0, medianaMin: null, semMudanca30: null, custoCentavos: null },
      serie: [],
      decisoes: [],
      rotinas: [],
      limites: null,
      silencio,
      fatiaPercentual: null,
      aprendizados: [],
      custoCiclo: null,
      encontraria: painel.queVem.find((a) => a.id === id)?.encontraria ?? null,
      podeConfigurar,
    };
  }

  const desde = new Date(new Date(`${diaDoResumo(agora)}T12:00:00Z`).getTime() - 29 * DIA_MS).toISOString().slice(0, 10);
  const [agentes, resumos, decididas, rotinas, aprendizados] = await Promise.all([
    agentesDaLoja(contaId),
    prisma.resumoDiarioEquipe.findMany({ where: { contaId, agente: id, dia: { gte: desde } } }),
    prisma.propostaEquipeIa.findMany({
      where: { contaId, agente: id, status: { not: "ABERTA" } },
      orderBy: { updatedAt: "desc" },
      take: 8,
      select: { id: true, titulo: true, status: true, tipoAcao: true, valorAjustado: true, motivoRecusa: true, decididaEm: true, updatedAt: true },
    }),
    prisma.rotinaAgente.findMany({ where: { contaId, agente: id }, orderBy: { prioridade: "asc" }, select: { titulo: true, dias: true, horaMin: true, aCadaMin: true, ativa: true } }),
    prisma.aprendizadoLoja.findMany({ where: { contaId, agente: id }, orderBy: { createdAt: "desc" }, take: 20, select: { id: true, regra: true, ativa: true } }),
  ]);
  const daLoja = agentes.find((a) => a.agente === id);
  const pausada = config.pausada || Boolean(config.pausadaPeloAdminEm);
  const estados = daLoja ? await estadosDosAgentes(contaId, [daLoja], pausada, agora) : {};
  const contadores: ContadoresAgente = {
    nivel: (daLoja?.nivel ?? "SUGERE") as ContadoresAgente["nivel"],
    aprovadosTotal: daLoja?.linha?.aprovadosTotal ?? 0,
    aprovadosSemMudanca: daLoja?.linha?.aprovadosSemMudanca ?? 0,
    aprovadosSeguidos: daLoja?.linha?.aprovadosSeguidos ?? 0,
    recusadosSeguidos: daLoja?.linha?.recusadosSeguidos ?? 0,
    correcoesDeFato: daLoja?.linha?.correcoesDeFato ?? [],
  };
  const hoje = resumos.find((r) => r.dia === diaDoResumo(agora));
  const aprovadas30 = resumos.reduce((total, r) => total + r.aprovadas, 0);
  const semEdicao30 = resumos.reduce((total, r) => total + r.aprovadasSemEdicao, 0);
  const implementacao = implementacaoDe(id);
  const rotinasDaLoja =
    rotinas.length > 0
      ? rotinas
      : (implementacao?.rotinas ?? []).map((r) => ({ titulo: r.titulo, dias: "dias" in r.quando ? r.quando.dias : [], horaMin: "horaMin" in r.quando ? r.quando.horaMin : null, aCadaMin: "aCadaMin" in r.quando ? r.quando.aCadaMin : null, ativa: true }));
  const fracao = plano.oferta.fracaoPorAgente[id] ?? null;
  let custoCiclo: PaginaDoAgente["custoCiclo"] = null;
  if (usuario.podeVerCusto) {
    const uso = await prisma.usoIa.aggregate({
      where: { userId: contaId, agente: id, createdAt: { gte: plano.ciclo.inicio } },
      _sum: { custoMicroCentavos: true, tokensEntrada: true, tokensCacheLeitura: true, tokensCacheEscrita: true },
    });
    const entrada = Number(uso._sum.tokensEntrada ?? 0);
    const leitura = Number(uso._sum.tokensCacheLeitura ?? 0);
    const escrita = Number(uso._sum.tokensCacheEscrita ?? 0);
    custoCiclo = {
      centavos: Math.round(Number(uso._sum.custoMicroCentavos ?? 0) / MICRO_POR_CENTAVO),
      fatiaCentavos: Math.round((plano.tetoMicro * (fracao ?? 1)) / MICRO_POR_CENTAVO),
      cacheFracao: entrada + leitura + escrita > 0 ? leitura / (entrada + leitura + escrita) : null,
    };
  }
  return {
    agente: {
      ...base,
      estado: estados[id]?.estado ?? null,
      trabalhoAtual: estados[id]?.trabalhoAtual ?? null,
      ligado: daLoja?.ligado ?? false,
      nivel: daLoja?.nivel ?? "SUGERE",
      nivelMaximo: daLoja?.nivelMaximo ?? "SUGERE",
      ofereceFazComLimite: daLoja?.ofereceFazComLimite ?? false,
      progresso: daLoja && daLoja.nivelMaximo === "FAZ_COM_LIMITE" && id !== "kubo" ? progressoParaFazer(contadores) : null,
    },
    hoje: {
      feitos: feitosNoDia(id, hoje),
      medianaMin: hoje?.medianaRespostaSeg === null || hoje?.medianaRespostaSeg === undefined ? null : Math.round(hoje.medianaRespostaSeg / 6) / 10,
      semMudanca30: aprovadas30 > 0 ? semEdicao30 / aprovadas30 : null,
      custoCentavos: usuario.podeVerCusto ? Math.round(Number(hoje?.custoMicro ?? 0) / MICRO_POR_CENTAVO) : null,
    },
    serie: serieDoMes(id, resumos, agora),
    decisoes: decididas.map((p) => ({ id: p.id, titulo: p.titulo, resultado: resultadoDaDecisao(p), motivo: p.motivoRecusa, em: (p.decididaEm ?? p.updatedAt).toISOString() })),
    rotinas: rotinasDaLoja.map((r) => ({ titulo: r.titulo, quando: rotinaEmTexto(r), ativa: r.ativa })),
    limites: implementacao ? lerLimites(implementacao.limitesPadrao, (daLoja?.limites ?? {}) as Record<string, unknown>) : null,
    silencio,
    fatiaPercentual: fracao === null ? null : Math.round(fracao * 100),
    aprendizados,
    custoCiclo,
    encontraria: null,
    podeConfigurar,
  };
}
