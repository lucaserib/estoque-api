import type { ReactNode, SVGProps } from "react";
import { clarear, escurecer } from "../paleta";
import { facesDaCaixaCom, projetar, pontosCom, type Bloco, type Projecao } from "../projetar";
import { useCena } from "./contexto";

const COS30 = Math.cos(Math.PI / 6);

export interface Faces {
  topo: string;
  esquerda: string;
  direita: string;
}

export function Caixa({ b, cores, projecao = projetar, ...resto }: { b: Bloco; cores: Faces; projecao?: Projecao } & Omit<SVGProps<SVGGElement>, "children">) {
  const faces = facesDaCaixaCom(projecao, b);
  return (
    <g {...resto}>
      <polygon points={faces.esquerda} fill={cores.esquerda} />
      <polygon points={faces.direita} fill={cores.direita} />
      <polygon points={faces.topo} fill={cores.topo} />
    </g>
  );
}

export function facesDaCor(cor: string): Faces {
  return { topo: clarear(cor, 0.18), esquerda: cor, direita: escurecer(cor, 0.22) };
}

export function useMoveis(): Faces {
  const { paleta } = useCena();
  return { topo: paleta.m1, esquerda: paleta.m2, direita: paleta.m3 };
}

export function Poligono({ lista, projecao = projetar, ...resto }: { lista: Array<[number, number, number]>; projecao?: Projecao } & Omit<SVGProps<SVGPolygonElement>, "points">) {
  return <polygon points={pontosCom(projecao, lista)} {...resto} />;
}

export function Linha({ de, ate, cor, largura = 2, projecao = projetar, ...resto }: { de: [number, number, number]; ate: [number, number, number]; cor: string; largura?: number; projecao?: Projecao } & Omit<SVGProps<SVGLineElement>, "x1">) {
  const a = projecao(...de);
  const b = projecao(...ate);
  return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={cor} strokeWidth={largura} strokeLinecap="round" {...resto} />;
}

export function Cilindro({ x, y, z, r, h, topo, lado }: { x: number; y: number; z: number; r: number; h: number; topo: string; lado: string }) {
  const c = projetar(x, y, z);
  const rx = r * 34 * 1.2247;
  const ry = r * 34 * 0.7071;
  const hh = h * 34;
  return (
    <g>
      <path d={`M${(c.x - rx).toFixed(1)} ${(c.y - hh).toFixed(1)} v${hh.toFixed(1)} a${rx.toFixed(1)} ${ry.toFixed(1)} 0 0 0 ${(2 * rx).toFixed(1)} 0 v${(-hh).toFixed(1)} z`} fill={lado} />
      <ellipse cx={c.x} cy={(c.y - hh).toFixed(1)} rx={rx.toFixed(1)} ry={ry.toFixed(1)} fill={topo} />
    </g>
  );
}

export function Sombra({ x, y, rx, ry }: { x: number; y: number; rx: number; ry?: number }) {
  const { paleta, ids } = useCena();
  const c = projetar(x, y);
  const raioY = ry ?? rx * 0.5;
  return <ellipse cx={c.x} cy={c.y} rx={(rx * 34 * COS30).toFixed(1)} ry={(raioY * 34 * COS30 * 0.58).toFixed(1)} fill={paleta.sombra} filter={`url(#${ids.sombra})`} />;
}

export function Pacote({ x, y, z, lado = 0.45, cor = "#E7BE8A" }: { x: number; y: number; z: number; lado?: number; cor?: string }) {
  const a = projetar(x + lado * 0.5, y, z + lado * 0.75);
  const b = projetar(x + lado * 0.5, y + lado, z + lado * 0.75);
  return (
    <g>
      <Caixa b={{ x, y, z, w: lado, d: lado, h: lado * 0.75 }} cores={{ topo: clarear(cor, 0.2), esquerda: cor, direita: escurecer(cor, 0.2) }} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#FFF2DC" strokeWidth={2.5} />
    </g>
  );
}

export function Quadro({ largura, altura }: { largura: number; altura: number }) {
  const { paleta } = useCena();
  return <rect width={largura} height={altura} rx={4} fill={paleta.quadro} stroke={paleta.qborda} strokeWidth={1.3} />;
}

export type TipoDeTela = "linhas" | "barras" | "curva";
export type LuzDaTela = "acesa" | "piscando" | "apagada";

export function Monitor({ x, y, z, cor, tipo, luz }: { x: number; y: number; z: number; cor: string; tipo: TipoDeTela; luz: LuzDaTela }) {
  const tela = (u: number, v: number) => projetar(x + 0.08, y + 0.05 + u * 0.76, z + 0.24 + v * 0.5);
  const vidro = [tela(0, 1), tela(1, 1), tela(1, 0), tela(0, 0)].map((p) => `${p.x},${p.y}`).join(" ");
  const claro = clarear(cor, 0.4);
  let desenho: ReactNode = null;
  if (luz !== "apagada" && tipo === "linhas") {
    desenho = [0.8, 0.6, 0.4, 0.2].map((v, i) => {
      const a = tela(0.1, v);
      const b = tela(0.1 + (i % 2 === 0 ? 0.78 : 0.5), v);
      return <line key={v} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={claro} strokeWidth={2.2} strokeLinecap="round" />;
    });
  }
  if (luz !== "apagada" && tipo === "barras") {
    desenho = [0.35, 0.6, 0.45, 0.8].map((h, i) => {
      const a = tela(0.15 + i * 0.2, 0.1);
      const b = tela(0.15 + i * 0.2, 0.1 + h * 0.78);
      return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={claro} strokeWidth={5} />;
    });
  }
  if (luz !== "apagada" && tipo === "curva") {
    const linha = [[0.08, 0.2], [0.3, 0.45], [0.5, 0.35], [0.72, 0.7], [0.92, 0.82]].map(([u, v]) => tela(u, v)).map((p) => `${p.x},${p.y}`).join(" ");
    desenho = <polyline points={linha} fill="none" stroke={claro} strokeWidth={2.6} strokeLinejoin="round" />;
  }
  return (
    <g data-monitor={luz}>
      <Caixa b={{ x, y: y + 0.33, z, w: 0.14, d: 0.2, h: 0.2 }} cores={{ topo: "#4B4578", esquerda: "#3A3566", direita: "#2F2A57" }} />
      <Caixa b={{ x, y, z: z + 0.16, w: 0.08, d: 0.86, h: 0.62 }} cores={{ topo: "#3A3566", esquerda: "#2F2A57", direita: "#241F48" }} />
      <polygon points={vidro} fill={luz === "apagada" ? "#1C1934" : escurecer(cor, 0.5)} className={luz === "piscando" ? "eq-tela-acesa" : undefined} />
      {desenho}
    </g>
  );
}
