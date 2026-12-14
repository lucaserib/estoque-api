import { useId } from "react";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { Caixa, type CoresCaixa } from "./Caixa";
import { clarear, corDoTextoSobre, escurecer } from "./paleta";
import { projetar, type Ponto } from "./projetar";

export type EstiloCabelo = "curto" | "longo" | "coque" | "raspado";

export interface Aparencia {
  pele: string;
  cabelo: string;
  estilo: EstiloCabelo;
  acessorio: "gerente" | "fone" | null;
}

export const APARENCIAS: Record<string, Aparencia> = {
  kubo: { pele: "#E8B48A", cabelo: "#2B2238", estilo: "curto", acessorio: "gerente" },
  nina: { pele: "#C98E6B", cabelo: "#3A2418", estilo: "longo", acessorio: "fone" },
  caio: { pele: "#8D5A3B", cabelo: "#1E1A1A", estilo: "raspado", acessorio: null },
  duda: { pele: "#F1C7A5", cabelo: "#B5562E", estilo: "coque", acessorio: null },
  teo: { pele: "#D9A27E", cabelo: "#5A3A22", estilo: "curto", acessorio: null },
  lia: { pele: "#F3D2B8", cabelo: "#D9A848", estilo: "longo", acessorio: null },
  beto: { pele: "#A86F4C", cabelo: "#2A2A2A", estilo: "curto", acessorio: null },
};

const CALCA = "#2E2A4A";
const CADEIRA = { topo: "#55507A", esquerda: "#3F3A61", direita: "#2F2B4B" };

export function coresDe(cor: string, luz = 0.28, sombra = 0.2): CoresCaixa {
  return { topo: clarear(cor, luz), esquerda: cor, direita: escurecer(cor, sombra) };
}

function naFrente(x0: number, yFrente: number, z0: number, w: number, h: number, u: number, v: number): Ponto {
  return projetar(x0 + u * w, yFrente, z0 + v * h);
}

export function Pessoa({
  id,
  x,
  y,
  uniforme,
  destaque,
  estado,
  logoUrl,
  inicial,
}: {
  id: string;
  x: number;
  y: number;
  uniforme: string;
  destaque: string;
  estado: EstadoAgente;
  logoUrl: string | null;
  inicial: string;
}) {
  const recorte = useId().replace(/:/g, "");
  const aparencia = APARENCIAS[id] ?? APARENCIAS.kubo;
  const fora = estado === "FORA_DO_PLANO";
  const parado = estado === "DESLIGADO" || estado === "PAUSADO" || fora;
  const trabalhando = estado === "TRABALHANDO";
  const roupa = coresDe(uniforme);
  const pele = coresDe(aparencia.pele, 0.15, 0.14);
  const cabelo = coresDe(aparencia.cabelo, 0.18, 0.2);
  const calca = coresDe(CALCA, 0.18, 0.2);

  const torso = { x: x + 0.12, y: y + 0.2, z: 0.47, w: 0.5, d: 0.56, h: 0.72 };
  const cabeca = { x: x + 0.14, y: y + 0.24, z: 1.19, w: 0.46, d: 0.48, h: 0.46 };
  const frenteCabeca = cabeca.y + cabeca.d;
  const olhoE = naFrente(cabeca.x, frenteCabeca, cabeca.z, cabeca.w, cabeca.h, 0.32, 0.56);
  const olhoD = naFrente(cabeca.x, frenteCabeca, cabeca.z, cabeca.w, cabeca.h, 0.72, 0.56);
  const bocaA = naFrente(cabeca.x, frenteCabeca, cabeca.z, cabeca.w, cabeca.h, 0.38, 0.3);
  const bocaB = naFrente(cabeca.x, frenteCabeca, cabeca.z, cabeca.w, cabeca.h, 0.68, 0.3);
  const bocaMeio = naFrente(cabeca.x, frenteCabeca, cabeca.z, cabeca.w, cabeca.h, 0.53, 0.2);
  const frenteTorso = torso.y + torso.d;
  const cracha = naFrente(torso.x, frenteTorso, torso.z, torso.w, torso.h, 0.7, 0.7);
  const golaA = naFrente(torso.x, frenteTorso, torso.z, torso.w, torso.h, 0.15, 1);
  const golaMeio = naFrente(torso.x, frenteTorso, torso.z, torso.w, torso.h, 0.45, 0.72);
  const golaB = naFrente(torso.x, frenteTorso, torso.z, torso.w, torso.h, 0.75, 1);
  const topoCabeca = projetar(cabeca.x + cabeca.w / 2, cabeca.y + cabeca.d / 2, cabeca.z + cabeca.h + 0.15);
  const corCracha = logoUrl ? "#FFFFFF" : clarear(uniforme, 0.85);

  const bracos = trabalhando
    ? [
        { x: x + 0.55, y: y + 0.12, z: 0.93, w: 0.55, d: 0.14, h: 0.14 },
        { x: x + 0.55, y: y + 0.66, z: 0.93, w: 0.55, d: 0.14, h: 0.14 },
      ]
    : [
        { x: x + 0.28, y: y + 0.06, z: 0.6, w: 0.16, d: 0.14, h: 0.52 },
        { x: x + 0.28, y: y + 0.76, z: 0.6, w: 0.16, d: 0.14, h: 0.52 },
      ];
  const maos = trabalhando
    ? [
        { x: x + 1.08, y: y + 0.12, z: 0.94, w: 0.12, d: 0.14, h: 0.1 },
        { x: x + 1.08, y: y + 0.66, z: 0.94, w: 0.12, d: 0.14, h: 0.1 },
      ]
    : [];

  return (
    <g
      data-pessoa={id}
      data-uniforme={uniforme}
      data-estado={estado}
      className={trabalhando ? "eq-trabalhando" : undefined}
      style={fora ? { filter: "grayscale(0.45)", opacity: 0.78 } : parado ? { filter: "grayscale(0.85)", opacity: 0.75 } : undefined}
    >
      <Caixa bloco={{ x: x + 0.35, y: y + 0.45, z: 0, w: 0.1, d: 0.1, h: 0.35 }} cores={CADEIRA} />
      <Caixa bloco={{ x, y: y + 0.1, z: 0.35, w: 0.8, d: 0.8, h: 0.12 }} cores={CADEIRA} />
      <Caixa bloco={{ x: x - 0.04, y: y + 0.12, z: 0.47, w: 0.12, d: 0.76, h: 0.78 }} cores={CADEIRA} />
      <Caixa bloco={{ x: x + 0.3, y: y + 0.24, z: 0.47, w: 0.62, d: 0.48, h: 0.18 }} cores={calca} />
      {aparencia.estilo === "longo" && <Caixa bloco={{ x: cabeca.x - 0.04, y: cabeca.y - 0.02, z: 0.98, w: 0.1, d: cabeca.d + 0.04, h: 0.7 }} cores={cabelo} />}
      <Caixa bloco={bracos[0]} cores={roupa} />
      <Caixa bloco={torso} cores={roupa} />
      <polygon points={`${golaA.x},${golaA.y} ${golaMeio.x},${golaMeio.y} ${golaB.x},${golaB.y}`} fill={aparencia.acessorio === "gerente" ? "#FFFFFF" : clarear(uniforme, 0.35)} />
      {aparencia.acessorio === "gerente" ? (
        <polygon
          points={`${golaMeio.x - 2.5},${golaMeio.y} ${golaMeio.x + 2.5},${golaMeio.y} ${golaMeio.x + 3.5},${golaMeio.y + 16} ${golaMeio.x},${golaMeio.y + 20} ${golaMeio.x - 3.5},${golaMeio.y + 16}`}
          fill={destaque}
        />
      ) : (
        <line x1={golaMeio.x} y1={golaMeio.y} x2={cracha.x} y2={cracha.y - 4} stroke={destaque} strokeWidth={2} strokeLinecap="round" />
      )}
      <defs>
        <clipPath id={`cracha-${recorte}`}>
          <circle cx={cracha.x} cy={cracha.y} r={4.6} />
        </clipPath>
      </defs>
      <circle cx={cracha.x} cy={cracha.y} r={5.4} fill={corCracha} stroke={escurecer(uniforme, 0.25)} strokeWidth={0.8} />
      {logoUrl ? (
        <image href={logoUrl} x={cracha.x - 4.6} y={cracha.y - 4.6} width={9.2} height={9.2} preserveAspectRatio="xMidYMid meet" clipPath={`url(#cracha-${recorte})`} />
      ) : (
        <text x={cracha.x} y={cracha.y + 2.6} textAnchor="middle" fontSize={7} fontWeight={800} fill={corDoTextoSobre(corCracha)}>
          {inicial}
        </text>
      )}
      <Caixa bloco={bracos[1]} cores={roupa} />
      {maos.map((m) => (
        <Caixa key={m.y} bloco={m} cores={pele} />
      ))}
      {aparencia.estilo !== "raspado" && <Caixa bloco={{ x: cabeca.x - 0.04, y: cabeca.y - 0.02, z: cabeca.z + 0.12, w: 0.08, d: cabeca.d + 0.04, h: cabeca.h }} cores={cabelo} />}
      <Caixa bloco={cabeca} cores={pele} />
      <Caixa bloco={{ x: cabeca.x - 0.02, y: cabeca.y - 0.02, z: cabeca.z + cabeca.h, w: cabeca.w + 0.04, d: cabeca.d + 0.04, h: aparencia.estilo === "raspado" ? 0.04 : 0.11 }} cores={cabelo} />
      {aparencia.estilo === "coque" && <Caixa bloco={{ x: cabeca.x + 0.02, y: cabeca.y + 0.14, z: cabeca.z + cabeca.h + 0.1, w: 0.2, d: 0.2, h: 0.16 }} cores={cabelo} />}
      {parado ? (
        <>
          <line x1={olhoE.x - 3.5} y1={olhoE.y + 0.5} x2={olhoE.x + 3.5} y2={olhoE.y + 2} stroke="#3B3552" strokeWidth={1.6} strokeLinecap="round" />
          <line x1={olhoD.x - 3.5} y1={olhoD.y + 0.5} x2={olhoD.x + 3.5} y2={olhoD.y + 2} stroke="#3B3552" strokeWidth={1.6} strokeLinecap="round" />
        </>
      ) : (
        <>
          <ellipse className="eq-olho" cx={olhoE.x} cy={olhoE.y} rx={1.8} ry={2.4} fill="#231C35" />
          <ellipse className="eq-olho" cx={olhoD.x} cy={olhoD.y} rx={1.8} ry={2.4} fill="#231C35" />
          <path d={`M${bocaA.x},${bocaA.y} Q${bocaMeio.x},${bocaMeio.y + 3} ${bocaB.x},${bocaB.y}`} fill="none" stroke="#7A3B2E" strokeWidth={1.6} strokeLinecap="round" />
        </>
      )}
      {aparencia.acessorio === "fone" && !parado && (
        <>
          <path d={`M${topoCabeca.x - 15},${topoCabeca.y + 16} Q${topoCabeca.x},${topoCabeca.y - 16} ${topoCabeca.x + 15},${topoCabeca.y + 16}`} fill="none" stroke="#231C35" strokeWidth={3} strokeLinecap="round" />
          <circle cx={olhoE.x - 7} cy={olhoE.y + 4} r={3.4} fill="#231C35" />
          <path d={`M${olhoE.x - 7},${olhoE.y + 6} Q${olhoE.x - 6},${bocaA.y + 6} ${bocaA.x - 1},${bocaA.y + 2}`} fill="none" stroke="#231C35" strokeWidth={1.4} />
        </>
      )}
      {estado === "ESPERANDO" && (
        <g transform={`translate(${topoCabeca.x + 22},${topoCabeca.y + 4})`}>
          <circle r={10} fill="#F5A524" stroke="#FFFFFF" strokeWidth={2} />
          <text y={4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#16132B">
            !
          </text>
        </g>
      )}
      {estado === "ERRO" && (
        <g transform={`translate(${topoCabeca.x + 22},${topoCabeca.y + 4})`}>
          <polygon points="0,-11 11,8 -11,8" fill="#D93A5B" stroke="#FFFFFF" strokeWidth={2} strokeLinejoin="round" />
          <text y={6} textAnchor="middle" fontSize={10} fontWeight={800} fill="#FFFFFF">
            !
          </text>
        </g>
      )}
    </g>
  );
}
