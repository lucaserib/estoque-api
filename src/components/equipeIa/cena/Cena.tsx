"use client";

import Link from "next/link";
import { useId, type CSSProperties } from "react";
import { cn } from "@/lib/utils";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "../EstadoDoAgente";
import { BASE_DO_SPRITE, Cubinho, SPRITE_NA_CENA } from "./Cubinho";
import { aparenciaNaCena, rotuloDoAgente, type AparenciaNaCena, type CaminhoDoErro } from "./estados";
import { CASA, PECAS, camadaDaProfundidade, profundidade, type Lugar } from "./planta";
import { Contexto, idsDaCena } from "./pecas/contexto";
import { PecaDaCena, type EstadoDasPecas } from "./pecas";
import { Paredes } from "./pecas/Paredes";
import { Piso } from "./pecas/Piso";
import { corDoUniforme, paletaDaCena, type TemaCena } from "./paleta";
import { ALTURA_CENA, LARGURA_CENA, projetar } from "./projetar";

export type EstadoNaCena = EstadoAgente;

export interface AgenteDaCena {
  id: IdAgente;
  nome: string;
  papel: string;
  cor: string;
  corEscura: string;
  estado: EstadoNaCena;
  detalhe?: string | null;
  abertas?: number;
  plano?: string | null;
  encontraria?: string | null;
  caminho?: CaminhoDoErro | null;
}

export interface LugarNaCena {
  x: number;
  y: number;
  segundos: number;
  profundidade: number;
  olhar: "esquerda" | "direita";
  andando: boolean;
}

export interface BalaoNaCena {
  texto: string;
  fixo: boolean;
}

export interface AvisoNaCena {
  texto: string;
  rotulo: string;
  href: string;
}

export interface PropsCena {
  agentes: AgenteDaCena[];
  tema: TemaCena;
  ambiente: string;
  corLoja: string | null;
  loja: { nome: string | null; logoUrl: string | null };
  semCredito?: boolean;
  avisoDoKubo?: AvisoNaCena | null;
  selecionado?: string | null;
  aoEscolher?: (id: string) => void;
  aoPersonalizar?: () => void;
  lugares?: Partial<Record<string, LugarNaCena>>;
  baloes?: Partial<Record<string, BalaoNaCena>>;
  simulacaoNaSaida?: boolean;
  prazoDoCaio?: string | null;
}

const PORCENTO_DA_LARGURA = SPRITE_NA_CENA * 100;
const TOPO_DO_BOTAO = 14;
const TOPO_DO_BALAO = 6;
const COM_TELA = new Set<IdAgente>(["nina", "duda", "caio", "teo"]);

function caixaDaPlaca(): CSSProperties {
  const cantos = [projetar(5.0, 0, 2.8), projetar(8.6, 0, 2.8), projetar(8.6, 0, 1.45), projetar(5.0, 0, 1.45)];
  const xs = cantos.map((p) => p.x);
  const ys = cantos.map((p) => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { left: `${(x0 / LARGURA_CENA) * 100}%`, top: `${(y0 / ALTURA_CENA) * 100}%`, width: `${((x1 - x0) / LARGURA_CENA) * 100}%`, height: `${((y1 - y0) / ALTURA_CENA) * 100}%` };
}

const PLACA_NA_TELA = caixaDaPlaca();

function ponto(x: number, y: number, z: number): CSSProperties {
  const p = projetar(x, y, z);
  return { left: `${(p.x / LARGURA_CENA) * 100}%`, top: `${(p.y / ALTURA_CENA) * 100}%` };
}

export function lugarParado(lugar: Lugar): LugarNaCena {
  return { x: lugar[0], y: lugar[1], segundos: 0, profundidade: profundidade(lugar[0], lugar[1]), olhar: "esquerda", andando: false };
}

export function translacao(lugar: Pick<LugarNaCena, "x" | "y">): string {
  const p = projetar(lugar.x, lugar.y);
  return `translate(${((p.x / LARGURA_CENA) * 100).toFixed(3)}%, ${((p.y / ALTURA_CENA) * 100).toFixed(3)}%)`;
}

function deslocamento(alturaNoSprite: number): string {
  return `-${(((BASE_DO_SPRITE.y - alturaNoSprite) / 110) * PORCENTO_DA_LARGURA).toFixed(3)}%`;
}

function resumoDaCena(nome: string, agentes: AgenteDaCena[]): string {
  return `Escritório da equipe de IA da loja ${nome}: ${agentes.map((a) => `${a.nome}, ${TEXTO_DO_ESTADO[a.estado]}`).join("; ")}.`;
}

function estiloDaCamada(lugar: LugarNaCena): CSSProperties {
  return { transform: translacao(lugar), transitionDuration: `${lugar.segundos}s` };
}

const BORDAS: Record<AparenciaNaCena["borda"], string> = {
  normal: "border-border",
  ambar: "border-warning",
  vermelha: "border-destructive",
  selecionada: "border-primary ring-2 ring-primary/30",
};

function Etiqueta({ agente, aparencia }: { agente: AgenteDaCena; aparencia: AparenciaNaCena }) {
  return (
    <span className="flex flex-col items-center gap-0.5">
      <span className={cn("relative flex h-5 items-center gap-1 overflow-hidden whitespace-nowrap rounded-full border bg-card px-1.5 text-[11.5px] font-semibold leading-none text-foreground shadow-sm max-sm:h-4 max-sm:gap-0.5 max-sm:px-1 max-sm:text-[9.5px]", BORDAS[aparencia.borda])}>
        <FormaDoEstado estado={agente.estado} />
        {agente.nome}
        {aparencia.contagem > 0 && (
          <span data-contagem className="min-w-[14px] rounded bg-warning px-[3px] text-center text-[10.5px] leading-[14px] text-warning-foreground max-sm:hidden">
            {aparencia.contagem}
          </span>
        )}
        {aparencia.extra && <span className={cn("font-medium max-sm:hidden", agente.estado === "ERRO" ? "text-destructive-text" : "text-muted-foreground")}>{aparencia.extra}</span>}
        {aparencia.progresso && (
          <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5 overflow-hidden">
            <span className="eq-progride block h-full w-full bg-success" />
          </span>
        )}
      </span>
      {aparencia.segundaLinha && <span className="hidden max-w-[200px] truncate rounded-md border border-border bg-card px-1.5 text-[10.5px] leading-4 text-muted-foreground shadow-sm group-hover:block group-focus-visible:block max-sm:!hidden">{aparencia.segundaLinha}</span>}
    </span>
  );
}

export function Cena({ agentes, tema, ambiente, corLoja, loja, semCredito = false, avisoDoKubo = null, selecionado = null, aoEscolher, aoPersonalizar, lugares = {}, baloes = {}, simulacaoNaSaida = false, prazoDoCaio = null }: PropsCena) {
  const prefixo = useId();
  const ids = idsDaCena(`eq${prefixo}`);
  const paleta = paletaDaCena(tema, ambiente, corLoja);
  const uniforme = corDoUniforme(corLoja);
  const nome = (loja.nome ?? "Sua loja").trim() || "Sua loja";
  const inicial = nome.charAt(0).toUpperCase();
  const lugarDe = (a: AgenteDaCena) => lugares[a.id] ?? lugarParado(CASA[a.id]);
  const aparencias = new Map(agentes.map((a) => [a.id, aparenciaNaCena(a, { selecionado: selecionado === a.id, semCredito })]));
  const estadoDasPecas: EstadoDasPecas = {
    telas: Object.fromEntries(agentes.filter((a) => COM_TELA.has(a.id)).map((a) => [a.id, aparencias.get(a.id)!.tela])),
    simulacaoNaSaida,
  };
  const kubo = agentes.find((a) => a.id === "kubo");
  const falas: Partial<Record<string, BalaoNaCena>> = avisoDoKubo && kubo && !baloes.kubo ? { ...baloes, kubo: { texto: "Os créditos acabaram.", fixo: true } } : baloes;

  return (
    <Contexto.Provider value={{ paleta, ids }}>
      <div className="eq-cena relative isolate w-full select-none overflow-clip" style={{ aspectRatio: `${LARGURA_CENA} / ${ALTURA_CENA}` }} data-tema={tema} data-ambiente={paleta.ambiente}>
        <p className="sr-only">{resumoDaCena(nome, agentes)}</p>
        <div className={cn("absolute inset-0 isolate", semCredito && "saturate-[.35]")} data-desbotada={semCredito || undefined}>
          <svg viewBox={`0 0 ${LARGURA_CENA} ${ALTURA_CENA}`} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: 0, overflow: "visible" }}>
            <defs>
              <filter id={ids.sombra} x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation={3.4} />
              </filter>
              <filter id={ids.sombraLarga} x="-20%" y="-50%" width="140%" height="200%">
                <feGaussianBlur stdDeviation={16} />
              </filter>
              <linearGradient id={ids.brilho} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#FFFFFF" stopOpacity={0.25} />
                <stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0} />
              </linearGradient>
            </defs>
            <Piso />
            <Paredes loja={loja} prazoDoCaio={prazoDoCaio} />
          </svg>

          {PECAS.map((peca) => (
            <svg key={peca.id} viewBox={`0 0 ${LARGURA_CENA} ${ALTURA_CENA}`} aria-hidden data-peca={peca.id} className="pointer-events-none absolute inset-0 h-full w-full" style={{ zIndex: camadaDaProfundidade(peca.profundidade), overflow: "visible" }}>
              <PecaDaCena id={peca.id} estado={estadoDasPecas} />
            </svg>
          ))}

          {agentes.map((agente, i) => {
            const lugar = lugarDe(agente);
            const aparencia = aparencias.get(agente.id)!;
            return (
              <div key={agente.id} aria-hidden data-camada={agente.id} className="eq-camada pointer-events-none absolute inset-0" style={{ ...estiloDaCamada(lugar), zIndex: camadaDaProfundidade(lugar.profundidade) }}>
                <div className="absolute left-0 top-0" style={{ width: `${PORCENTO_DA_LARGURA}%`, transform: `translate(-50%, -${((BASE_DO_SPRITE.y / 134) * 100).toFixed(2)}%)` }}>
                  <Cubinho
                    agente={agente.id}
                    cor={agente.cor}
                    corEscura={agente.corEscura}
                    uniforme={uniforme}
                    logoUrl={loja.logoUrl}
                    inicial={inicial}
                    pose={lugar.andando && aparencia.pose !== "vazio" ? "andando" : aparencia.pose}
                    anel={aparencia.anel}
                    anelPulsa={aparencia.anelPulsa}
                    olhar={lugar.olhar}
                    oi={selecionado === agente.id}
                    atraso={i * 0.9}
                  />
                </div>
              </div>
            );
          })}
        </div>

        <div className="pointer-events-none absolute inset-0" style={{ zIndex: 1000 }}>
          <span aria-hidden data-rotulo-saida className="absolute whitespace-nowrap rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm max-sm:hidden" style={{ ...ponto(12.85, 0, 3.05), transform: "translate(-50%, -100%)" }}>
            Saída para o Mercado Livre
          </span>
          <span aria-hidden data-rotulo-balcao className="absolute whitespace-nowrap rounded-md border border-border bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm max-sm:hidden" style={{ ...ponto(11.2, 13.1, 0), transform: "translate(-50%, -50%)" }}>
            Você decide aqui
          </span>
          {aoPersonalizar && (
            <button
              type="button"
              aria-label={`Personalizar o escritório: letreiro da loja ${nome}`}
              title="Personalizar"
              onClick={aoPersonalizar}
              data-placa-botao
              className="pointer-events-auto absolute rounded-lg outline-none hover:bg-primary/[0.06] focus-visible:ring-2 focus-visible:ring-primary"
              style={PLACA_NA_TELA}
            />
          )}
          {agentes.map((agente) => {
            const lugar = lugarDe(agente);
            const balao = falas[agente.id];
            const aparencia = aparencias.get(agente.id)!;
            return (
              <div key={agente.id} data-etiqueta={agente.id} className="eq-camada absolute inset-0" style={estiloDaCamada(lugar)}>
                {balao && (
                  <div aria-hidden data-balao={agente.id} className="absolute left-0 top-0 max-sm:hidden" style={{ marginTop: deslocamento(TOPO_DO_BALAO), transform: "translate(-50%, -100%)" }}>
                    <div className={cn("eq-balao relative w-max max-w-[196px] rounded-[10px] border-[1.5px] bg-card px-2.5 py-1.5 text-xs font-medium leading-snug text-foreground shadow-lift", balao.fixo ? "border-warning" : "border-border")}>
                      {balao.texto}
                      <span className={cn("absolute -bottom-[5.5px] left-1/2 -ml-1 h-2 w-2 rotate-45 border-b-[1.5px] border-r-[1.5px] bg-card", balao.fixo ? "border-warning" : "border-border")} />
                    </div>
                  </div>
                )}
                <button
                  type="button"
                  aria-label={rotuloDoAgente(agente)}
                  aria-pressed={aoEscolher ? selecionado === agente.id : undefined}
                  disabled={!aoEscolher}
                  onClick={() => aoEscolher?.(agente.id)}
                  className="group pointer-events-auto absolute left-0 top-0 flex min-w-[44px] flex-col items-center rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-default"
                  style={{ width: `${PORCENTO_DA_LARGURA}%`, marginTop: deslocamento(TOPO_DO_BOTAO), transform: "translateX(-50%)" }}
                >
                  <span aria-hidden className="block w-full" style={{ aspectRatio: "1 / 1" }} />
                  <Etiqueta agente={agente} aparencia={aparencia} />
                </button>
              </div>
            );
          })}
        </div>
      </div>
      {avisoDoKubo && (
        <div role="status" data-aviso-do-kubo className="mx-2 mt-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-warning/50 bg-warning/[0.08] px-3 py-2 text-sm sm:mx-0">
          <p className="flex min-w-0 items-start gap-2 text-foreground">
            <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md bg-primary text-[11px] font-bold text-primary-foreground">
              {(kubo?.nome ?? "Kubo").charAt(0)}
            </span>
            <span>
              <span className="font-semibold">{kubo?.nome ?? "Kubo"}:</span> {avisoDoKubo.texto}
            </span>
          </p>
          <Link href={avisoDoKubo.href} className="inline-flex min-h-[40px] items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground">
            {avisoDoKubo.rotulo}
          </Link>
        </div>
      )}
    </Contexto.Provider>
  );
}
