import { facesDaCaixa, type Bloco } from "./projetar";

export interface CoresCaixa {
  topo: string;
  esquerda: string;
  direita: string;
}

export function Caixa({ bloco, cores, contorno }: { bloco: Bloco; cores: CoresCaixa; contorno?: string }) {
  const faces = facesDaCaixa(bloco);
  const traco = contorno ? { stroke: contorno, strokeWidth: 0.6, strokeLinejoin: "round" as const } : {};
  return (
    <g>
      <polygon points={faces.esquerda} fill={cores.esquerda} {...traco} />
      <polygon points={faces.direita} fill={cores.direita} {...traco} />
      <polygon points={faces.topo} fill={cores.topo} {...traco} />
    </g>
  );
}
