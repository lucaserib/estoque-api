import { elipseNoPiso, projetar } from "../projetar";
import { useCena } from "./contexto";
import { Cilindro, Sombra } from "./formas";

const ROXO = "#5B3DF5";
const CARTOES: Array<[string, number, number]> = [
  ["#F06A8A", -0.35, 1.0],
  ["#F5A524", 0.1, 1.25],
  ["#3D8BEB", 0.45, 0.95],
  ["#2FBF8F", -0.05, 0.78],
];

export function MesaDoKubo() {
  const { paleta } = useCena();
  const tampo = projetar(7.2, 6.4, 0.72);
  const marca = elipseNoPiso(0.7);
  return (
    <g>
      <Sombra x={7.3} y={6.5} rx={1.5} />
      <Cilindro x={7.2} y={6.4} z={0} r={0.28} h={0.62} topo={paleta.m2} lado={paleta.m3} />
      <Cilindro x={7.2} y={6.4} z={0.62} r={1.05} h={0.1} topo={paleta.m1} lado={paleta.m2} />
      <ellipse cx={tampo.x} cy={tampo.y} rx={marca.rx} ry={marca.ry} fill={ROXO} opacity={0.14} />
      <ellipse cx={tampo.x} cy={tampo.y} rx={marca.rx} ry={marca.ry} fill="none" stroke={ROXO} strokeOpacity={0.5} strokeDasharray="3 5" />
      {CARTOES.map(([cor, dx, dz]) => {
        const a = projetar(7.2 + dx, 6.4 - dx * 0.6, dz);
        const losango = `${a.x},${a.y - 7} ${a.x + 13},${a.y} ${a.x},${a.y + 7} ${a.x - 13},${a.y}`;
        return (
          <g key={cor}>
            <polygon points={losango} fill={cor} />
            <polygon points={losango} fill="#FFFFFF" opacity={0.25} transform="translate(0 -1.5)" />
          </g>
        );
      })}
    </g>
  );
}
