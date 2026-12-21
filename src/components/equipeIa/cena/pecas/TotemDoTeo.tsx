import { AGENTES } from "@/modules/equipeIa/agentes";
import { clarear, escurecer } from "../paleta";
import { naParedeB, projetar } from "../projetar";
import { Caixa, Sombra, useMoveis } from "./formas";

export function TotemDoTeo() {
  const moveis = useMoveis();
  const cor = AGENTES.teo.cor;
  return (
    <g>
      <Sombra x={14.0} y={9.25} rx={0.75} ry={0.3} />
      <Caixa b={{ x: 13.5, y: 9.0, z: 0, w: 1.0, d: 0.16, h: 2.15 }} cores={{ topo: clarear(cor, 0.5), esquerda: "#1B1636", direita: escurecer(cor, 0.2) }} />
      <Caixa b={{ x: 13.65, y: 8.9, z: 0, w: 0.7, d: 0.36, h: 0.1 }} cores={moveis} />
      <g transform={naParedeB(projetar, 13.5, 9.16, 2.15)}>
        <rect x={3} y={4} width={28} height={60} rx={3} fill="#241F45" />
        <rect x={6} y={8} width={22} height={22} rx={2} fill={clarear(cor, 0.3)} />
        <path d="M11 22 v-5 l10 -4 v13 l-10 -4" fill="#FFFFFF" />
        <rect x={6} y={35} width={22} height={4} rx={2} fill="#FFFFFF" opacity={0.9} />
        <rect x={6} y={43} width={15} height={4} rx={2} fill="#FFFFFF" opacity={0.5} />
        <rect x={6} y={52} width={22} height={8} rx={4} fill="#FFC857" />
      </g>
    </g>
  );
}
