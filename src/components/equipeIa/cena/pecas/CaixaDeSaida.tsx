import { projetar } from "../projetar";
import { Caixa, Poligono, Sombra, useMoveis } from "./formas";

export function CaixaDeSaida({ simulacao = false }: { simulacao?: boolean }) {
  const moveis = useMoveis();
  const selo = projetar(13.6, 0.65, 0.95);
  return (
    <g data-caixa-de-saida={simulacao ? "simulacao" : "normal"}>
      <Sombra x={13.15} y={0.7} rx={0.7} />
      <Caixa b={{ x: 12.6, y: 0.25, z: 0, w: 1.05, d: 0.8, h: 0.72 }} cores={moveis} />
      <Poligono lista={[[12.75, 0.4, 0.72], [13.5, 0.4, 0.72], [13.5, 0.9, 0.72], [12.75, 0.9, 0.72]]} fill="#17132E" />
      <Poligono lista={[[12.9, 0.5, 1.05], [13.35, 0.5, 1.05], [13.35, 0.8, 0.74], [12.9, 0.8, 0.74]]} fill="#FFFFFF" stroke="#C9BEFF" strokeWidth={1} />
      {simulacao && (
        <g transform={`translate(${selo.x} ${selo.y})`} data-selo-simulacao>
          <rect x={-2} y={-11} width={58} height={16} rx={8} fill="#FFF1CF" stroke="#C77E0A" strokeWidth={1.2} />
          <text x={27} y={0.5} textAnchor="middle" fontSize={9} fontWeight={700} fill="#6B4200">
            simulação
          </text>
        </g>
      )}
    </g>
  );
}
