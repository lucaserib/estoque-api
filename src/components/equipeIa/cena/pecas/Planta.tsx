import { Caixa, Sombra, useMoveis } from "./formas";

export function Planta({ x, y, altura = 0.9 }: { x: number; y: number; altura?: number }) {
  const moveis = useMoveis();
  return (
    <g>
      <Sombra x={x + 0.25} y={y + 0.25} rx={0.4} />
      <Caixa b={{ x, y, z: 0, w: 0.46, d: 0.46, h: 0.4 }} cores={moveis} />
      <Caixa b={{ x: x + 0.06, y: y + 0.06, z: 0.4, w: 0.34, d: 0.34, h: altura }} cores={{ topo: "#4CD6A8", esquerda: "#1FB389", direita: "#12805F" }} />
      <Caixa b={{ x: x - 0.05, y: y + 0.15, z: 0.4 + altura * 0.6, w: 0.28, d: 0.28, h: altura * 0.5 }} cores={{ topo: "#7CE8C6", esquerda: "#35C79C", direita: "#1B9774" }} />
      <Caixa b={{ x: x + 0.2, y: y - 0.02, z: 0.4 + altura * 0.75, w: 0.24, d: 0.24, h: altura * 0.4 }} cores={{ topo: "#9AF0D4", esquerda: "#4CD6A8", direita: "#25A27E" }} />
    </g>
  );
}
