import { AGENTES } from "@/modules/equipeIa/agentes";
import { projetar } from "../projetar";
import { Caixa, Sombra, useMoveis } from "./formas";

export function PedestalDaDuda() {
  const moveis = useMoveis();
  const etiqueta = projetar(8.45, 0.75, 1.12);
  const traco = AGENTES.duda.corEscura;
  return (
    <g>
      <Sombra x={8.45} y={0.75} rx={0.6} />
      <Caixa b={{ x: 8.0, y: 0.3, z: 0, w: 0.9, d: 0.9, h: 0.5 }} cores={moveis} />
      <Caixa b={{ x: 8.18, y: 0.48, z: 0.5, w: 0.54, d: 0.54, h: 0.62 }} cores={{ topo: "#FFFFFF", esquerda: "#FFE9BF", direita: "#E9C27A" }} />
      <g transform={`translate(${etiqueta.x + 8} ${etiqueta.y - 32})`}>
        <path d="M0 9 L9 0 H36 V18 H9 Z" fill="#FFFFFF" stroke={traco} strokeWidth={1.6} strokeLinejoin="round" />
        <circle cx={8.5} cy={9} r={2.2} fill={traco} />
        <path d="M15 6.5h14M15 11.5h9" stroke={traco} strokeWidth={2} strokeLinecap="round" />
      </g>
    </g>
  );
}
