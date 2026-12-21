import { AGENTES } from "@/modules/equipeIa/agentes";
import { PISO } from "../planta";
import { naParedeA, naParedeB, projetar } from "../projetar";
import { useCena } from "./contexto";
import { Caixa, Linha, Poligono, Quadro } from "./formas";

const PONTOS_DA_DUDA: Array<[number, number]> = [
  [8, 33],
  [22, 27],
  [36, 30],
  [52, 18],
  [68, 21],
  [88, 8],
];

const FILAS_DO_BETO: Array<[string, number]> = [
  ["#16B88C", 46],
  ["#F5A524", 26],
  ["#E5484D", 10],
];

export interface PropsParedes {
  loja: { nome: string | null; logoUrl: string | null };
  prazoDoCaio?: string | null;
}

export function nomeDaPlaca(nome: string | null): string {
  const limpo = (nome ?? "").trim() || "Sua loja";
  return limpo.length > 17 ? `${limpo.slice(0, 16)}…` : limpo;
}

function Placa({ loja }: { loja: PropsParedes["loja"] }) {
  const { paleta, ids } = useCena();
  const nome = nomeDaPlaca(loja.nome);
  const inicial = nome.charAt(0).toUpperCase();
  return (
    <g data-placa aria-label={`Letreiro da loja ${(loja.nome ?? "").trim() || "Sua loja"}`}>
      <Poligono
        lista={[
          [5.0, 0, 1.45],
          [8.6, 0, 1.45],
          [8.6, 0, 2.8],
          [5.0, 0, 2.8],
        ]}
        fill={paleta.letreiro}
      />
      <g transform={naParedeB(projetar, 5.0, 0, 2.8)}>
        <defs>
          <clipPath id={ids.recorte}>
            <circle cx={23} cy={23} r={12.5} />
          </clipPath>
        </defs>
        <rect width={122.4} height={46} fill={`url(#${ids.brilho})`} />
        <circle cx={23} cy={23} r={14.5} fill="#FFFFFF" />
        {loja.logoUrl ? (
          <image href={loja.logoUrl} x={10.5} y={10.5} width={25} height={25} preserveAspectRatio="xMidYMid meet" clipPath={`url(#${ids.recorte})`} />
        ) : (
          <text x={23} y={28} textAnchor="middle" fontSize={14} fontWeight={800} fill={paleta.letreiro}>
            {inicial}
          </text>
        )}
        <text x={44} y={22} fontWeight={700} fontSize={13} fill={paleta.letreiroTexto}>
          {nome}
        </text>
        <text x={44} y={34} fontSize={7.5} fill={paleta.letreiroTexto} opacity={0.9}>
          Equipe de IA da loja
        </text>
      </g>
    </g>
  );
}

export function Paredes({ loja, prazoDoCaio = null }: PropsParedes) {
  const { paleta } = useCena();
  const { largura: W, profundidade: H, alturaParede: Z } = PISO;
  const nina = AGENTES.nina.cor;
  const duda = AGENTES.duda.cor;
  return (
    <g>
      <Caixa b={{ x: -0.16, y: -0.16, z: 0, w: 0.16, d: H + 0.16, h: Z }} cores={{ topo: paleta.ptop, esquerda: paleta.par1, direita: paleta.par1 }} />
      <Caixa b={{ x: -0.16, y: -0.16, z: 0, w: W + 0.16, d: 0.16, h: Z }} cores={{ topo: paleta.ptop, esquerda: paleta.par2, direita: paleta.par1 }} />
      {Array.from({ length: W - 1 }, (_, i) => (
        <Linha key={`b${i}`} de={[i + 1, 0, 0]} ate={[i + 1, 0, Z]} cor={paleta.ripa} largura={1} />
      ))}
      {Array.from({ length: H - 1 }, (_, j) => (
        <Linha key={`a${j}`} de={[0, j + 1, 0]} ate={[0, j + 1, Z]} cor={paleta.ripa} largura={1} />
      ))}
      <Poligono lista={[[0, 0, 0.2], [W, 0, 0.2], [W, 0, 0], [0, 0, 0]]} fill={paleta.rodape} />
      <Poligono lista={[[0, 0, 0.2], [0, H, 0.2], [0, H, 0], [0, 0, 0]]} fill={paleta.rodape} />
      {paleta.faixa && (
        <g data-faixa>
          <Poligono lista={[[0, 0, 0.45], [W, 0, 0.45], [W, 0, 0.2], [0, 0, 0.2]]} fill={paleta.faixa} />
          <Poligono lista={[[0, 0, 0.45], [0, H, 0.45], [0, H, 0.2], [0, 0, 0.2]]} fill={paleta.faixa} />
        </g>
      )}

      <Poligono lista={[[0, 1.0, 1.0], [0, 3.4, 1.0], [0, 3.4, 2.5], [0, 1.0, 2.5]]} fill={paleta.jan} />
      {[1.8, 2.6].map((y) => (
        <Linha key={y} de={[0, y, 1.0]} ate={[0, y, 2.5]} cor={paleta.ptop} largura={3} />
      ))}
      <Linha de={[0, 1.0, 1.75]} ate={[0, 3.4, 1.75]} cor={paleta.ptop} largura={3} />

      <g transform={naParedeB(projetar, 0.9, 0, 2.65)}>
        <Quadro largura={109} altura={43} />
        <rect x={8} y={7} width={50} height={8} rx={4} fill={nina} opacity={0.28} />
        <rect x={50} y={18} width={51} height={8} rx={4} fill={nina} />
        <rect x={8} y={29} width={34} height={8} rx={4} fill={nina} opacity={0.28} />
        <circle cx={50} cy={33} r={1.8} fill={nina} />
        <circle cx={56} cy={33} r={1.8} fill={nina} opacity={0.6} />
        <circle cx={62} cy={33} r={1.8} fill={nina} opacity={0.3} />
      </g>

      <Placa loja={loja} />

      <g transform={naParedeB(projetar, 9.1, 0, 2.65)}>
        <Quadro largura={99} altura={43} />
        <path d={`M8 38 ${PONTOS_DA_DUDA.map(([a, b]) => `L${a} ${b}`).join(" ")} L88 38 Z`} fill={duda} opacity={0.2} />
        <polyline points={PONTOS_DA_DUDA.map(([a, b]) => `${a},${b}`).join(" ")} fill="none" stroke={duda} strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />
        {PONTOS_DA_DUDA.filter((_, i) => i % 2 === 1).map(([a, b]) => (
          <circle key={a} cx={a} cy={b} r={2.8} fill={paleta.quadro} stroke={duda} strokeWidth={2} />
        ))}
      </g>

      <g transform={naParedeB(projetar, 12.6, 0, 2.35)} data-selo-saida>
        <rect width={34} height={34} rx={9} fill="#5B3DF5" />
        <path d="M11 23 L23 11 M14 11 H23 V20" stroke="#FFFFFF" strokeWidth={2.8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <Poligono lista={[[12.75, 0, 1.25], [13.45, 0, 1.25], [13.45, 0, 1.1], [12.75, 0, 1.1]]} fill="#17132E" />

      <g transform={naParedeB(projetar, 14.9, 0, 2.85)}>
        <Quadro largura={74} altura={28} />
        {FILAS_DO_BETO.map(([cor, largura], i) => (
          <g key={cor}>
            <circle cx={8} cy={7.5 + i * 7} r={2.3} fill={cor} />
            <rect x={15} y={5.5 + i * 7} width={52} height={4} rx={2} fill={paleta.qmut} opacity={0.22} />
            <rect x={15} y={5.5 + i * 7} width={largura} height={4} rx={2} fill={cor} />
          </g>
        ))}
      </g>

      <g transform={naParedeA(projetar, 0, 6.7, 2.6)} data-relogio-do-caio>
        <Quadro largura={68} altura={34} />
        <circle cx={17} cy={17} r={10.5} fill="none" stroke="#F5A524" strokeWidth={2.2} />
        <path d="M17 10.5V17l5 3" stroke={paleta.qtx} strokeWidth={2} fill="none" strokeLinecap="round" />
        {prazoDoCaio && (
          <text x={33} y={22.5} fontWeight={700} fontSize={15} fill={paleta.qtx}>
            {prazoDoCaio}
          </text>
        )}
      </g>

      <Poligono lista={[[0, 8.4, 0], [0, 11.3, 0], [0, 11.3, 2.5], [0, 8.4, 2.5]]} fill="#F2F7FF" />
      <Poligono lista={[[0, 8.4, 0], [0, 11.3, 0], [1.9, 11.3, 0], [1.9, 8.4, 0]]} fill="#E3EEFC" />
      <Poligono lista={[[0, 8.4, 0.55], [0, 11.3, 0.55], [0.6, 11.3, 0], [0.6, 8.4, 0]]} fill="#EAF2FE" />
    </g>
  );
}
