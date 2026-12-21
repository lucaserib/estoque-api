"use client";

import { useId, type ReactNode } from "react";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import { useCena } from "./pecas/contexto";
import { Caixa } from "./pecas/formas";
import { clarear, corDoTextoSobre, escurecer } from "./paleta";
import { criarProjecao, type Ponto } from "./projetar";

export const LARGURA_DO_SPRITE = 110;
export const ALTURA_DO_SPRITE = 134;
export const BASE_DO_SPRITE = { x: 55, y: 101 };
export const SPRITE_NA_CENA = LARGURA_DO_SPRITE / 936;

const LADO = 1.35;
const UNIDADE = 34 * LADO;
const P = criarProjecao({ x: 55, y: 78 });

export const TAMPAS: Record<IdAgente, string> = {
  kubo: "#2BDDAE",
  nina: "#FFE1E9",
  caio: "#DDF8EF",
  duda: "#FFF1CF",
  teo: "#F8E4FC",
  lia: "#DDF0FF",
  beto: "#E4E3F6",
};

export type Pose = "parado" | "trabalhando" | "andando" | "quieto" | "cabisbaixo" | "apagado" | "vazio";

export interface PropsCubinho {
  agente: IdAgente;
  cor: string;
  corEscura: string;
  uniforme: string;
  logoUrl: string | null;
  inicial: string;
  pose: Pose;
  anel?: string | null;
  anelPulsa?: boolean;
  olhar?: "esquerda" | "direita";
  oi?: boolean;
  atraso?: number;
}

function naFrente(u: number, v: number): Ponto {
  return P(u * LADO, LADO, v * LADO);
}

function pts(lista: Ponto[]): string {
  return lista.map((p) => `${p.x},${p.y}`).join(" ");
}

function Acessorio({ agente }: { agente: IdAgente }): ReactNode {
  const u = (f: number) => (f * UNIDADE).toFixed(1);
  if (agente === "nina") {
    const h1 = P(0, LADO, LADO * 0.55);
    const h3 = P(LADO, 0, LADO * 0.55);
    const topo = P(LADO * 0.5, LADO * 0.5, LADO * 1.25);
    const microfone = naFrente(0.15, 0.42);
    return (
      <g>
        <path d={`M${h1.x} ${h1.y} C${h1.x - 3} ${topo.y - 26} ${h3.x + 3} ${topo.y - 26} ${h3.x} ${h3.y}`} fill="none" stroke="#3B2340" strokeWidth={u(0.06)} strokeLinecap="round" />
        <ellipse cx={h1.x} cy={h1.y} rx={u(0.07)} ry={u(0.11)} fill="#3B2340" />
        <ellipse cx={h3.x} cy={h3.y} rx={u(0.07)} ry={u(0.11)} fill="#3B2340" />
        <path d={`M${h1.x} ${h1.y + 6} Q${h1.x - 2} ${microfone.y + 10} ${microfone.x + 4} ${microfone.y + 6}`} stroke="#3B2340" strokeWidth={2} fill="none" />
        <circle cx={microfone.x + 5} cy={microfone.y + 6} r={2.6} fill="#3B2340" />
      </g>
    );
  }
  if (agente === "beto") {
    return (
      <g>
        <Caixa projecao={P} b={{ x: -0.12 * LADO, y: -0.12 * LADO, z: LADO * 1.04, w: LADO * 1.24, d: LADO * 1.24, h: 0.05 * LADO }} cores={{ topo: "#FFC83D", esquerda: "#E0A512", direita: "#B98203" }} />
        <Caixa projecao={P} b={{ x: 0.14 * LADO, y: 0.14 * LADO, z: LADO * 1.09, w: LADO * 0.72, d: LADO * 0.72, h: 0.2 * LADO }} cores={{ topo: "#FFD766", esquerda: "#F0B826", direita: "#CC950C" }} />
      </g>
    );
  }
  if (agente === "teo") {
    const a = P(LADO * 0.5, LADO * 0.5, LADO * 1.04);
    const b = P(LADO * 0.5, LADO * 0.5, LADO * 1.45);
    return (
      <g>
        <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#813393" strokeWidth={3} />
        <circle cx={b.x} cy={b.y} r={u(0.08)} fill="#FFC857" />
      </g>
    );
  }
  if (agente === "lia") {
    const botao = P(LADO * 0.15, LADO * 0.15, LADO * 1.04);
    return (
      <g>
        <Caixa projecao={P} b={{ x: 0.05 * LADO, y: 0.05 * LADO, z: LADO * 1.04, w: LADO * 0.9, d: LADO * 0.9, h: 0.07 * LADO }} cores={{ topo: "#1F66BF", esquerda: "#18509A", direita: "#123E78" }} />
        <circle cx={botao.x} cy={botao.y - 4} r={u(0.07)} fill="#123E78" />
      </g>
    );
  }
  if (agente === "kubo") {
    const f = P(LADO * 0.2, LADO * 0.2, LADO * 1.04);
    return <path d={`M${f.x} ${f.y} l0 -${u(0.28)} l${u(0.22)} ${u(0.08)} z`} fill="#FFC857" />;
  }
  return null;
}

function Rosto({ agente, pose }: { agente: IdAgente; pose: Pose }) {
  const u = (f: number) => (f * UNIDADE).toFixed(1);
  const fechado = pose === "apagado";
  const triste = pose === "cabisbaixo";
  const olhos = [0.3, 0.68].map((x) => ({ olho: naFrente(x, 0.58), pupila: naFrente(x + 0.015, triste ? 0.52 : 0.555) }));
  const [a, b, c] = triste ? [naFrente(0.38, 0.26), naFrente(0.49, 0.36), naFrente(0.6, 0.26)] : [naFrente(0.36, 0.34), naFrente(0.49, 0.23), naFrente(0.62, 0.34)];
  const bochechas = [naFrente(0.16, 0.44), naFrente(0.84, 0.44)];
  const lentes = [naFrente(0.3, 0.6), naFrente(0.68, 0.6)];
  return (
    <g>
      {olhos.map(({ olho, pupila }) =>
        fechado ? (
          <path key={olho.x} d={`M${olho.x - 3.4} ${olho.y + 1} Q${olho.x} ${olho.y + 3.4} ${olho.x + 3.4} ${olho.y + 1}`} stroke="#FFFFFF" strokeWidth={1.8} fill="none" strokeLinecap="round" />
        ) : (
          <g key={olho.x}>
            <ellipse className="eq-olho" cx={olho.x} cy={olho.y} rx={u(0.07)} ry={u(0.095)} fill="#FFFFFF" />
            <ellipse cx={pupila.x} cy={pupila.y} rx={u(0.032)} ry={u(0.045)} fill="#1A1238" />
          </g>
        )
      )}
      <path d={`M${a.x} ${a.y} Q${b.x} ${b.y} ${c.x} ${c.y}`} stroke="#FFFFFF" strokeWidth={u(0.05)} fill="none" strokeLinecap="round" />
      {bochechas.map((p) => (
        <ellipse key={p.x} cx={p.x} cy={p.y + 2} rx={u(0.05)} ry={u(0.03)} fill="#FFFFFF" opacity={0.28} />
      ))}
      {agente === "duda" && (
        <g fill="none" stroke="#5A3A00" strokeWidth={u(0.035)}>
          {lentes.map((p) => (
            <ellipse key={p.x} cx={p.x} cy={p.y} rx={u(0.13)} ry={(0.13 * UNIDADE * 1.1).toFixed(1)} />
          ))}
          <line x1={lentes[0].x + 0.13 * UNIDADE} y1={lentes[0].y} x2={lentes[1].x - 0.13 * UNIDADE} y2={lentes[1].y} />
        </g>
      )}
      {agente === "caio" && <GravataDoCaio />}
    </g>
  );
}

function GravataDoCaio() {
  const q = P(LADO * 0.5, LADO, 0.2 * LADO);
  const w = (0.17 * UNIDADE).toFixed(1);
  const h = (0.11 * UNIDADE).toFixed(1);
  const v = (0.2 * UNIDADE).toFixed(1);
  return (
    <g>
      <path d={`M${q.x} ${q.y} l-${w} -${h} v${v} z M${q.x} ${q.y} l${w} -${h} v${v} z`} fill="#0A4D3C" />
      <circle cx={q.x} cy={q.y} r={(0.04 * UNIDADE).toFixed(1)} fill="#0A4D3C" />
    </g>
  );
}

function Uniforme({ uniforme, logoUrl, inicial, recorte, espelhado }: { uniforme: string; logoUrl: string | null; inicial: string; recorte: string; espelhado: boolean }) {
  const faixaFrente = [naFrente(0, 0), naFrente(1, 0), naFrente(1, 0.18), naFrente(0, 0.18)];
  const faixaLado = [P(LADO, 0, 0), P(LADO, LADO, 0), P(LADO, LADO, 0.18 * LADO), P(LADO, 0, 0.18 * LADO)];
  const centro = P(LADO, LADO * 0.5, LADO * 0.5);
  const alcaA = P(LADO, LADO * 0.3, LADO * 0.86);
  const alcaB = P(LADO, LADO * 0.7, LADO * 0.86);
  const fundoDoCracha = logoUrl ? "#FFFFFF" : clarear(uniforme, 0.85);
  return (
    <g data-uniforme={uniforme}>
      <polygon points={pts(faixaFrente)} fill={uniforme} />
      <polygon points={pts(faixaLado)} fill={escurecer(uniforme, 0.25)} />
      <path d={`M${alcaA.x} ${alcaA.y} L${centro.x - 2} ${centro.y - 6} M${alcaB.x} ${alcaB.y} L${centro.x + 2} ${centro.y - 7}`} stroke={uniforme} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <g transform={`matrix(0.866 -0.5 0 1 ${centro.x} ${centro.y})`} data-cracha>
        <defs>
          <clipPath id={recorte}>
            <circle r={5.4} />
          </clipPath>
        </defs>
        <circle r={6.6} fill={fundoDoCracha} stroke={escurecer(uniforme, 0.25)} strokeWidth={0.9} />
        <g transform={espelhado ? "scale(-1 1)" : undefined}>
          {logoUrl ? (
            <image href={logoUrl} x={-5.4} y={-5.4} width={10.8} height={10.8} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${recorte})`} />
          ) : (
            <text y={2.6} textAnchor="middle" fontSize={7.5} fontWeight={800} fill={corDoTextoSobre(fundoDoCracha)}>
              {inicial}
            </text>
          )}
        </g>
      </g>
    </g>
  );
}

export function Cubinho({ agente, cor, corEscura, uniforme, logoUrl, inicial, pose, anel = null, anelPulsa = false, olhar = "esquerda", oi = false, atraso = 0 }: PropsCubinho) {
  const { ids } = useCena();
  const base = useId().replace(/[^a-zA-Z0-9]/g, "");
  const g = { topo: `${base}t`, esquerda: `${base}l`, direita: `${base}r`, recorte: `${base}c` };
  const tampa = TAMPAS[agente];
  const espelhado = olhar === "direita";
  const topoDaFrente = [naFrente(0, 0.86), naFrente(1, 0.86), P(LADO, 0, LADO * 0.86)];
  const quina = [P(LADO, LADO, LADO * 0.86), P(LADO, LADO, 0)];
  const classe = ["eq-cubinho", `eq-pose-${pose}`, oi ? "eq-oi" : ""].filter(Boolean).join(" ");
  return (
    <svg viewBox={`0 0 ${LARGURA_DO_SPRITE} ${ALTURA_DO_SPRITE}`} aria-hidden className={classe} data-agente={agente} data-pose={pose} style={{ display: "block", width: "100%", height: "auto", overflow: "visible" }}>
      <defs>
        <linearGradient id={g.topo} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={clarear(cor, 0.45)} />
          <stop offset="1" stopColor={clarear(cor, 0.12)} />
        </linearGradient>
        <linearGradient id={g.esquerda} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={clarear(cor, 0.08)} />
          <stop offset="1" stopColor={escurecer(cor, 0.12)} />
        </linearGradient>
        <linearGradient id={g.direita} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={corEscura} />
          <stop offset="1" stopColor={escurecer(corEscura, 0.3)} />
        </linearGradient>
      </defs>
      {anel && (
        <ellipse className={anelPulsa ? "eq-anel-pulsa" : undefined} data-anel={anel} cx={BASE_DO_SPRITE.x} cy={BASE_DO_SPRITE.y} rx={31.8} ry={18.4} fill="none" stroke={anel} strokeWidth={2.6} strokeDasharray="6 6" />
      )}
      {pose === "vazio" ? (
        <ellipse cx={BASE_DO_SPRITE.x} cy={BASE_DO_SPRITE.y} rx={24} ry={13.8} fill="none" stroke="#8B85A8" strokeOpacity={0.6} strokeWidth={1.6} strokeDasharray="3 5" data-lugar-vazio />
      ) : (
        <g transform={espelhado ? `translate(${LARGURA_DO_SPRITE} 0) scale(-1 1)` : undefined}>
          <g className="eq-pula">
            <ellipse cx={BASE_DO_SPRITE.x} cy={BASE_DO_SPRITE.y} rx={24.6} ry={7.2} fill="#0B0720" opacity={0.16} filter={`url(#${ids.sombra})`} />
            <g className="eq-corpo" style={atraso ? { animationDelay: `${-atraso}s` } : undefined}>
              <Caixa projecao={P} b={{ x: 0, y: 0, z: 0, w: LADO, d: LADO, h: LADO * 0.86 }} cores={{ topo: `url(#${g.topo})`, esquerda: `url(#${g.esquerda})`, direita: `url(#${g.direita})` }} />
              <polyline points={pts(topoDaFrente)} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={1.4} strokeLinejoin="round" />
              <line x1={quina[0].x} y1={quina[0].y} x2={quina[1].x} y2={quina[1].y} stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={1.2} />
              <Uniforme uniforme={uniforme} logoUrl={logoUrl} inicial={inicial} recorte={g.recorte} espelhado={espelhado} />
              <Rosto agente={agente} pose={pose} />
              <g className="eq-tampa">
                <Caixa projecao={P} b={{ x: -0.03 * LADO, y: -0.03 * LADO, z: LADO * 0.92, w: LADO * 1.06, d: LADO * 1.06, h: LADO * 0.12 }} cores={{ topo: tampa, esquerda: escurecer(tampa, 0.12), direita: escurecer(tampa, 0.24) }} />
                <Acessorio agente={agente} />
              </g>
            </g>
          </g>
        </g>
      )}
    </svg>
  );
}
