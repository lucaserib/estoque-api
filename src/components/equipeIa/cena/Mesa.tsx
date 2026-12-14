import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { Caixa } from "./Caixa";
import { coresDe } from "./Pessoa";
import { clarear, escurecer, type PaletaCena } from "./paleta";
import { pontos, projetar, type Ponto } from "./projetar";

const PAPELAO = { topo: "#F1C98F", esquerda: "#E0A85A", direita: "#C98D3E" };
const METAL = { topo: "#C9C4DD", esquerda: "#A9A3C4", direita: "#8C86AA" };
const ESCURO = { topo: "#4A4466", esquerda: "#36304F", direita: "#28233D" };

function poligono(lista: Ponto[]): string {
  return lista.map((p) => `${p.x},${p.y}`).join(" ");
}

function telaDe(x: number, y: number, deslocamento = 0) {
  const ponto = (u: number, v: number) => projetar(x + 1.36 - 0.2 * v, y + 0.08 + deslocamento + 0.82 * u, 1.04 + 0.64 * v);
  return { ponto, moldura: [ponto(-0.04, -0.06), ponto(1.04, -0.06), ponto(1.04, 1.06), ponto(-0.04, 1.06)], vidro: [ponto(0, 0), ponto(1, 0), ponto(1, 1), ponto(0, 1)] };
}

function ConteudoDaTela({ id, ponto, cor }: { id: string; ponto: (u: number, v: number) => Ponto; cor: string }) {
  const linha = (u0: number, u1: number, v: number, largura = 2.2, opacidade = 0.9) => {
    const a = ponto(u0, v);
    const b = ponto(u1, v);
    return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={cor} strokeWidth={largura} strokeLinecap="round" opacity={opacidade} />;
  };
  const barras = (alturas: number[]) =>
    alturas.map((h, i) => {
      const u = 0.12 + i * (0.76 / alturas.length);
      const w = 0.5 / alturas.length;
      return <polygon key={i} points={poligono([ponto(u, 0.12), ponto(u + w, 0.12), ponto(u + w, 0.12 + h), ponto(u, 0.12 + h)])} fill={cor} opacity={0.55 + i * 0.08} />;
    });
  switch (id) {
    case "nina":
      return (
        <g>
          <polygon points={poligono([ponto(0.1, 0.62), ponto(0.62, 0.62), ponto(0.62, 0.86), ponto(0.1, 0.86)])} fill={cor} opacity={0.85} />
          <polygon points={poligono([ponto(0.38, 0.2), ponto(0.9, 0.2), ponto(0.9, 0.44), ponto(0.38, 0.44)])} fill="#FFFFFF" opacity={0.85} />
        </g>
      );
    case "caio":
      return (
        <g>
          {linha(0.12, 0.8, 0.78)}
          {linha(0.12, 0.62, 0.55, 2.2, 0.7)}
          {linha(0.12, 0.7, 0.32, 2.2, 0.5)}
          <polyline points={poligono([ponto(0.78, 0.45), ponto(0.84, 0.32), ponto(0.95, 0.62)])} fill="none" stroke="#2BDDAE" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
        </g>
      );
    case "duda":
      return <polyline points={poligono([ponto(0.08, 0.2), ponto(0.3, 0.38), ponto(0.5, 0.3), ponto(0.7, 0.6), ponto(0.92, 0.82)])} fill="none" stroke={cor} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />;
    case "teo":
      return <g>{barras([0.3, 0.5, 0.42, 0.7, 0.62])}</g>;
    case "lia":
      return (
        <g>
          <polygon points={poligono([ponto(0.1, 0.12), ponto(0.9, 0.12), ponto(0.9, 0.88), ponto(0.1, 0.88)])} fill="none" stroke={cor} strokeWidth={1.6} opacity={0.8} />
          <polygon points={poligono([ponto(0.16, 0.18), ponto(0.42, 0.58), ponto(0.6, 0.36), ponto(0.84, 0.18)])} fill={cor} opacity={0.75} />
          <circle cx={ponto(0.72, 0.68).x} cy={ponto(0.72, 0.68).y} r={2.4} fill="#FFFFFF" />
        </g>
      );
    case "beto":
      return (
        <g>
          {[0.78, 0.55, 0.32].map((v) => (
            <g key={v}>
              <polygon points={poligono([ponto(0.1, v - 0.08), ponto(0.24, v - 0.08), ponto(0.24, v + 0.06), ponto(0.1, v + 0.06)])} fill="#E0A85A" />
              {linha(0.32, 0.88, v, 2, 0.7)}
            </g>
          ))}
        </g>
      );
    default:
      return (
        <g>
          {barras([0.25, 0.45, 0.35, 0.6])}
          {linha(0.12, 0.88, 0.86, 2, 0.6)}
        </g>
      );
  }
}

function Monitor({ id, x, y, cor, acesa, deslocamento = 0 }: { id: string; x: number; y: number; cor: string; acesa: boolean; deslocamento?: number }) {
  const tela = telaDe(x, y, deslocamento);
  const base = projetar(x + 1.42, y + 0.48 + deslocamento, 1.0);
  return (
    <g>
      <Caixa bloco={{ x: x + 1.4, y: y + 0.42 + deslocamento, z: 1.0, w: 0.12, d: 0.14, h: 0.08 }} cores={ESCURO} />
      <line x1={base.x} y1={base.y} x2={tela.ponto(0.5, 0).x} y2={tela.ponto(0.5, 0).y} stroke="#28233D" strokeWidth={3} />
      <polygon points={poligono(tela.moldura)} fill="#231C35" />
      <polygon points={poligono(tela.vidro)} fill={acesa ? escurecer(cor, 0.62) : "#4A4466"} />
      {acesa && <ConteudoDaTela id={id} ponto={tela.ponto} cor={clarear(cor, 0.25)} />}
    </g>
  );
}

function Objetos({ id, x, y, cor, trabalhando }: { id: string; x: number; y: number; cor: string; trabalhando: boolean }) {
  if (id === "caio") {
    return (
      <g>
        {["#F5A524", "#2FBF8F", "#5B3DF5"].map((c, i) => (
          <Caixa key={c} bloco={{ x: x + 1.72, y: y + 0.72, z: 1.0 + i * 0.06, w: 0.42, d: 0.36, h: 0.06 }} cores={coresDe(c)} />
        ))}
      </g>
    );
  }
  if (id === "beto") {
    return (
      <g>
        <Caixa bloco={{ x: x + 2.55, y: y - 0.3, z: 0, w: 0.55, d: 1.5, h: 0.06 }} cores={METAL} />
        {[0.55, 1.1].map((z) => (
          <Caixa key={z} bloco={{ x: x + 2.55, y: y - 0.3, z, w: 0.55, d: 1.5, h: 0.05 }} cores={METAL} />
        ))}
        {[
          [y - 0.2, 0.06],
          [y + 0.45, 0.06],
          [y - 0.15, 0.6],
          [y + 0.5, 0.6],
          [y + 0.15, 1.15],
        ].map(([yy, z]) => (
          <Caixa key={`${yy}-${z}`} bloco={{ x: x + 2.6, y: yy, z, w: 0.45, d: 0.5, h: 0.42 }} cores={PAPELAO} />
        ))}
        <Caixa bloco={{ x: x + 0.2, y: y + 1.35, z: 0, w: 0.5, d: 0.5, h: 0.4 }} cores={PAPELAO} />
        <Caixa bloco={{ x: x + 0.28, y: y + 1.42, z: 0.4, w: 0.36, d: 0.36, h: 0.3 }} cores={PAPELAO} />
      </g>
    );
  }
  if (id === "duda") {
    const p = projetar(x + 1.95, y + 0.98, 1.38);
    return (
      <g transform={`translate(${p.x},${p.y})`}>
        <polygon points="-11,-8 7,-8 13,0 7,8 -11,8" fill={cor} stroke="#FFFFFF" strokeWidth={1.2} />
        <circle cx={7} cy={0} r={1.6} fill="#FFFFFF" />
        <text x={-3} y={3.5} textAnchor="middle" fontSize={9} fontWeight={800} fill="#FFFFFF">
          %
        </text>
      </g>
    );
  }
  if (id === "teo") {
    const a = projetar(x + 1.85, y + 0.82, 1.08);
    return (
      <g>
        <polygon points={`${a.x - 8},${a.y - 2} ${a.x + 6},${a.y - 9} ${a.x + 6},${a.y + 7} ${a.x - 8},${a.y + 2}`} fill={cor} />
        <rect x={a.x - 12} y={a.y - 3} width={5} height={6} rx={1} fill={escurecer(cor, 0.3)} />
        {trabalhando && (
          <g stroke={cor} strokeWidth={1.6} fill="none" strokeLinecap="round">
            <path d={`M${a.x + 10},${a.y - 6} q4,6 0,12`} />
            <path d={`M${a.x + 14},${a.y - 9} q6,9 0,18`} opacity={0.6} />
          </g>
        )}
      </g>
    );
  }
  if (id === "lia") {
    const lente = projetar(x + 1.86, y + 0.95, 1.16);
    const haste = [projetar(x + 2.7, y - 0.25, 0), projetar(x + 2.7, y - 0.25, 1.9)];
    return (
      <g>
        <Caixa bloco={{ x: x + 1.72, y: y + 0.78, z: 1.0, w: 0.3, d: 0.36, h: 0.22 }} cores={ESCURO} />
        <circle cx={lente.x} cy={lente.y} r={4} fill="#231C35" stroke="#8C86AA" strokeWidth={1.2} />
        <line x1={haste[0].x} y1={haste[0].y} x2={haste[1].x} y2={haste[1].y} stroke="#4A4466" strokeWidth={2.4} />
        <Caixa bloco={{ x: x + 2.55, y: y - 0.45, z: 1.75, w: 0.32, d: 0.5, h: 0.42 }} cores={{ topo: "#FFFFFF", esquerda: "#F3F0FB", direita: "#DCD6EF" }} />
        <Caixa bloco={{ x: x + 2.55, y: y + 1.15, z: 0, w: 0.5, d: 0.5, h: 0.55 }} cores={{ topo: "#FFFFFF", esquerda: "#EDE9F8", direita: "#D6D0EA" }} />
        <Caixa bloco={{ x: x + 2.68, y: y + 1.28, z: 0.55, w: 0.24, d: 0.24, h: 0.3 }} cores={coresDe(cor)} />
      </g>
    );
  }
  if (id === "kubo") {
    const vaso = { topo: "#2BDDAE", esquerda: "#14C497", direita: "#12A983" };
    return (
      <g>
        <Caixa bloco={{ x: x + 2.1, y: y + 1.32, z: 1.0, w: 0.22, d: 0.22, h: 0.18 }} cores={{ topo: "#FFFFFF", esquerda: "#EDE9F8", direita: "#D6D0EA" }} />
        <Caixa bloco={{ x: x + 2.12, y: y + 1.34, z: 1.18, w: 0.18, d: 0.18, h: 0.22 }} cores={vaso} />
      </g>
    );
  }
  return null;
}

export function Mesa({
  id,
  x,
  y,
  cor,
  estado,
  paleta,
  pessoa,
}: {
  id: string;
  x: number;
  y: number;
  cor: string;
  estado: EstadoAgente;
  paleta: PaletaCena;
  pessoa: React.ReactNode;
}) {
  const fora = estado === "FORA_DO_PLANO";
  const acesa = estado === "TRABALHANDO" || estado === "ESPERANDO";
  const gerente = id === "kubo";
  const tampo = gerente ? { x: x + 1.05, y: y - 0.3, z: 0.92, w: 1.35, d: 1.95, h: 0.08 } : { x: x + 1.05, y: y - 0.05, z: 0.92, w: 1.25, d: 1.3, h: 0.08 };
  const pernas = [
    [tampo.x + 0.05, tampo.y + 0.05],
    [tampo.x + tampo.w - 0.12, tampo.y + 0.05],
    [tampo.x + 0.05, tampo.y + tampo.d - 0.12],
    [tampo.x + tampo.w - 0.12, tampo.y + tampo.d - 0.12],
  ];
  return (
    <g data-mesa={id} data-estado={estado}>
      <polygon points={pontos([[x - 0.45, y - 0.45, 0], [x + 2.55, y - 0.45, 0], [x + 2.55, y + 1.75, 0], [x - 0.45, y + 1.75, 0]])} fill={cor} opacity={fora ? 0.06 : 0.14} />
      {pessoa}
      <g style={fora ? { filter: "grayscale(0.6)", opacity: 0.72 } : undefined}>
      {pernas.map(([px, py]) => (
        <Caixa key={`${px}-${py}`} bloco={{ x: px, y: py, z: 0, w: 0.07, d: 0.07, h: 0.92 }} cores={{ topo: paleta.bordaEscura, esquerda: paleta.bordaEscura, direita: escurecer(paleta.bordaEscura, 0.1) }} />
      ))}
      <Caixa bloco={tampo} cores={{ topo: paleta.mesaTopo, esquerda: paleta.mesaLado, direita: paleta.bordaClara }} />
      <Caixa bloco={{ x: x + 1.1, y: y + 0.22, z: 1.0, w: 0.22, d: 0.56, h: 0.03 }} cores={METAL} />
      <Monitor id={id} x={x} y={y} cor={cor} acesa={acesa} deslocamento={gerente ? -0.3 : 0} />
      {gerente && <Monitor id="kubo-2" x={x} y={y} cor={cor} acesa={acesa} deslocamento={0.72} />}
      <Objetos id={id} x={x} y={y} cor={cor} trabalhando={estado === "TRABALHANDO"} />
      </g>
    </g>
  );
}
