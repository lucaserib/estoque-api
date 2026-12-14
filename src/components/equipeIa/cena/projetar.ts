export const LARGURA_CENA = 845;
export const ALTURA_CENA = 678;
export const PISO = { largura: 14, profundidade: 9 };
const ORIGEM = { x: 333.6, y: 180 };
const PASSO = { x: 35.5, y: 20.5 };
const ALTURA = 41;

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

function arredondar(valor: number): number {
  return Math.round(valor * 10) / 10;
}

export function projetar(x: number, y: number, z = 0): Ponto {
  return { x: arredondar(ORIGEM.x + PASSO.x * (x - y)), y: arredondar(ORIGEM.y + PASSO.y * (x + y) - ALTURA * z) };
}

export function pontos(lista: Array<[number, number, number]>): string {
  return lista.map(([x, y, z]) => {
    const p = projetar(x, y, z);
    return `${p.x},${p.y}`;
  }).join(" ");
}

export function facesDaCaixa(b: Bloco): { topo: string; esquerda: string; direita: string } {
  const { x, y, z, w, d, h } = b;
  return {
    topo: pontos([[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]]),
    esquerda: pontos([[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]]),
    direita: pontos([[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]]),
  };
}

export function porcentagemNaCena(p: Ponto): { left: number; top: number } {
  return { left: (p.x / LARGURA_CENA) * 100, top: (p.y / ALTURA_CENA) * 100 };
}

export function profundidade(b: Pick<Bloco, "x" | "y" | "z">): number {
  return b.x + b.y + b.z * 0.01;
}
