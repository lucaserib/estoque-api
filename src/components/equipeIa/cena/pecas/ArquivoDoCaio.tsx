import { AGENTES } from "@/modules/equipeIa/agentes";
import { clarear } from "../paleta";
import { naParedeA, projetar } from "../projetar";
import { Caixa, Sombra } from "./formas";

export function ArquivoDoCaio() {
  const cor = AGENTES.caio.cor;
  const gavetas = Array.from({ length: 3 }, (_, i) => [0, 1].map((j) => ({ i, j }))).flat();
  return (
    <g>
      <Sombra x={0.6} y={5.6} rx={0.6} ry={1.0} />
      <Caixa b={{ x: 0.12, y: 4.6, z: 0, w: 0.72, d: 1.8, h: 1.4 }} cores={{ topo: clarear(cor, 0.55), esquerda: clarear(cor, 0.3), direita: cor }} />
      <g transform={naParedeA(projetar, 0.84, 6.4, 1.4)}>
        {gavetas.map(({ i, j }) => (
          <g key={`${i}-${j}`}>
            <rect x={3 + j * 30} y={3 + i * 15} width={26} height={12} rx={2} fill="#000000" fillOpacity={0.12} stroke="#FFFFFF" strokeOpacity={0.45} />
            <rect x={11 + j * 30} y={7.5 + i * 15} width={10} height={2.6} rx={1.3} fill="#FFFFFF" fillOpacity={0.85} />
          </g>
        ))}
      </g>
      <Caixa b={{ x: 0.25, y: 4.8, z: 1.4, w: 0.45, d: 0.6, h: 0.3 }} cores={{ topo: "#FFFFFF", esquerda: "#DDF8EF", direita: "#9EDCC6" }} />
      <Caixa b={{ x: 0.3, y: 5.6, z: 1.4, w: 0.4, d: 0.45, h: 0.2 }} cores={{ topo: "#F5A524", esquerda: "#D98C12", direita: "#A86A08" }} />
    </g>
  );
}
