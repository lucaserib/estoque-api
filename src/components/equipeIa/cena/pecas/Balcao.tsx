import { naParedeB, projetar } from "../projetar";
import { useCena } from "./contexto";
import { Caixa, Cilindro, Poligono, Sombra, useMoveis } from "./formas";

export function Balcao() {
  const { paleta } = useCena();
  const moveis = useMoveis();
  return (
    <g>
      <Sombra x={10.1} y={11.3} rx={4.2} ry={0.7} />
      <Caixa b={{ x: 6.6, y: 10.9, z: 0, w: 6.8, d: 0.6, h: 0.92 }} cores={moveis} />
      <Poligono lista={[[6.6, 11.5, 0.92], [13.4, 11.5, 0.92], [13.4, 11.5, 0.78], [6.6, 11.5, 0.78]]} fill="#5B3DF5" />
      <g transform={naParedeB(projetar, 6.6, 11.5, 0.72)}>
        <text x={115} y={15.5} textAnchor="middle" fontWeight={600} fontSize={10.5} fill={paleta.rotulo}>
          Balcão de decisões
        </text>
      </g>
      <Cilindro x={12.9} y={11.2} z={0.92} r={0.14} h={0.05} topo="#FFC857" lado="#C98E0C" />
      <Cilindro x={12.9} y={11.2} z={0.97} r={0.05} h={0.08} topo="#FFE7A6" lado="#C98E0C" />
    </g>
  );
}
