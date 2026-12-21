import { ehAgente, type IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { ATIVIDADE, BALCAO, CASA, SAIDA, VISITA, type Lugar } from "./planta";

export const FILA_MAXIMA = 6;
export const IDADE_MAXIMA_MS = 2 * 60_000;
export const BALAO_SEGUNDOS = 3.5;
export const LIMITE_DO_BALAO = 80;

export interface AgenteEmMovimento {
  id: IdAgente;
  estado: EstadoAgente;
}

export interface PropostaNoBalcao {
  agente: string;
  titulo: string;
  expiraEm: string | null;
}

export type Movimento =
  | { tipo: "atividade"; agente: IdAgente; texto: string; seq: string }
  | { tipo: "visita"; agente: IdAgente; para: IdAgente; texto: string; seq: string }
  | { tipo: "balcao"; agente: IdAgente; seq: string }
  | { tipo: "saida"; agente: IdAgente; texto: string; simulacao: boolean; doBalcao: boolean; seq: string }
  | { tipo: "volta"; agente: IdAgente; texto: string; seq: string }
  | { tipo: "fala"; agente: IdAgente; texto: string; seq: string };

export type Passo =
  | { tipo: "andar"; destino: Lugar; modo: "rota" | "y" | "x" }
  | { tipo: "falar"; texto: string; segundos: number }
  | { tipo: "esperar"; segundos: number }
  | { tipo: "selo"; segundos: number }
  | { tipo: "sair-do-balcao" }
  | { tipo: "entrar-no-balcao" };

export interface ContextoDoMovimento {
  agentes: AgenteEmMovimento[];
  balcao: IdAgente[];
  trabalhosVistos: ReadonlySet<string>;
  agora: number;
  esperando?: PropostaNoBalcao[];
}

const PARADOS = new Set<EstadoAgente>(["DESLIGADO", "FORA_DO_PLANO"]);

function prazo(proposta: PropostaNoBalcao): number {
  return proposta.expiraEm ? Date.parse(proposta.expiraEm) : Number.POSITIVE_INFINITY;
}

export function balcaoDesejado(agentes: AgenteEmMovimento[], esperando: PropostaNoBalcao[]): IdAgente[] {
  const estados = new Map(agentes.map((a) => [a.id, a.estado]));
  const ordem = esperando.map((p, i) => ({ p, i })).sort((a, b) => prazo(a.p) - prazo(b.p) || a.i - b.i);
  const balcao: IdAgente[] = [];
  for (const { p } of ordem) {
    if (balcao.length >= BALCAO.length) break;
    if (!ehAgente(p.agente) || balcao.includes(p.agente)) continue;
    if (estados.get(p.agente) !== "ESPERANDO") continue;
    balcao.push(p.agente);
  }
  return balcao;
}

export function balaoFixoDo(balcao: IdAgente[], esperando: PropostaNoBalcao[]): { agente: IdAgente; texto: string } | null {
  const primeiro = balcao[0];
  if (!primeiro) return null;
  const proposta = esperando.filter((p) => p.agente === primeiro).sort((a, b) => prazo(a) - prazo(b))[0];
  return proposta ? { agente: primeiro, texto: textoDoBalao(proposta.titulo, false) } : null;
}

export function posicoesDePartida(agentes: AgenteEmMovimento[], esperando: PropostaNoBalcao[]): { balcao: IdAgente[]; lugares: Record<IdAgente, Lugar>; balaoFixo: { agente: IdAgente; texto: string } | null } {
  const balcao = balcaoDesejado(agentes, esperando);
  const lugares = Object.fromEntries(agentes.map((a) => [a.id, balcao.includes(a.id) ? BALCAO[balcao.indexOf(a.id)] : CASA[a.id]])) as Record<IdAgente, Lugar>;
  return { balcao, lugares, balaoFixo: balaoFixoDo(balcao, esperando) };
}

export function textoDoBalao(texto: string, maiuscula = true): string {
  const limpo = texto.trim().replace(/\s+/g, " ");
  const inicio = maiuscula ? limpo.charAt(0).toUpperCase() + limpo.slice(1) : limpo;
  return inicio.length > LIMITE_DO_BALAO ? `${inicio.slice(0, LIMITE_DO_BALAO - 1).trimEnd()}…` : inicio;
}

function podeSeMexer(ctx: ContextoDoMovimento, id: string): id is IdAgente {
  if (!ehAgente(id)) return false;
  const estado = ctx.agentes.find((a) => a.id === id)?.estado;
  return Boolean(estado) && !PARADOS.has(estado as EstadoAgente);
}

export function movimentoDoEvento(evento: EventoPublico, ctx: ContextoDoMovimento): Movimento | null {
  if (ctx.agora - Date.parse(evento.em) > IDADE_MAXIMA_MS) return null;
  const agente = evento.agente;
  if (!podeSeMexer(ctx, agente)) return null;
  const texto = textoDoBalao(evento.texto);
  const seq = evento.seq;
  switch (evento.tipo) {
    case "TRABALHANDO": {
      const chave = evento.trabalhoId ?? `seq:${seq}`;
      if (ctx.trabalhosVistos.has(chave)) return null;
      return ATIVIDADE[agente] ? { tipo: "atividade", agente, texto, seq } : { tipo: "fala", agente, texto, seq };
    }
    case "TRABALHO_CRIADO": {
      const de = typeof evento.dados?.de === "string" ? evento.dados.de : null;
      if (de && de !== agente && podeSeMexer(ctx, de) && VISITA[agente]) return { tipo: "visita", agente: de, para: agente, texto, seq };
      return { tipo: "fala", agente, texto, seq };
    }
    case "PROPOSTA":
    case "ESPERANDO_PESSOA":
      return balcaoDesejado(ctx.agentes, ctx.esperando ?? []).includes(agente) ? { tipo: "balcao", agente, seq } : null;
    case "EXECUTADO":
    case "SIMULADO":
    case "DESFEITO":
      return { tipo: "saida", agente, texto, simulacao: evento.tipo === "SIMULADO", doBalcao: ctx.balcao.includes(agente), seq };
    case "RECUSADO":
    case "EXPIROU":
      return { tipo: "volta", agente, texto, seq };
    case "PRONTO":
    case "RESUMO":
      return { tipo: "fala", agente, texto, seq };
    default:
      return null;
  }
}

export function filaDeMovimentos(eventos: EventoPublico[], ctx: ContextoDoMovimento): { movimentos: Movimento[]; trabalhosVistos: Set<string> } {
  const vistos = new Set(ctx.trabalhosVistos);
  const porAgente = new Map<IdAgente, Movimento>();
  const ordenados = [...eventos].sort((a, b) => (BigInt(a.seq) < BigInt(b.seq) ? -1 : 1));
  for (const evento of ordenados) {
    const movimento = movimentoDoEvento(evento, { ...ctx, trabalhosVistos: vistos });
    if (evento.tipo === "TRABALHANDO") vistos.add(evento.trabalhoId ?? `seq:${evento.seq}`);
    if (!movimento) continue;
    porAgente.delete(movimento.agente);
    porAgente.set(movimento.agente, movimento);
  }
  return { movimentos: [...porAgente.values()].slice(-FILA_MAXIMA), trabalhosVistos: vistos };
}

export function passosDoMovimento(movimento: Movimento): Passo[] {
  const casa = CASA[movimento.agente];
  const falar = (texto: string): Passo => ({ tipo: "falar", texto, segundos: BALAO_SEGUNDOS });
  switch (movimento.tipo) {
    case "atividade": {
      const canto = ATIVIDADE[movimento.agente];
      if (!canto) return [falar(movimento.texto)];
      return [{ tipo: "andar", destino: canto, modo: "y" }, falar(movimento.texto), { tipo: "esperar", segundos: 2.6 }, { tipo: "andar", destino: casa, modo: "x" }];
    }
    case "visita": {
      const visita = VISITA[movimento.para];
      if (!visita) return [falar(movimento.texto)];
      return [{ tipo: "andar", destino: visita, modo: "rota" }, falar(movimento.texto), { tipo: "esperar", segundos: 0.9 }, { tipo: "andar", destino: casa, modo: "rota" }];
    }
    case "balcao":
      return [{ tipo: "entrar-no-balcao" }];
    case "saida":
      return [
        ...(movimento.doBalcao ? [{ tipo: "sair-do-balcao" } as Passo] : []),
        { tipo: "andar", destino: SAIDA, modo: "rota" },
        ...(movimento.simulacao ? [{ tipo: "selo", segundos: 4 } as Passo] : []),
        falar(movimento.texto),
        { tipo: "esperar", segundos: 0.8 },
        { tipo: "andar", destino: casa, modo: "rota" },
      ];
    case "volta":
      return [{ tipo: "sair-do-balcao" }, falar(movimento.texto), { tipo: "andar", destino: casa, modo: "rota" }];
    case "fala":
      return [falar(movimento.texto)];
  }
}
