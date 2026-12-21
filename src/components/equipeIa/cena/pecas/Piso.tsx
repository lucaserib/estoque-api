import { AGENTES, type IdAgente } from "@/modules/equipeIa/agentes";
import { BALCAO, CENTRO_DO_TAPETE, PISO, SAIDA, ZONAS } from "../planta";
import { elipseNoPiso, projetar } from "../projetar";
import { useCena } from "./contexto";
import { Caixa, Linha, Poligono } from "./formas";

const ROXO = "#5B3DF5";
const AMBAR = "#F5A524";
const COS30 = Math.cos(Math.PI / 6);

export function Piso() {
  const { paleta, ids } = useCena();
  const { largura: W, profundidade: H } = PISO;
  const centro = projetar(W / 2 + 1.2, H / 2 + 1.2, -0.4);
  const tapete = projetar(...CENTRO_DO_TAPETE);
  const raioTapete = elipseNoPiso(2.5);
  const lugarNoBalcao = elipseNoPiso(0.62);
  const lugarDaSaida = elipseNoPiso(0.6);
  const saida = projetar(...SAIDA);
  return (
    <g>
      <ellipse cx={centro.x} cy={centro.y + 26} rx={Math.round((W + H) * 34 * COS30 * 0.47)} ry={Math.round((W + H) * 34 * 0.25 * 0.8)} fill={paleta.sombra} filter={`url(#${ids.sombraLarga})`} />
      <Caixa b={{ x: 0, y: 0, z: -0.4, w: W, d: H, h: 0.4 }} cores={{ topo: paleta.piso, esquerda: paleta.base1, direita: paleta.base2 }} />
      {Array.from({ length: W - 1 }, (_, i) => (
        <Linha key={`x${i}`} de={[i + 1, 0, 0]} ate={[i + 1, H, 0]} cor={paleta.grade} largura={1} />
      ))}
      {Array.from({ length: H - 1 }, (_, j) => (
        <Linha key={`y${j}`} de={[0, j + 1, 0]} ate={[W, j + 1, 0]} cor={paleta.grade} largura={1} />
      ))}
      {(Object.entries(ZONAS) as Array<[IdAgente, readonly [number, number, number, number]]>).map(([agente, [x0, y0, x1, y1]]) => (
        <Poligono
          key={agente}
          data-zona={agente}
          lista={[
            [x0, y0, 0],
            [x1, y0, 0],
            [x1, y1, 0],
            [x0, y1, 0],
          ]}
          fill={paleta.tom ?? AGENTES[agente].cor}
          opacity={paleta.zona}
        />
      ))}
      <ellipse cx={tapete.x} cy={tapete.y} rx={raioTapete.rx} ry={raioTapete.ry} fill={paleta.tap} data-tapete />
      <ellipse cx={tapete.x} cy={tapete.y} rx={raioTapete.rx - 7} ry={raioTapete.ry - 4} fill="none" stroke={paleta.tom ?? ROXO} strokeOpacity={0.25} strokeDasharray="3 7" strokeWidth={1.5} />
      <Poligono
        lista={[
          [0, 1.0, 0],
          [0, 3.4, 0],
          [2.6, 4.5, 0],
          [2.6, 2.1, 0],
        ]}
        fill={paleta.sol}
      />
      {BALCAO.map(([x, y]) => {
        const p = projetar(x, y);
        return <ellipse key={x} cx={p.x} cy={p.y} rx={lugarNoBalcao.rx} ry={lugarNoBalcao.ry} fill={AMBAR} fillOpacity={0.1} stroke={AMBAR} strokeOpacity={0.6} strokeWidth={1.4} strokeDasharray="4 5" />;
      })}
      <ellipse cx={saida.x} cy={saida.y} rx={lugarDaSaida.rx} ry={lugarDaSaida.ry} fill={ROXO} fillOpacity={0.07} stroke={ROXO} strokeOpacity={0.45} strokeWidth={1.4} strokeDasharray="4 5" />
    </g>
  );
}
