import { useCena } from "./contexto";
import { Caixa, Pacote, useMoveis } from "./formas";

const CORES = ["#E7BE8A", "#CFE7FF", "#E7BE8A", "#FFFFFF", "#E7BE8A", "#F5C56B", "#E7BE8A", "#CFE7FF"];
const LUGARES: Array<[number, number]> = [
  [14.35, 0.5],
  [14.95, 0.42],
  [15.5, 0.52],
  [16.15, 0.4],
  [16.65, 0.5],
  [17.2, 0.36],
];
const ANDARES = [0.08, 0.82, 1.5];

export function PrateleirasDoBeto() {
  const { paleta } = useCena();
  const moveis = useMoveis();
  const poste = { topo: paleta.mp, esquerda: paleta.mp, direita: paleta.m3 };
  const pacotes: Array<{ x: number; z: number; lado: number; cor: string }> = [];
  let n = 0;
  for (const z of ANDARES) {
    for (const [x, lado] of LUGARES) {
      if ((n * 7) % 5 !== 0 || z < 0.5) pacotes.push({ x, z: z + 0.07, lado, cor: CORES[n % CORES.length] });
      n++;
    }
  }
  return (
    <g>
      {[14.2, 17.6].map((x) => (
        <Caixa key={`t${x}`} b={{ x, y: 0.2, z: 0, w: 0.1, d: 0.1, h: 1.75 }} cores={poste} />
      ))}
      {ANDARES.map((z) => (
        <g key={z}>
          <Caixa b={{ x: 14.2, y: 0.2, z, w: 3.5, d: 0.7, h: 0.07 }} cores={moveis} />
          {pacotes
            .filter((p) => p.z === z + 0.07)
            .map((p) => (
              <Pacote key={`${p.x}-${p.z}`} x={p.x} y={0.3} z={p.z} lado={p.lado} cor={p.cor} />
            ))}
        </g>
      ))}
      {[14.2, 17.6].map((x) => (
        <Caixa key={`f${x}`} b={{ x, y: 0.8, z: 0, w: 0.1, d: 0.1, h: 1.75 }} cores={poste} />
      ))}
    </g>
  );
}
