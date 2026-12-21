import type { IdAgente } from "@/modules/equipeIa/agentes";

export type Lugar = readonly [number, number];
export type Retangulo = readonly [number, number, number, number];

export const PISO = { largura: 18, profundidade: 12, alturaParede: 3 } as const;

export const CORREDORES = { fundo: 3.7, frente: 8.3, ligacao: 12, velocidade: 3.6 } as const;

export const CASA: Record<IdAgente, Lugar> = {
  kubo: [8.7, 6.4],
  nina: [3.8, 2.0],
  caio: [3.6, 5.9],
  duda: [11.4, 2.0],
  teo: [17.0, 9.7],
  lia: [4.3, 9.8],
  beto: [15.4, 2.4],
};

export const ATIVIDADE: Partial<Record<IdAgente, Lugar>> = {
  nina: [3.9, 0.95],
  caio: [1.3, 4.9],
  duda: [10.2, 0.95],
  teo: [14.3, 10.7],
  lia: [1.9, 9.5],
  beto: [15.6, 1.35],
};

export const VISITA: Partial<Record<IdAgente, Lugar>> = {
  nina: [3.8, 3.1],
  caio: [4.8, 5.9],
  duda: [11.4, 3.1],
  teo: [17.0, 8.4],
  lia: [5.6, 9.4],
  beto: [15.4, 3.4],
};

export const BALCAO: readonly Lugar[] = [
  [12.4, 9.75],
  [9.9, 9.75],
  [7.4, 9.75],
];

export const SAIDA: Lugar = [13.1, 1.6];

export const ZONAS: Partial<Record<IdAgente, Retangulo>> = {
  nina: [0.5, 0.3, 5.0, 3.1],
  duda: [8.0, 0.3, 12.1, 3.1],
  beto: [13.9, 0.3, 17.8, 3.2],
  caio: [0.3, 4.4, 4.4, 7.0],
  teo: [13.3, 8.5, 17.8, 11.2],
  lia: [0.3, 8.2, 5.3, 11.7],
};

export const CENTRO_DO_TAPETE: Lugar = [7.2, 6.4];

export type IdPeca =
  | "mesa-nina"
  | "mesa-duda"
  | "pedestal-da-duda"
  | "caixa-de-saida"
  | "prateleiras-do-beto"
  | "palete-do-beto"
  | "arquivo-do-caio"
  | "mesa-caio"
  | "mesa-do-kubo"
  | "totem-do-teo"
  | "mesa-teo"
  | "pedestal-da-lia"
  | "luz-da-lia"
  | "camera-da-lia"
  | "balcao"
  | "planta-fundo"
  | "planta-placa"
  | "planta-frente"
  | "planta-lado";

export interface Peca {
  id: IdPeca;
  ret?: Retangulo;
  centro?: Lugar;
  raio?: number;
  profundidade: number;
  agente?: IdAgente;
}

const LADO_DO_VASO = 0.46;

function vaso(x: number, y: number): Retangulo {
  return [x, y, x + LADO_DO_VASO, y + LADO_DO_VASO];
}

export const PECAS: Peca[] = [
  { id: "planta-fundo", ret: vaso(0.35, 0.35), profundidade: 1.0 },
  { id: "mesa-nina", ret: [1.6, 1.6, 3.4, 2.5], profundidade: 4.55, agente: "nina" },
  { id: "arquivo-do-caio", ret: [0.12, 4.6, 0.84, 6.4], profundidade: 4.75 },
  { id: "planta-placa", ret: vaso(5.85, 0.35), profundidade: 6.2 },
  { id: "pedestal-da-duda", ret: [8.0, 0.3, 8.9, 1.2], profundidade: 8.3 },
  { id: "mesa-caio", ret: [1.5, 5.5, 3.2, 6.4], profundidade: 8.3, agente: "caio" },
  { id: "pedestal-da-lia", ret: [0.6, 9.3, 1.4, 10.1], profundidade: 10.3 },
  { id: "luz-da-lia", ret: [2.05, 8.3, 2.55, 8.72], profundidade: 10.8 },
  { id: "planta-frente", ret: vaso(0.4, 11.3), profundidade: 12.0 },
  { id: "mesa-duda", ret: [9.2, 1.6, 11.0, 2.5], profundidade: 12.15, agente: "duda" },
  { id: "caixa-de-saida", ret: [12.6, 0.25, 13.65, 1.05], profundidade: 12.9 },
  { id: "mesa-do-kubo", centro: [7.2, 6.4], raio: 1.05, profundidade: 13.6, agente: "kubo" },
  { id: "camera-da-lia", ret: [2.75, 10.4, 3.25, 10.8], profundidade: 13.6 },
  { id: "prateleiras-do-beto", ret: [14.2, 0.2, 17.7, 0.9], profundidade: 14.4 },
  { id: "palete-do-beto", ret: [16.2, 1.8, 17.7, 3.0], profundidade: 19.3 },
  { id: "totem-do-teo", ret: [13.5, 9.0, 14.5, 9.16], profundidade: 23.1 },
  { id: "planta-lado", ret: vaso(17.3, 5.6), profundidade: 23.0 },
  { id: "balcao", ret: [6.6, 10.9, 13.4, 11.5], profundidade: 24.9 },
  { id: "mesa-teo", ret: [14.8, 9.3, 16.6, 10.2], profundidade: 25.45, agente: "teo" },
];

export function profundidade(x: number, y: number): number {
  return x + y;
}

export function camadaDaProfundidade(valor: number): number {
  return Math.round(valor * 10) + 10;
}

export interface Rota {
  pontos: Lugar[];
  duracoes: number[];
}

const QUASE = 0.06;

function distancia(a: Lugar, b: Lugar): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

function montarRota(de: Lugar, caminho: Lugar[]): Rota {
  const pontos: Lugar[] = [];
  const duracoes: number[] = [];
  let atual = de;
  for (const ponto of caminho) {
    const d = distancia(atual, ponto);
    if (d < 0.05) continue;
    pontos.push(ponto);
    duracoes.push(Math.round((d / CORREDORES.velocidade) * 1000) / 1000);
    atual = ponto;
  }
  return { pontos, duracoes };
}

export function corredorDe(ponto: Lugar, outro: Lugar): number {
  if (ponto[1] < 5) return CORREDORES.fundo;
  if (ponto[1] > 7.5) return CORREDORES.frente;
  return outro[1] > 7.5 ? CORREDORES.frente : CORREDORES.fundo;
}

export function rota(de: Lugar, ate: Lugar): Rota {
  if (Math.abs(de[0] - ate[0]) < QUASE && Math.abs(de[1] - ate[1]) < 3) return montarRota(de, [ate]);
  if (Math.abs(de[1] - ate[1]) < QUASE && Math.abs(de[0] - ate[0]) < 3.2) return montarRota(de, [ate]);
  const daPartida = corredorDe(de, ate);
  const daChegada = corredorDe(ate, de);
  if (daPartida === daChegada) return montarRota(de, [[de[0], daPartida], [ate[0], daPartida], ate]);
  return montarRota(de, [
    [de[0], daPartida],
    [CORREDORES.ligacao, daPartida],
    [CORREDORES.ligacao, daChegada],
    [ate[0], daChegada],
    ate,
  ]);
}

export function rotaEmL(de: Lugar, ate: Lugar, primeiro: "y" | "x"): Rota {
  const quina: Lugar = primeiro === "y" ? [de[0], ate[1]] : [ate[0], de[1]];
  return montarRota(de, [quina, ate]);
}

export function idaAtividade(agente: IdAgente): Rota | null {
  const destino = ATIVIDADE[agente];
  return destino ? rotaEmL(CASA[agente], destino, "y") : null;
}

export function voltaDaAtividade(agente: IdAgente): Rota | null {
  const origem = ATIVIDADE[agente];
  return origem ? rotaEmL(origem, CASA[agente], "x") : null;
}

export function retanguloDaPeca(peca: Peca): Retangulo {
  if (peca.ret) return peca.ret;
  const [cx, cy] = peca.centro ?? [0, 0];
  const r = peca.raio ?? 0;
  return [cx - r, cy - r, cx + r, cy + r];
}

export function pecasSeSobrepoem(a: Peca, b: Peca): boolean {
  if (a.centro && b.centro) return distancia(a.centro, b.centro) < (a.raio ?? 0) + (b.raio ?? 0);
  if (a.centro || b.centro) {
    const circulo = a.centro ? a : b;
    const outra = a.centro ? b : a;
    const [x0, y0, x1, y1] = retanguloDaPeca(outra);
    const [cx, cy] = circulo.centro as Lugar;
    const px = Math.max(x0, Math.min(cx, x1));
    const py = Math.max(y0, Math.min(cy, y1));
    return Math.hypot(cx - px, cy - py) < (circulo.raio ?? 0);
  }
  const [a0, a1, a2, a3] = retanguloDaPeca(a);
  const [b0, b1, b2, b3] = retanguloDaPeca(b);
  return a0 < b2 && b0 < a2 && a1 < b3 && b1 < a3;
}

function distanciaPontoSegmento(p: Lugar, a: Lugar, b: Lugar): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const comprimento = dx * dx + dy * dy;
  const t = comprimento === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / comprimento));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

function segmentosSeCruzam(a: Lugar, b: Lugar, c: Lugar, d: Lugar): boolean {
  const lado = (p: Lugar, q: Lugar, r: Lugar) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = lado(c, d, a);
  const d2 = lado(c, d, b);
  const d3 = lado(a, b, c);
  const d4 = lado(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function trechoAtravessaPeca(a: Lugar, b: Lugar, peca: Peca, folga: number): boolean {
  if (peca.centro) return distanciaPontoSegmento(peca.centro, a, b) < (peca.raio ?? 0) + folga;
  const [r0, r1, r2, r3] = retanguloDaPeca(peca);
  const x0 = r0 - folga;
  const y0 = r1 - folga;
  const x1 = r2 + folga;
  const y1 = r3 + folga;
  const dentro = (p: Lugar) => p[0] > x0 && p[0] < x1 && p[1] > y0 && p[1] < y1;
  if (dentro(a) || dentro(b)) return true;
  const cantos: Lugar[] = [
    [x0, y0],
    [x1, y0],
    [x1, y1],
    [x0, y1],
  ];
  return cantos.some((c, i) => segmentosSeCruzam(a, b, c, cantos[(i + 1) % 4]));
}

export function trechosDaRota(de: Lugar, r: Rota): Array<[Lugar, Lugar]> {
  const trechos: Array<[Lugar, Lugar]> = [];
  let atual = de;
  for (const ponto of r.pontos) {
    trechos.push([atual, ponto]);
    atual = ponto;
  }
  return trechos;
}
