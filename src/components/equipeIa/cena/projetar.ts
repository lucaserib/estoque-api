export const LARGURA_CENA = 936;
export const ALTURA_CENA = 674;
export const LADO = 34;
const COS30 = Math.cos(Math.PI / 6);
const ORIGEM_CENA = { x: 380, y: 124 };
export const PASSO = { x: LADO * COS30, y: LADO / 2 };
export const ALTURA = LADO;

export interface Ponto {
  x: number;
  y: number;
}

export interface Bloco {
  x: number;
  y: number;
  z: number;
  w: number;
  d: number;
  h: number;
}

export type Projecao = (x: number, y: number, z?: number) => Ponto;

function arredondar(valor: number): number {
  return Math.round(valor * 10) / 10;
}

export function criarProjecao(origem: Ponto): Projecao {
  return (x, y, z = 0) => ({ x: arredondar(origem.x + PASSO.x * (x - y)), y: arredondar(origem.y + PASSO.y * (x + y) - ALTURA * z) });
}

export const projetar: Projecao = criarProjecao(ORIGEM_CENA);

export function pontosCom(projecao: Projecao, lista: Array<[number, number, number]>): string {
  return lista
    .map(([x, y, z]) => {
      const p = projecao(x, y, z);
      return `${p.x},${p.y}`;
    })
    .join(" ");
}

export function pontos(lista: Array<[number, number, number]>): string {
  return pontosCom(projetar, lista);
}

export function facesDaCaixaCom(projecao: Projecao, b: Bloco): { topo: string; esquerda: string; direita: string } {
  const { x, y, z, w, d, h } = b;
  return {
    topo: pontosCom(projecao, [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]),
    esquerda: pontosCom(projecao, [[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]]),
    direita: pontosCom(projecao, [[x + w, y, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x + w, y, z]]),
  };
}

export function facesDaCaixa(b: Bloco): { topo: string; esquerda: string; direita: string } {
  return facesDaCaixaCom(projetar, b);
}

export function porcentagemNaCena(p: Ponto): { left: number; top: number } {
  return { left: (p.x / LARGURA_CENA) * 100, top: (p.y / ALTURA_CENA) * 100 };
}

export function naParedeA(projecao: Projecao, x: number, y: number, z: number): string {
  const o = projecao(x, y, z);
  return `matrix(${COS30.toFixed(4)} -0.5 0 1 ${o.x} ${o.y})`;
}

export function naParedeB(projecao: Projecao, x: number, y: number, z: number): string {
  const o = projecao(x, y, z);
  return `matrix(${COS30.toFixed(4)} 0.5 0 1 ${o.x} ${o.y})`;
}

export function elipseNoPiso(raio: number): { rx: number; ry: number } {
  return { rx: arredondar(raio * LADO * 1.2247), ry: arredondar(raio * LADO * 0.7071) };
}
