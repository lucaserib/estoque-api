import { clarear } from "../paleta";
import { projetar } from "../projetar";
import { Caixa, Sombra } from "./formas";

const AMBAR = "#F5A524";
const TRIPE = "#8F88B8";

export function PedestalDaLia() {
  const a = projetar(1.0, 9.47, 1.04);
  const b = projetar(1.0, 9.93, 1.04);
  return (
    <g>
      <Sombra x={1.0} y={9.75} rx={0.65} />
      <Caixa b={{ x: 0.6, y: 9.3, z: 0, w: 0.8, d: 0.8, h: 0.42 }} cores={{ topo: "#FFFFFF", esquerda: "#EEF4FD", direita: "#CFDDF1" }} />
      <Caixa b={{ x: 0.77, y: 9.47, z: 0.42, w: 0.46, d: 0.46, h: 0.62 }} cores={{ topo: clarear(AMBAR, 0.25), esquerda: AMBAR, direita: "#C77E0A" }} />
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#FFFFFF" strokeWidth={2.6} />
    </g>
  );
}

export function LuzDaLia() {
  const chao = projetar(2.3, 8.5, 0);
  const topo = projetar(2.3, 8.5, 1.75);
  const alvo = projetar(1.0, 9.7, 0.75);
  return (
    <g>
      <Sombra x={2.3} y={8.5} rx={0.45} />
      <polygon points={`${topo.x - 12},${topo.y - 4} ${topo.x - 6},${topo.y + 16} ${alvo.x + 14},${alvo.y + 20} ${alvo.x - 22},${alvo.y - 14}`} fill="#FFF3C4" opacity={0.28} />
      <path d={`M${topo.x} ${topo.y} L${chao.x} ${chao.y} M${chao.x - 11} ${chao.y + 3} L${chao.x} ${chao.y - 8} L${chao.x + 11} ${chao.y + 3}`} stroke={TRIPE} strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Caixa b={{ x: 2.05, y: 8.3, z: 1.55, w: 0.5, d: 0.42, h: 0.6 }} cores={{ topo: "#3B3658", esquerda: "#FFFDF2", direita: "#2B2748" }} />
    </g>
  );
}

export function CameraDaLia() {
  const topo = projetar(3.0, 10.6, 1.05);
  const chao = projetar(3.0, 10.6, 0);
  const lente = projetar(2.75, 10.6, 1.23);
  return (
    <g>
      <Sombra x={3.0} y={10.6} rx={0.45} />
      <path d={`M${topo.x} ${topo.y} L${chao.x - 12} ${chao.y + 2} M${topo.x} ${topo.y} L${chao.x + 12} ${chao.y + 2} M${topo.x} ${topo.y} L${chao.x} ${chao.y - 8}`} stroke={TRIPE} strokeWidth={2.4} strokeLinecap="round" />
      <Caixa b={{ x: 2.75, y: 10.4, z: 1.05, w: 0.5, d: 0.4, h: 0.36 }} cores={{ topo: "#4B4572", esquerda: "#353057", direita: "#262241" }} />
      <ellipse cx={lente.x - 5} cy={lente.y + 4} rx={5} ry={6} fill="#12102A" stroke="#8FB9F5" strokeWidth={1.8} />
    </g>
  );
}
