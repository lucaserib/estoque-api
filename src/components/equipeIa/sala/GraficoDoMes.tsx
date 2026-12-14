"use client";

import type { DiaDoAgente } from "@/modules/equipeIa/paginaDoAgente";
import { useLargura } from "./useLargura";

function diaMes(dia: string): string {
  const [, mes, d] = dia.split("-");
  return `${d}/${mes}`;
}

export function GraficoDoMes({ serie, cor, rotulo }: { serie: DiaDoAgente[]; cor: string; rotulo: string }) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const temDado = serie.some((d) => d.feitos > 0);
  if (!temDado) return <p className="px-5 pb-5 pt-3 text-sm text-muted-foreground">Nenhum trabalho nos últimos 30 dias. Cada dia com trabalho vira uma barra aqui.</p>;
  const altura = 150;
  const base = altura - 6;
  const maior = Math.max(5, ...serie.map((d) => d.feitos));
  const passo = largura > 0 ? (largura - 36) / serie.length : 0;
  const larguraBarra = Math.max(3, passo * 0.62);
  const y = (feitos: number) => base - (feitos / maior) * (base - 14);
  const yFracao = (fracao: number) => base - fracao * (base - 14);
  const pontos = serie.map((d, i) => (d.semMudanca === null ? null : [i * passo + passo / 2, yFracao(d.semMudanca)] as const));
  const trechos: string[][] = [];
  pontos.forEach((p) => {
    if (!p) return void trechos.push([]);
    if (trechos.length === 0) trechos.push([]);
    trechos[trechos.length - 1].push(`${p[0]},${p[1]}`);
  });
  return (
    <div ref={ref} data-grafico="mes" className="min-w-0 px-4 pb-4 pt-3">
      {largura > 0 && (
        <svg viewBox={`0 0 ${largura} ${altura + 22}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={`${rotulo} por dia nos últimos 30 dias. ${serie.filter((d) => d.feitos > 0).map((d) => `${diaMes(d.dia)}: ${d.feitos}`).join("; ")}.`} className="block">
          <line x1={0} x2={largura - 36} y1={base} y2={base} stroke="hsl(var(--border))" />
          <text x={largura - 2} y={yFracao(1) + 4} fontSize={11} fill="hsl(var(--muted-foreground))" textAnchor="end">
            100%
          </text>
          <text x={largura - 2} y={yFracao(0.5) + 4} fontSize={11} fill="hsl(var(--muted-foreground))" textAnchor="end">
            50%
          </text>
          {serie.map((d, i) => (
            <rect key={d.dia} x={i * passo + (passo - larguraBarra) / 2} y={y(d.feitos)} width={larguraBarra} height={base - y(d.feitos)} rx={2} fill={cor} fillOpacity={0.55}>
              <title>{`${diaMes(d.dia)}: ${d.feitos} ${rotulo.toLowerCase()}${d.semMudanca === null ? "" : `, ${Math.round(d.semMudanca * 100)}% aprovadas sem mudança`}`}</title>
            </rect>
          ))}
          {trechos
            .filter((t) => t.length > 1)
            .map((t, i) => (
              <polyline key={i} points={t.join(" ")} fill="none" stroke="hsl(var(--foreground))" strokeWidth={2} strokeLinejoin="round" />
            ))}
          {pontos.map((p, i) => p && <circle key={i} cx={p[0]} cy={p[1]} r={2.5} fill="hsl(var(--foreground))" />)}
          {[0, 10, 20, 29].map((i) => (
            <text key={i} x={i === 0 ? 0 : i === 29 ? serie.length * passo : i * passo + passo / 2} y={altura + 14} fontSize={11} fill="hsl(var(--muted-foreground))" textAnchor={i === 0 ? "start" : i === 29 ? "end" : "middle"} className="tabular-nums">
              {i === 29 ? "hoje" : diaMes(serie[i].dia)}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
