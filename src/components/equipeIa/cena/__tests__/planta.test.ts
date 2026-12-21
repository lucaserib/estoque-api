import { describe, expect, it } from "vitest";
import { IDS_AGENTES, type IdAgente } from "@/modules/equipeIa/agentes";
import {
  ATIVIDADE,
  BALCAO,
  CASA,
  CORREDORES,
  PECAS,
  PISO,
  SAIDA,
  VISITA,
  camadaDaProfundidade,
  idaAtividade,
  pecasSeSobrepoem,
  rota,
  trechoAtravessaPeca,
  trechosDaRota,
  voltaDaAtividade,
  type Lugar,
  type Rota,
} from "../planta";

const FOLGA = 0.3;

function lugaresUsados(): Array<{ nome: string; lugar: Lugar }> {
  return [
    ...IDS_AGENTES.map((id) => ({ nome: `casa de ${id}`, lugar: CASA[id] })),
    ...(Object.entries(VISITA) as Array<[IdAgente, Lugar]>).map(([id, lugar]) => ({ nome: `visita a ${id}`, lugar })),
    ...BALCAO.map((lugar, i) => ({ nome: `balcão ${i + 1}`, lugar })),
    { nome: "saída", lugar: SAIDA },
  ];
}

function pecasAtravessadas(de: Lugar, r: Rota): string[] {
  return trechosDaRota(de, r).flatMap(([a, b]) => PECAS.filter((p) => trechoAtravessaPeca(a, b, p, FOLGA)).map((p) => p.id));
}

describe("planta do andar aberto", () => {
  it("o piso é 18 por 12 e todo ponto usado fica dentro dele", () => {
    expect(PISO).toEqual({ largura: 18, profundidade: 12, alturaParede: 3 });
    for (const { lugar } of lugaresUsados()) {
      expect(lugar[0]).toBeGreaterThan(0);
      expect(lugar[0]).toBeLessThan(PISO.largura);
      expect(lugar[1]).toBeGreaterThan(0);
      expect(lugar[1]).toBeLessThan(PISO.profundidade);
    }
  });

  it("nenhuma peça fica em cima de outra", () => {
    const sobrepostas: string[] = [];
    PECAS.forEach((a, i) => PECAS.slice(i + 1).forEach((b) => pecasSeSobrepoem(a, b) && sobrepostas.push(`${a.id} x ${b.id}`)));
    expect(sobrepostas).toEqual([]);
  });

  it("nenhum ponto de parada fica a menos de 0,3 de uma peça", () => {
    const perto = lugaresUsados().flatMap(({ nome, lugar }) => PECAS.filter((p) => trechoAtravessaPeca(lugar, lugar, p, FOLGA)).map((p) => `${nome}: ${p.id}`));
    expect(perto).toEqual([]);
  });

  it("nenhuma rota entre casa, visita, balcão e saída atravessa uma peça", () => {
    const lugares = lugaresUsados();
    const problemas: string[] = [];
    for (const de of lugares) {
      for (const ate of lugares) {
        if (de === ate) continue;
        const pecas = pecasAtravessadas(de.lugar, rota(de.lugar, ate.lugar));
        if (pecas.length) problemas.push(`${de.nome} até ${ate.nome}: ${pecas.join(", ")}`);
      }
    }
    expect(problemas).toEqual([]);
  });

  it("a checagem pega trecho que corta mesa, passa rente ou cruza a mesa redonda do Kubo", () => {
    const mesaDaNina = PECAS.find((p) => p.id === "mesa-nina")!;
    const mesaDoKubo = PECAS.find((p) => p.id === "mesa-do-kubo")!;
    expect(trechoAtravessaPeca([0.5, 2], [5, 2], mesaDaNina, FOLGA)).toBe(true);
    expect(trechoAtravessaPeca([1, 2.7], [5, 2.7], mesaDaNina, FOLGA)).toBe(true);
    expect(trechoAtravessaPeca([1, 3.0], [5, 3.0], mesaDaNina, FOLGA)).toBe(false);
    expect(trechoAtravessaPeca([5, 6.4], [9, 6.4], mesaDoKubo, FOLGA)).toBe(true);
    expect(trechoAtravessaPeca([8.7, 3.7], [8.7, 8.3], mesaDoKubo, FOLGA)).toBe(false);
  });

  it("a ida ao canto de atividade é em L, primeiro y depois x, e a volta é o inverso", () => {
    for (const id of Object.keys(ATIVIDADE) as IdAgente[]) {
      const ida = idaAtividade(id)!;
      const volta = voltaDaAtividade(id)!;
      expect(ida.pontos.at(-1)).toEqual(ATIVIDADE[id]);
      expect(volta.pontos.at(-1)).toEqual(CASA[id]);
      if (ida.pontos.length === 2) expect(ida.pontos[0]).toEqual([CASA[id][0], ATIVIDADE[id]![1]]);
      if (volta.pontos.length === 2) expect(volta.pontos[0]).toEqual([CASA[id][0], ATIVIDADE[id]![1]]);
      expect(pecasAtravessadas(CASA[id], ida)).toEqual([]);
      expect(pecasAtravessadas(ATIVIDADE[id]!, volta)).toEqual([]);
    }
    expect(idaAtividade("kubo")).toBeNull();
  });

  it("de um corredor ao outro passa pela ligação em x = 12, e a duração segue 3,6 unidades por segundo", () => {
    const r = rota(CASA.nina, BALCAO[0]);
    expect(r.pontos).toEqual([
      [3.8, CORREDORES.fundo],
      [12, CORREDORES.fundo],
      [12, CORREDORES.frente],
      [12.4, CORREDORES.frente],
      BALCAO[0],
    ]);
    expect(r.duracoes[0]).toBeCloseTo(1.7 / 3.6, 3);
    expect(r.duracoes[1]).toBeCloseTo(8.2 / 3.6, 3);
    expect(r.duracoes).toHaveLength(r.pontos.length);
  });

  it("no mesmo corredor anda nele até o x do destino; perto e alinhado vai direto", () => {
    expect(rota(CASA.duda, SAIDA).pontos).toEqual([[11.4, CORREDORES.fundo], [13.1, CORREDORES.fundo], SAIDA]);
    expect(rota(CASA.nina, VISITA.nina!).pontos).toEqual([VISITA.nina]);
    expect(rota(CASA.lia, BALCAO[2]).pontos).toEqual([BALCAO[2]]);
  });

  it("a camada de desenho cresce com x + y", () => {
    expect(camadaDaProfundidade(4.55)).toBe(56);
    expect(camadaDaProfundidade(CASA.teo[0] + CASA.teo[1])).toBeGreaterThan(camadaDaProfundidade(25.45));
    expect(camadaDaProfundidade(BALCAO[0][0] + BALCAO[0][1])).toBeLessThan(camadaDaProfundidade(24.9));
  });
});
