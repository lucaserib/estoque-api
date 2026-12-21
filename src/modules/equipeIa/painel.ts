import { prisma } from "@/lib/prisma";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { calcularDesempenhoAnuncios } from "@/modules/anuncios/desempenho";
import { calcularReposicaoConta } from "@/services/reposicaoService";
import { calcularSaudeAnuncios } from "@/services/saudeAnunciosService";
import { AGENTES, AGENTES_DISPONIVEIS, IDS_AGENTES, nomeDoAgente, type IdAgente } from "./agentes";
import { obterClienteMl } from "./clienteMl";
import { obterConfiguracaoDaLoja } from "./configuracao";
import type { ReputacaoResumida } from "./diagnostico/ciclo22";
import type { OfertaEquipeIa } from "./oferta";
import { inicioDoDiaSp } from "./orcamento";
import { planoQueInclui } from "./agentesDoPlano";
import { agentesDoPlano, planoDaConta } from "./plano";
import { diaDoResumo } from "./resumoDiario";

const DIA_MS = 24 * 60 * 60 * 1000;
const VARREDURAS = new Set(["buscar_perguntas"]);
const REPUTACAO_MS = 60 * 60 * 1000;
const REPUTACAO_FALHA_MS = 5 * 60 * 1000;
const DIAGNOSTICO_MS = 5 * 60 * 1000;
const DIAGNOSTICO_TEMPO_MAXIMO_MS = 8_000;

export interface TrabalhoDoDia {
  agente: string;
  tipo: string;
  status: string;
  createdAt: Date;
  concluidoEm: Date | null;
}

export interface PontoDoDia {
  agente: string;
  hora: number;
  esperando: boolean;
}

function horaDoDia(momento: Date, inicioDoDia: Date): number {
  const minutos = Math.max(0, Math.min(24 * 60 - 1, Math.floor((momento.getTime() - inicioDoDia.getTime()) / 60_000)));
  return Math.floor(minutos / 60) + (minutos % 60) / 60;
}

export function pontosDoDia(trabalhos: TrabalhoDoDia[], inicioDoDia: Date): PontoDoDia[] {
  return trabalhos
    .filter((trabalho) => !VARREDURAS.has(trabalho.tipo))
    .flatMap((trabalho): PontoDoDia[] => {
      if (trabalho.status === "CONCLUIDO" && trabalho.concluidoEm) return [{ agente: trabalho.agente, hora: horaDoDia(trabalho.concluidoEm, inicioDoDia), esperando: false }];
      if (trabalho.status === "ESPERANDO_PESSOA") return [{ agente: trabalho.agente, hora: horaDoDia(trabalho.createdAt, inicioDoDia), esperando: true }];
      return [];
    })
    .sort((a, b) => a.hora - b.hora);
}

function diaComoData(dia: string): Date {
  return new Date(`${dia}T12:00:00Z`);
}

function diaComoTexto(data: Date): string {
  return data.toISOString().slice(0, 10);
}

function segundaDaSemana(dia: string): string {
  const data = diaComoData(dia);
  return diaComoTexto(new Date(data.getTime() - ((data.getUTCDay() + 6) % 7) * DIA_MS));
}

export interface ResumoParaSemana {
  dia: string;
  perguntasRespondidas: number;
  mensagensRespondidas: number;
  ordens: number;
  custoMicro: bigint;
}

export interface SemanaDeTrabalho {
  inicio: string;
  minutosPoupados: number;
  custoCentavos: number | null;
}

export function semanasDeTrabalho(resumos: ResumoParaSemana[], minutos: OfertaEquipeIa["minutosPoupados"], podeVerCusto: boolean, agora: Date, quantas = 8): SemanaDeTrabalho[] {
  const atual = diaComoData(segundaDaSemana(diaDoResumo(agora)));
  const semanas = Array.from({ length: quantas }, (_, indice) => diaComoTexto(new Date(atual.getTime() - (quantas - 1 - indice) * 7 * DIA_MS)));
  return semanas.map((inicio) => {
    const daSemana = resumos.filter((resumo) => segundaDaSemana(resumo.dia) === inicio);
    const minutosPoupados = daSemana.reduce((total, r) => total + r.perguntasRespondidas * minutos.resposta + r.mensagensRespondidas * minutos.mensagem + r.ordens * minutos.ordem, 0);
    const micro = daSemana.reduce((total, r) => total + Number(r.custoMicro), 0);
    return { inicio, minutosPoupados, custoCentavos: podeVerCusto ? Math.round(micro / MICRO_POR_CENTAVO) : null };
  });
}

export interface DiaDoTempo {
  dia: string;
  medianaMin: number | null;
}

export function serieDoTempo(linhas: Array<{ dia: string; medianaRespostaSeg: number | null }>, agora: Date): DiaDoTempo[] {
  const hoje = diaComoData(diaDoResumo(agora));
  return Array.from({ length: 7 }, (_, indice) => {
    const dia = diaComoTexto(new Date(hoje.getTime() - (6 - indice) * DIA_MS));
    const segundos = linhas.find((linha) => linha.dia === dia)?.medianaRespostaSeg ?? null;
    return { dia, medianaMin: segundos === null ? null : Math.round(segundos / 6) / 10 };
  });
}

export function duracaoCurta(segundos: number): string {
  if (segundos < 60) return "menos de 1 min";
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  const resto = minutos % 60;
  return resto === 0 ? `${horas} h` : `${horas} h ${resto} min`;
}

export interface NumerosDoAgenteHoje {
  perguntasRespondidas: number;
  mensagensRespondidas: number;
  medianaRespostaSeg: number | null;
  ordens: number;
  trabalhos: number;
}

export function textoDoHoje(agente: string, numeros: NumerosDoAgenteHoje): string {
  if (agente === "nina") {
    const respondidas = numeros.perguntasRespondidas + numeros.mensagensRespondidas;
    if (respondidas === 0) return "Nenhuma pergunta respondida ainda hoje";
    const mediana = numeros.medianaRespostaSeg === null ? "" : `, mediana de ${duracaoCurta(numeros.medianaRespostaSeg)}`;
    return `${respondidas} ${respondidas === 1 ? "respondida" : "respondidas"}${mediana}`;
  }
  if (agente === "kubo") {
    if (numeros.ordens > 0) return `${numeros.ordens} ${numeros.ordens === 1 ? "pedido atendido" : "pedidos atendidos"} hoje`;
    if (numeros.trabalhos > 0) return "Resumo do dia montado";
    return "Nenhum pedido hoje ainda";
  }
  if (numeros.trabalhos === 0) return "Nada feito hoje ainda";
  return `${numeros.trabalhos} ${numeros.trabalhos === 1 ? "trabalho" : "trabalhos"} hoje`;
}

export interface NumerosDoDiagnostico {
  quantidade: number;
  centavos?: number;
}

function plural(quantidade: number, singular: string, varios: string): string {
  return `${quantidade} ${quantidade === 1 ? singular : varios}`;
}

function reais(centavos: number): string {
  return `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function encontrariaHoje(agente: IdAgente, numeros: NumerosDoDiagnostico, podeVerCusto: boolean): string | null {
  if (numeros.quantidade === 0) return null;
  switch (agente) {
    case "beto":
      return `${plural(numeros.quantidade, "produto", "produtos")} para repor`;
    case "duda":
      return `${plural(numeros.quantidade, "anúncio", "anúncios")} vendendo abaixo do custo`;
    case "lia":
      return `${plural(numeros.quantidade, "anúncio", "anúncios")} pausados, sem estoque ou sem vínculo`;
    case "caio":
      return plural(numeros.quantidade, "reclamação aberta", "reclamações abertas");
    case "teo":
      return podeVerCusto && numeros.centavos !== undefined
        ? `${reais(numeros.centavos)} de Ads em anúncios sem lucro nos últimos 30 dias`
        : `${plural(numeros.quantidade, "anúncio", "anúncios")} com Ads sem lucro nos últimos 30 dias`;
    default:
      return plural(numeros.quantidade, "item", "itens");
  }
}

export function posicaoNoTermometro(cor: string | null): number | null {
  const casamento = cor?.match(/^([1-5])_/);
  return casamento ? Number(casamento[1]) : null;
}

const memoriaReputacao = new Map<string, { ate: number; valor: ReputacaoResumida | null }>();
const memoriaDiagnostico = new Map<string, { ate: number; valor: Partial<Record<IdAgente, NumerosDoDiagnostico>> }>();

export function esquecerPainel(contaId?: string) {
  if (contaId) {
    memoriaReputacao.delete(contaId);
    memoriaDiagnostico.delete(contaId);
    return;
  }
  memoriaReputacao.clear();
  memoriaDiagnostico.clear();
}

export async function reputacaoDaLoja(contaId: string, agora: Date = new Date()): Promise<ReputacaoResumida | null> {
  const guardada = memoriaReputacao.get(contaId);
  if (guardada && guardada.ate > agora.getTime()) return guardada.valor;
  try {
    const conta = await prisma.mercadoLivreAccount.findFirst({ where: { userId: contaId, isActive: true }, orderBy: { createdAt: "asc" }, select: { id: true, mlUserId: true } });
    const valor = conta ? await obterClienteMl().lerReputacao(conta.id, conta.mlUserId) : null;
    memoriaReputacao.set(contaId, { ate: agora.getTime() + REPUTACAO_MS, valor });
    return valor;
  } catch {
    memoriaReputacao.set(contaId, { ate: agora.getTime() + REPUTACAO_FALHA_MS, valor: null });
    return null;
  }
}

function comTempoMaximo<T>(promessa: Promise<T>): Promise<T | null> {
  return Promise.race([promessa.catch(() => null), new Promise<null>((resolver) => setTimeout(() => resolver(null), DIAGNOSTICO_TEMPO_MAXIMO_MS).unref?.())]);
}

export async function numerosDoDiagnostico(contaId: string, agora: Date): Promise<Partial<Record<IdAgente, NumerosDoDiagnostico>>> {
  const guardado = memoriaDiagnostico.get(contaId);
  if (guardado && guardado.ate > agora.getTime()) return guardado.valor;
  const [reposicao, saude, desempenho, reclamacoes] = await Promise.all([
    comTempoMaximo(calcularReposicaoConta(contaId)),
    comTempoMaximo(calcularSaudeAnuncios(contaId)),
    comTempoMaximo(calcularDesempenhoAnuncios(contaId, new Date(agora.getTime() - 30 * DIA_MS), agora, agora)),
    comTempoMaximo(prisma.reclamacaoMl.count({ where: { contaId, status: "opened" } })),
  ]);
  const valor: Partial<Record<IdAgente, NumerosDoDiagnostico>> = {};
  if (reposicao) valor.beto = { quantidade: reposicao.sugestoes.filter((s) => s.status !== "ok").length };
  if (saude) {
    const grupo = (categoria: string) => saude.grupos.find((g) => g.categoria === categoria)?.anuncios ?? [];
    valor.duda = { quantidade: grupo("PRECO_ABAIXO_CUSTO").length };
    valor.lia = { quantidade: new Set([...grupo("PAUSADO"), ...grupo("SEM_ESTOQUE"), ...grupo("SEM_VINCULO")].map((a) => a.mlItemId)).size };
  }
  if (reclamacoes !== null) valor.caio = { quantidade: reclamacoes };
  if (desempenho) {
    const semLucro = desempenho.anuncios.filter((a) => a.gasto > 0 && (a.recomendacao.tipo === "PREJUIZO" || a.recomendacao.tipo === "SEM_MARGEM"));
    valor.teo = { quantidade: semLucro.length, centavos: semLucro.reduce((total, a) => total + a.gasto, 0) };
  }
  memoriaDiagnostico.set(contaId, { ate: agora.getTime() + DIAGNOSTICO_MS, valor });
  return valor;
}

export interface AgenteQueVem {
  id: IdAgente;
  nome: string;
  papel: string;
  faz: string;
  cor: string;
  corEscura: string;
  encontraria: string | null;
  plano: string | null;
}

export interface PainelDaEquipe {
  agoraHora: number;
  silencio: { inicioMin: number; fimMin: number } | null;
  pontos: PontoDoDia[];
  totais: { feitos: number; esperando: number };
  hoje: Record<string, string>;
  semanas: SemanaDeTrabalho[];
  tempo: { serie: DiaDoTempo[]; hojeMin: number | null };
  reputacao: (ReputacaoResumida & { posicao: number | null }) | null;
  queVem: AgenteQueVem[];
}

export async function montarPainel(usuario: { contaId: string; podeVerCusto: boolean }, agora: Date = new Date()): Promise<PainelDaEquipe> {
  const contaId = usuario.contaId;
  const inicio = inicioDoDiaSp(agora);
  const hoje = diaDoResumo(agora);
  const primeiraSemana = diaComoTexto(new Date(diaComoData(segundaDaSemana(hoje)).getTime() - 7 * 7 * DIA_MS));
  const seteDias = diaComoTexto(new Date(diaComoData(hoje).getTime() - 6 * DIA_MS));
  const [config, plano, trabalhos, resumos, reputacao, diagnostico, doPlano] = await Promise.all([
    obterConfiguracaoDaLoja(contaId),
    planoDaConta(contaId, agora),
    prisma.trabalhoEquipeIa.findMany({
      where: {
        contaId,
        OR: [
          { status: "CONCLUIDO", concluidoEm: { gte: inicio } },
          { status: "ESPERANDO_PESSOA", createdAt: { gte: inicio } },
        ],
      },
      select: { agente: true, tipo: true, status: true, createdAt: true, concluidoEm: true },
      orderBy: { createdAt: "asc" },
      take: 3000,
    }),
    prisma.resumoDiarioEquipe.findMany({
      where: { contaId, dia: { gte: primeiraSemana } },
      select: { dia: true, agente: true, trabalhos: true, perguntasRespondidas: true, mensagensRespondidas: true, ordens: true, medianaRespostaSeg: true, custoMicro: true },
    }),
    reputacaoDaLoja(contaId, agora),
    numerosDoDiagnostico(contaId, agora),
    agentesDoPlano(contaId, agora),
  ]);
  const pontos = pontosDoDia(trabalhos, inicio);
  const nomes = config.nomes as Record<string, unknown>;
  const linhasDeHoje = resumos.filter((r) => r.dia === hoje);
  const textosDeHoje = Object.fromEntries(
    AGENTES_DISPONIVEIS.map((agente) => {
      const linha = linhasDeHoje.find((l) => l.agente === agente);
      const feitosHoje = pontos.filter((p) => p.agente === agente && !p.esperando).length;
      return [
        agente,
        textoDoHoje(agente, {
          perguntasRespondidas: linha?.perguntasRespondidas ?? 0,
          mensagensRespondidas: linha?.mensagensRespondidas ?? 0,
          medianaRespostaSeg: linha?.medianaRespostaSeg ?? null,
          ordens: linha?.ordens ?? 0,
          trabalhos: Math.max(linha?.trabalhos ?? 0, feitosHoje),
        }),
      ];
    })
  );
  const serie = serieDoTempo(resumos.filter((r) => r.agente === "nina" && r.dia >= seteDias), agora);
  const silencio = config.silencioInicioMin !== null && config.silencioFimMin !== null ? { inicioMin: config.silencioInicioMin, fimMin: config.silencioFimMin } : null;
  return {
    agoraHora: horaDoDia(agora, inicio),
    silencio,
    pontos,
    totais: { feitos: pontos.filter((p) => !p.esperando).length, esperando: pontos.filter((p) => p.esperando).length },
    hoje: textosDeHoje,
    semanas: semanasDeTrabalho(resumos, plano.oferta.minutosPoupados, usuario.podeVerCusto, agora),
    tempo: { serie, hojeMin: serie.at(-1)?.medianaMin ?? null },
    reputacao: reputacao ? { ...reputacao, posicao: posicaoNoTermometro(reputacao.cor) } : null,
    queVem: IDS_AGENTES.filter((id) => !AGENTES[id].disponivel || !doPlano.includes(id)).map((id) => ({
      id,
      nome: nomeDoAgente(id, nomes),
      papel: AGENTES[id].papel,
      faz: AGENTES[id].faz,
      cor: AGENTES[id].cor,
      corEscura: AGENTES[id].corEscura,
      encontraria: diagnostico[id] ? encontrariaHoje(id, diagnostico[id], usuario.podeVerCusto) : null,
      plano: planoQueInclui(plano.oferta, id),
    })),
  };
}
