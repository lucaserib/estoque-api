"use client";

import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "../EstadoDoAgente";
import { Caixa } from "./Caixa";
import { Mesa } from "./Mesa";
import { corDoUniforme, escurecer, letreiroComContraste, paletaDaCena, type PaletaCena } from "./paleta";
import { Pessoa } from "./Pessoa";
import { ALTURA_CENA, LARGURA_CENA, PISO, pontos, porcentagemNaCena, projetar } from "./projetar";

export type EstadoNaCena = EstadoAgente;

export interface AgenteDaCena {
  id: string;
  nome: string;
  cor: string;
  corEscura: string;
  estado: EstadoNaCena;
  detalhe?: string | null;
}

export interface PropsCena {
  agentes: AgenteDaCena[];
  ambiente: string;
  corLoja: string | null;
  loja: { nome: string | null; logoUrl: string | null };
  semCredito?: boolean;
  selecionado?: string | null;
  aoEscolher?: (id: string) => void;
  semanas?: number[];
  agoraHora?: number | null;
}

export const POSICOES: Record<string, { x: number; y: number }> = {
  kubo: { x: 7, y: 4.4 },
  nina: { x: 2.8, y: 1.1 },
  duda: { x: 8.6, y: 1.6 },
  caio: { x: 1.2, y: 5.2 },
  teo: { x: 4.2, y: 6.6 },
  lia: { x: 10.7, y: 4.6 },
  beto: { x: 8.6, y: 6.8 },
};

const PAREDE = (x: number, z: number) => projetar(x, 0, z);
const MATRIZ_DIREITA = (x: number, z: number) => {
  const o = PAREDE(x, z);
  return `matrix(35.5 20.5 0 41 ${o.x} ${o.y})`;
};

function minutosCurtos(minutos: number): string {
  if (minutos < 60) return `${Math.round(minutos)} min`;
  const h = Math.floor(minutos / 60);
  const m = Math.round(minutos % 60);
  return m ? `${h} h ${m} min` : `${h} h`;
}

function Piso({ paleta }: { paleta: PaletaCena }) {
  const linhas = [];
  for (let i = 1; i < PISO.largura; i++) {
    const a = projetar(i, 0);
    const b = projetar(i, PISO.profundidade);
    linhas.push(<line key={`x${i}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={paleta.linha} strokeWidth={1} />);
  }
  for (let j = 1; j < PISO.profundidade; j++) {
    const a = projetar(0, j);
    const b = projetar(PISO.largura, j);
    linhas.push(<line key={`y${j}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={paleta.linha} strokeWidth={1} />);
  }
  return (
    <g>
      <polygon points={pontos([[0, PISO.profundidade, 0], [PISO.largura, PISO.profundidade, 0], [PISO.largura, PISO.profundidade, -0.3], [0, PISO.profundidade, -0.3]])} fill={paleta.bordaClara} />
      <polygon points={pontos([[PISO.largura, 0, 0], [PISO.largura, PISO.profundidade, 0], [PISO.largura, PISO.profundidade, -0.3], [PISO.largura, 0, -0.3]])} fill={paleta.bordaEscura} />
      <polygon points={pontos([[0, 0, 0], [PISO.largura, 0, 0], [PISO.largura, PISO.profundidade, 0], [0, PISO.profundidade, 0]])} fill={paleta.piso} />
      {linhas}
    </g>
  );
}

function Paredes({ paleta, semCredito }: { paleta: PaletaCena; semCredito: boolean }) {
  const luz = projetar(13.2, 0, 3.55);
  return (
    <g>
      <defs>
        <linearGradient id="eq-ceu" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9FD8FF" />
          <stop offset="1" stopColor={paleta.janela} />
        </linearGradient>
      </defs>
      <polygon points={pontos([[0, 0, 0], [0, PISO.profundidade, 0], [0, PISO.profundidade, 4], [0, 0, 4]])} fill={paleta.paredeEsquerda} />
      <polygon points={pontos([[0, 0, 0], [PISO.largura, 0, 0], [PISO.largura, 0, 4], [0, 0, 4]])} fill={paleta.paredeDireita} />
      <polygon points={pontos([[0, 0, 0.45], [0, PISO.profundidade, 0.45], [0, PISO.profundidade, 0], [0, 0, 0]])} fill={escurecer(paleta.paredeEsquerda, 0.06)} />
      <polygon points={pontos([[0, 0, 0.45], [PISO.largura, 0, 0.45], [PISO.largura, 0, 0], [0, 0, 0]])} fill={escurecer(paleta.paredeDireita, 0.06)} />
      {[1, 3.6, 6.2].map((y) => (
        <g key={y}>
          <polygon points={pontos([[0, y - 0.08, 1.22], [0, y + 1.98, 1.22], [0, y + 1.98, 3.48], [0, y - 0.08, 3.48]])} fill="#FFFFFF" opacity={0.85} />
          <polygon points={pontos([[0, y, 1.3], [0, y + 1.9, 1.3], [0, y + 1.9, 3.4], [0, y, 3.4]])} fill="url(#eq-ceu)" />
          <line x1={projetar(0, y + 0.95, 1.3).x} y1={projetar(0, y + 0.95, 1.3).y} x2={projetar(0, y + 0.95, 3.4).x} y2={projetar(0, y + 0.95, 3.4).y} stroke="#FFFFFF" strokeWidth={2} opacity={0.85} />
        </g>
      ))}
      {semCredito && (
        <g className="eq-luz-pausa">
          <circle cx={luz.x} cy={luz.y} r={11} fill="#F5A524" />
          <rect x={luz.x - 4} y={luz.y - 5} width={3} height={10} fill="#16132B" />
          <rect x={luz.x + 1} y={luz.y - 5} width={3} height={10} fill="#16132B" />
        </g>
      )}
    </g>
  );
}

function PainelDaMarca({ cor }: { cor: string }) {
  const ripas = Array.from({ length: 23 }, (_, i) => 5.0 + i * 0.25);
  return (
    <g aria-hidden>
      <polygon points={pontos([[4.85, 0, 0.45], [10.95, 0, 0.45], [10.95, 0, 4], [4.85, 0, 4]])} fill={cor} opacity={0.12} />
      {ripas.map((x) => {
        const a = projetar(x, 0, 0.45);
        const b = projetar(x, 0, 4);
        return <line key={x} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={cor} strokeOpacity={0.16} strokeWidth={1.2} />;
      })}
    </g>
  );
}

function Letreiro({ paleta, loja, cor }: { paleta: PaletaCena; loja: PropsCena["loja"]; cor: string }) {
  const nome = (loja.nome ?? "Sua loja").trim() || "Sua loja";
  const inicial = nome.charAt(0).toUpperCase();
  const placa = letreiroComContraste(cor);
  return (
    <g transform={MATRIZ_DIREITA(5.4, 3.85)} aria-label={`Letreiro da loja ${nome}`}>
      <rect x={-0.08} y={-0.08} width={5.16} height={1.36} rx={0.14} fill={placa.fundo} opacity={0.18} />
      <rect x={0} y={0} width={5} height={1.2} rx={0.1} fill={placa.fundo} />
      <rect x={0} y={1.08} width={5} height={0.12} rx={0.04} fill={escurecer(placa.fundo, 0.25)} />
      {loja.logoUrl ? (
        <>
          <rect x={0.14} y={0.13} width={0.94} height={0.94} rx={0.14} fill="#FFFFFF" />
          <image href={loja.logoUrl} x={0.19} y={0.18} width={0.84} height={0.84} preserveAspectRatio="xMidYMid meet" />
        </>
      ) : (
        <>
          <circle cx={0.6} cy={0.6} r={0.44} fill="#FFFFFF" />
          <text x={0.6} y={0.78} textAnchor="middle" fontSize={0.5} fontWeight={800} fill={placa.fundo} fontFamily="inherit">
            {inicial}
          </text>
        </>
      )}
      <text x={1.3} y={0.66} fontSize={0.42} fontWeight={800} fill={placa.texto} fontFamily="inherit">
        {nome.length > 18 ? `${nome.slice(0, 17)}…` : nome}
      </text>
      <text x={1.31} y={0.95} fontSize={0.2} fontWeight={600} fill={placa.texto} opacity={0.82} fontFamily="inherit">
        Equipe de IA da loja
      </text>
      <rect x={0} y={0} width={5} height={1.2} rx={0.1} fill="none" stroke={paleta.letreiroTexto === "#FFFFFF" ? "#FFFFFF" : "#000000"} strokeOpacity={0.08} strokeWidth={0.02} />
    </g>
  );
}

function Televisao({ semanas, cor }: { semanas: number[]; cor: string }) {
  const maior = Math.max(1, ...semanas);
  const atual = semanas.at(-1) ?? 0;
  return (
    <g transform={MATRIZ_DIREITA(0.9, 3.3)} aria-label="Trabalho poupado por semana">
      <rect x={0} y={0} width={3.4} height={1.95} rx={0.08} fill="#1B1730" />
      <rect x={0.1} y={0.1} width={3.2} height={1.75} rx={0.05} fill="#241E40" />
      <text x={0.24} y={0.36} fontSize={0.15} fontWeight={600} fill="#B9B3D3" fontFamily="inherit">
        Trabalho poupado na semana
      </text>
      <text x={0.24} y={0.64} fontSize={0.24} fontWeight={800} fill="#FFFFFF" fontFamily="inherit">
        {semanas.some((m) => m > 0) ? minutosCurtos(atual) : "Começa na 1ª resposta"}
      </text>
      {semanas.map((minutos, i) => {
        const h = minutos <= 0 ? 0.03 : Math.max(0.06, (minutos / maior) * 0.88);
        return <rect key={i} data-barra={i} x={0.28 + i * 0.36} y={1.7 - h} width={0.24} height={h} rx={0.03} fill={cor} opacity={i === semanas.length - 1 ? 1 : 0.55} />;
      })}
      <rect x={1.55} y={1.95} width={0.3} height={0.35} fill="#1B1730" />
    </g>
  );
}

function Relogio({ agoraHora }: { agoraHora: number }) {
  const minutos = (agoraHora % 1) * 60;
  const anguloHora = ((agoraHora % 12) / 12) * 2 * Math.PI;
  const anguloMinuto = (minutos / 60) * 2 * Math.PI;
  const ponteiro = (angulo: number, tamanho: number) => ({ x2: Math.sin(angulo) * tamanho, y2: -Math.cos(angulo) * tamanho });
  return (
    <g transform={MATRIZ_DIREITA(12.1, 3.0)} aria-hidden>
      <circle r={0.42} fill="#FFFFFF" stroke="#4A4466" strokeWidth={0.06} />
      {[0, 3, 6, 9].map((h) => {
        const a = (h / 12) * 2 * Math.PI;
        return <circle key={h} cx={Math.sin(a) * 0.32} cy={-Math.cos(a) * 0.32} r={0.03} fill="#4A4466" />;
      })}
      <line x1={0} y1={0} {...ponteiro(anguloHora, 0.2)} stroke="#231C35" strokeWidth={0.06} strokeLinecap="round" />
      <line x1={0} y1={0} {...ponteiro(anguloMinuto, 0.3)} stroke="#231C35" strokeWidth={0.04} strokeLinecap="round" />
    </g>
  );
}

function Plantas() {
  const vaso = { topo: "#F3F0FB", esquerda: "#E3DEF4", direita: "#CFC8E8" };
  const folha = { topo: "#2BDDAE", esquerda: "#14C497", direita: "#12A983" };
  return (
    <g>
      {[
        [0.3, 0.3, 1],
        [13.2, 0.3, 1.2],
        [0.35, 8.2, 0.9],
        [13.25, 8.25, 1],
      ].map(([x, y, a]) => (
        <g key={`${x}-${y}`}>
          <Caixa bloco={{ x, y, z: 0, w: 0.5, d: 0.5, h: 0.42 }} cores={vaso} />
          <Caixa bloco={{ x: x + 0.05, y: y + 0.05, z: 0.42, w: 0.4, d: 0.4, h: 0.42 * a }} cores={folha} />
          <Caixa bloco={{ x: x + 0.12, y: y + 0.12, z: 0.42 + 0.42 * a, w: 0.26, d: 0.26, h: 0.34 * a }} cores={folha} />
        </g>
      ))}
    </g>
  );
}

export function Cena({ agentes, ambiente, corLoja, loja, semCredito = false, selecionado = null, aoEscolher, semanas = [], agoraHora = null }: PropsCena) {
  const paleta = paletaDaCena(ambiente, corLoja);
  const uniforme = corDoUniforme(corLoja);
  const nome = (loja.nome ?? "Sua loja").trim() || "Sua loja";
  const inicial = nome.charAt(0).toUpperCase();
  const porProfundidade = [...agentes].filter((a) => POSICOES[a.id]).sort((a, b) => POSICOES[a.id].x + POSICOES[a.id].y - (POSICOES[b.id].x + POSICOES[b.id].y));
  const kubo = POSICOES.kubo;
  const centroTapete = projetar(kubo.x + 1.1, kubo.y + 0.75);
  const descricao = `Escritório da equipe de IA da loja ${nome}: ${agentes.map((a) => `${a.nome}, ${TEXTO_DO_ESTADO[a.estado]}`).join("; ")}.`;

  return (
    <div className="relative w-full" style={{ aspectRatio: `${LARGURA_CENA} / ${ALTURA_CENA}` }}>
      <svg viewBox={`0 0 ${LARGURA_CENA} ${ALTURA_CENA}`} role="img" aria-label={descricao} className="absolute inset-0 h-full w-full">
        <Paredes paleta={paleta} semCredito={semCredito} />
        <PainelDaMarca cor={uniforme} />
        <Televisao semanas={semanas} cor={uniforme} />
        <Letreiro paleta={paleta} loja={loja} cor={uniforme} />
        {agoraHora !== null && <Relogio agoraHora={agoraHora} />}
        <Piso paleta={paleta} />
        <ellipse cx={centroTapete.x} cy={centroTapete.y} rx={128} ry={72} fill={paleta.tapete} />
        <ellipse cx={centroTapete.x} cy={centroTapete.y} rx={112} ry={63} fill="none" stroke={uniforme} strokeOpacity={0.5} strokeWidth={2} strokeDasharray="5 6" />
        <Plantas />
        {porProfundidade.map((a) => {
          const p = POSICOES[a.id];
          return (
            <Mesa
              key={a.id}
              id={a.id}
              x={p.x}
              y={p.y}
              cor={a.cor}
              estado={a.estado}
              paleta={paleta}
              pessoa={<Pessoa id={a.id} x={p.x} y={p.y} uniforme={uniforme} destaque={a.cor} estado={a.estado} logoUrl={loja.logoUrl} inicial={inicial} />}
            />
          );
        })}
      </svg>

      {porProfundidade.map((agente) => {
        const posicao = POSICOES[agente.id];
        const ponto = porcentagemNaCena(projetar(posicao.x + 0.37, posicao.y + 0.48, 2.05));
        const rotulo = `${agente.nome}, ${TEXTO_DO_ESTADO[agente.estado]}`;
        const ativo = selecionado === agente.id;
        const fora = agente.estado === "FORA_DO_PLANO";
        const classe = `flex max-w-[150px] flex-col items-start rounded-lg border px-2 py-0.5 text-left shadow-sm transition-colors ${
          ativo ? "border-primary bg-primary text-primary-foreground" : fora ? "border-border/60 bg-card/80 text-muted-foreground hover:border-primary/50" : "border-border/80 bg-card/95 text-foreground hover:border-primary/50"
        }`;
        const conteudo = (
          <>
            <span className="flex items-center gap-1 whitespace-nowrap text-[11px] font-semibold leading-5">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: agente.cor }} />
              {agente.nome}
              <FormaDoEstado estado={agente.estado} />
            </span>
            {agente.detalhe && !fora && <span className={`hidden max-w-[136px] truncate pb-0.5 text-[10.5px] leading-tight 2xl:block ${ativo ? "text-primary-foreground/85" : "text-muted-foreground"}`}>{agente.detalhe}</span>}
          </>
        );
        return (
          <span key={agente.id} className="absolute -translate-x-1/2 -translate-y-full" style={{ left: `${ponto.left}%`, top: `${ponto.top}%` }}>
            {aoEscolher ? (
              <button
                type="button"
                aria-label={rotulo}
                title={rotulo}
                aria-pressed={ativo}
                onClick={() => aoEscolher(agente.id)}
                className={`${classe} min-h-[32px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary`}
              >
                {conteudo}
              </button>
            ) : (
              <span aria-label={rotulo} title={rotulo} className={classe}>
                {conteudo}
              </span>
            )}
          </span>
        );
      })}
    </div>
  );
}
