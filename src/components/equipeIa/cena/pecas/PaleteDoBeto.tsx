import { Caixa, Pacote, Sombra } from "./formas";

export function PaleteDoBeto() {
  return (
    <g>
      <Sombra x={16.95} y={2.4} rx={0.95} ry={0.75} />
      <Caixa b={{ x: 16.2, y: 1.8, z: 0, w: 1.5, d: 1.2, h: 0.12 }} cores={{ topo: "#C89A66", esquerda: "#9C744A", direita: "#7A5936" }} />
      <Pacote x={16.28} y={1.87} z={0.12} lado={0.62} />
      <Pacote x={16.95} y={1.9} z={0.12} lado={0.6} cor="#D9B07C" />
      <Pacote x={16.32} y={2.45} z={0.12} lado={0.5} cor="#CFE7FF" />
      <Pacote x={16.9} y={2.5} z={0.12} lado={0.56} />
      <Pacote x={16.55} y={2.05} z={0.6} lado={0.58} cor="#F0CFA0" />
    </g>
  );
}
