import { AGENTES } from "@/modules/equipeIa/agentes";
import { clarear } from "../paleta";
import { projetar } from "../projetar";
import { useCena } from "./contexto";
import { Caixa, Cilindro, Monitor, Sombra, facesDaCor, useMoveis, type LuzDaTela, type TipoDeTela } from "./formas";

export type AgenteComMesa = "nina" | "duda" | "caio" | "teo";

const MESAS: Record<AgenteComMesa, { x: number; y: number; w: number; tela: TipoDeTela }> = {
  nina: { x: 1.6, y: 1.6, w: 1.8, tela: "linhas" },
  duda: { x: 9.2, y: 1.6, w: 1.8, tela: "curva" },
  caio: { x: 1.5, y: 5.5, w: 1.7, tela: "linhas" },
  teo: { x: 14.8, y: 9.3, w: 1.8, tela: "barras" },
};

const PROFUNDIDADE_DA_MESA = 0.9;

function Tampo({ x, y, w, cor }: { x: number; y: number; w: number; cor: string }) {
  const { paleta } = useCena();
  const moveis = useMoveis();
  const d = PROFUNDIDADE_DA_MESA;
  const pernas: Array<[number, number]> = [
    [0.06, 0.06],
    [w - 0.16, 0.06],
    [0.06, d - 0.16],
    [w - 0.16, d - 0.16],
  ];
  const a = projetar(x, y + d, 0.7);
  const b = projetar(x + w, y + d, 0.7);
  const c = projetar(x + w, y, 0.7);
  return (
    <g>
      <Sombra x={x + w / 2 + 0.12} y={y + d / 2 + 0.12} rx={w * 0.62} ry={d * 0.8} />
      {pernas.map(([dx, dy]) => (
        <Caixa key={`${dx}-${dy}`} b={{ x: x + dx, y: y + dy, z: 0, w: 0.1, d: 0.1, h: 0.7 }} cores={{ topo: paleta.mp, esquerda: paleta.mp, direita: paleta.m3 }} />
      ))}
      <Caixa b={{ x, y, z: 0.7, w, d, h: 0.1 }} cores={moveis} />
      <polyline points={`${a.x},${a.y} ${b.x},${b.y} ${c.x},${c.y}`} fill="none" stroke={cor} strokeWidth={2.2} strokeLinejoin="round" strokeLinecap="round" />
    </g>
  );
}

function ObjetoDoPapel({ agente }: { agente: AgenteComMesa }) {
  const cor = AGENTES[agente].cor;
  if (agente === "nina") {
    return (
      <g>
        {[0.8, 0.88, 0.96].map((z, i) => (
          <Caixa key={z} b={{ x: 2.75 + i * 0.04, y: 1.75, z, w: 0.5, d: 0.42, h: 0.07 }} cores={{ topo: "#FFFFFF", esquerda: "#FFD3DF", direita: "#F0A9BC" }} />
        ))}
      </g>
    );
  }
  if (agente === "duda") {
    const pilhas: Array<[number, number, number]> = [
      [10.35, 1.85, 4],
      [10.7, 2.15, 6],
      [10.35, 2.3, 2],
    ];
    return (
      <g>
        {pilhas.flatMap(([x, y, n]) => Array.from({ length: n }, (_, j) => <Cilindro key={`${x}-${y}-${j}`} x={x} y={y} z={0.8 + j * 0.07} r={0.15} h={0.055} topo="#FFD766" lado="#C98E0C" />))}
      </g>
    );
  }
  if (agente === "caio") {
    return (
      <g>
        {[0.8, 0.86, 0.92].map((z, i) => (
          <Caixa key={z} b={{ x: 2.5 + i * 0.03, y: 5.62, z, w: 0.45, d: 0.6, h: 0.05 }} cores={{ topo: "#FFFFFF", esquerda: "#DDF8EF", direita: "#9EDCC6" }} />
        ))}
      </g>
    );
  }
  return (
    <g>
      {[0.18, 0.34, 0.26, 0.5].map((h, i) => (
        <Caixa key={i} b={{ x: 15.9 + i * 0.15, y: 9.45, z: 0.8, w: 0.11, d: 0.3, h }} cores={facesDaCor(clarear(cor, 0.1 + i * 0.08))} />
      ))}
    </g>
  );
}

export function MesaDeTrabalho({ agente, luz }: { agente: AgenteComMesa; luz: LuzDaTela }) {
  const mesa = MESAS[agente];
  const cor = AGENTES[agente].cor;
  return (
    <g data-mesa={agente}>
      <Tampo x={mesa.x} y={mesa.y} w={mesa.w} cor={cor} />
      <Monitor x={mesa.x + 0.2} y={mesa.y + 0.06} z={0.8} cor={cor} tipo={mesa.tela} luz={luz} />
      <ObjetoDoPapel agente={agente} />
    </g>
  );
}
