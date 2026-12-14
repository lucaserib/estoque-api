"use client";

import type { PainelDaEquipe } from "@/modules/equipeIa/painel";
import { useLargura } from "./useLargura";

interface Raia {
  id: string;
  nome: string;
  cor: string;
}

export function horaRotulo(hora: number): string {
  const horas = Math.floor(hora);
  const minutos = Math.round((hora - horas) * 60);
  return `${horas}h${String(minutos).padStart(2, "0")}`;
}

function faixasDeSilencio(
  silencio: PainelDaEquipe["silencio"],
): Array<[number, number]> {
  if (!silencio) return [];
  const inicio = silencio.inicioMin / 60;
  const fim = silencio.fimMin / 60;
  if (inicio === fim) return [];
  return inicio < fim
    ? [[inicio, fim]]
    : [
        [inicio, 24],
        [0, fim],
      ];
}

export function DiaDaLoja({ painel, raias }: { painel: PainelDaEquipe; raias: Raia[] }) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const estreito = largura < 520;
  const alturaRaia = estreito ? 36 : 42;
  const topo = 30;
  const esquerda = estreito ? 52 : 68;
  const direita = 12;
  const altura = topo + raias.length * alturaRaia + 28;
  const x = (hora: number) =>
    esquerda + (hora / 24) * (largura - esquerda - direita);
  const raio = estreito ? 4.5 : 5.5;
  const passoHoras = estreito ? 6 : 3;
  const silencios = faixasDeSilencio(painel.silencio);
  const descricao = raias
    .map((raia) => {
      const feitos = painel.pontos.filter(
        (p) => p.agente === raia.id && !p.esperando,
      ).length;
      const esperando = painel.pontos.filter(
        (p) => p.agente === raia.id && p.esperando,
      ).length;
      return `${raia.nome}: ${feitos} ${feitos === 1 ? "trabalho feito" : "trabalhos feitos"}${esperando ? `, ${esperando} esperando você` : ""}`;
    })
    .join("; ");
  const total = painel.totais.feitos + painel.totais.esperando;

  return (
    <section
      aria-labelledby="titulo-dia"
      className="min-w-0 overflow-hidden rounded-card border border-border/80 bg-card pb-3 shadow-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 px-5 pt-4">
        <h2
          id="titulo-dia"
          className="font-display text-base font-semibold text-foreground"
        >
          O dia da loja
        </h2>
        <p className="text-[13px] tabular-nums text-muted-foreground">
          {total === 0
            ? "Nenhum trabalho ainda hoje"
            : `${painel.totais.feitos} ${painel.totais.feitos === 1 ? "trabalho feito" : "trabalhos feitos"} até agora${painel.totais.esperando ? `, ${painel.totais.esperando} com você` : ""}`}
        </p>
      </div>
      {total === 0 ? (
        <p className="px-5 pt-3 text-sm text-muted-foreground">
          Cada pergunta respondida vira um ponto na linha do agente, na hora em
          que aconteceu. O que estiver esperando você aparece como um anel.
        </p>
      ) : (
        <>
          <div ref={ref} data-grafico="dia" className="min-w-0 px-2 pt-2">
            {largura > 0 && (
              <svg
                viewBox={`0 0 ${largura} ${altura}`}
                style={{ width: "100%", height: "auto" }}
                role="img"
                aria-label={`Trabalhos de cada agente ao longo de hoje. ${descricao}.`}
                className="block"
              >
                {silencios.map(([de, ate]) => (
                  <rect
                    key={de}
                    x={x(de)}
                    y={topo - 8}
                    width={x(ate) - x(de)}
                    height={raias.length * alturaRaia + 8}
                    rx={6}
                    fill="hsl(var(--primary) / 0.07)"
                  />
                ))}
                {Array.from(
                  { length: 24 / passoHoras + 1 },
                  (_, i) => i * passoHoras,
                ).map((hora) => (
                  <text
                    key={hora}
                    x={x(hora)}
                    y={topo + raias.length * alturaRaia + 18}
                    fontSize={12}
                    fill="hsl(var(--muted-foreground))"
                    textAnchor="middle"
                    className="tabular-nums"
                  >
                    {hora}h
                  </text>
                ))}
                {raias.map((raia, indice) => {
                  const y = topo + indice * alturaRaia + alturaRaia / 2;
                  const pontos = painel.pontos.filter(
                    (p) => p.agente === raia.id,
                  );
                  return (
                    <g key={raia.id}>
                      <text
                        x={8}
                        y={y + 4}
                        fontSize={13}
                        fontWeight={600}
                        fill="hsl(var(--foreground) / 0.8)"
                      >
                        {raia.nome}
                      </text>
                      <line
                        x1={x(0)}
                        x2={x(24)}
                        y1={y}
                        y2={y}
                        stroke="hsl(var(--border))"
                      />
                      {pontos
                        .filter((p) => !p.esperando)
                        .map((p, i) => (
                          <circle
                            key={`f${i}`}
                            cx={x(p.hora)}
                            cy={y}
                            r={raio}
                            fill={raia.cor}
                            fillOpacity={0.85}
                          >
                            <title>{`${raia.nome}, feito às ${horaRotulo(p.hora)}`}</title>
                          </circle>
                        ))}
                      {pontos
                        .filter((p) => p.esperando)
                        .map((p, i) => (
                          <circle
                            key={`e${i}`}
                            cx={x(p.hora)}
                            cy={y}
                            r={raio + 0.5}
                            fill="hsl(var(--card))"
                            stroke={raia.cor}
                            strokeWidth={2.5}
                          >
                            <title>{`${raia.nome}, esperando você desde ${horaRotulo(p.hora)}`}</title>
                          </circle>
                        ))}
                    </g>
                  );
                })}
                <line
                  x1={x(painel.agoraHora)}
                  x2={x(painel.agoraHora)}
                  y1={topo - 12}
                  y2={topo + raias.length * alturaRaia}
                  stroke="hsl(var(--foreground))"
                  strokeWidth={1.5}
                />
                <circle
                  cx={x(painel.agoraHora)}
                  cy={topo - 12}
                  r={3.5}
                  fill="hsl(var(--foreground))"
                  className="eq-agora"
                />
                <text
                  x={x(painel.agoraHora) + (painel.agoraHora > 19 ? -8 : 8)}
                  y={topo - 8}
                  fontSize={12}
                  fontWeight={600}
                  fill="hsl(var(--foreground))"
                  textAnchor={painel.agoraHora > 19 ? "end" : "start"}
                  className="tabular-nums"
                >
                  agora, {horaRotulo(painel.agoraHora)}
                </text>
              </svg>
            )}
          </div>
          <ul
            className="flex flex-wrap gap-x-5 gap-y-1 px-5 pt-1 text-[12.5px] text-muted-foreground"
            aria-label="Legenda"
          >
            {painel.silencio && (
              <li className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="inline-block h-2.5 w-[18px] rounded-[3px] bg-primary/10"
                />
                Horário de silêncio (
                {horaRotulo(painel.silencio.inicioMin / 60).replace("h00", "h")}{" "}
                às {horaRotulo(painel.silencio.fimMin / 60).replace("h00", "h")}
                )
              </li>
            )}
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-full bg-muted-foreground"
              />
              trabalho feito
            </li>
            <li className="flex items-center gap-1.5">
              <span
                aria-hidden
                className="inline-block h-2.5 w-2.5 rounded-full border-2 border-muted-foreground"
              />
              esperando você
            </li>
          </ul>
        </>
      )}
    </section>
  );
}
