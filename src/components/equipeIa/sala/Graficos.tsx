"use client";

import type { PainelDaEquipe } from "@/modules/equipeIa/painel";
import { formatarMinutos } from "../PaineisDaSala";
import { useLargura } from "./useLargura";

const DIAS_DA_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];

function diaMes(dia: string): string {
  const [, mes, d] = dia.split("-");
  return `${d}/${mes}`;
}

export function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
}

function Cabeca({
  id,
  titulo,
  auxiliar,
}: {
  id: string;
  titulo: string;
  auxiliar: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-5 pt-4">
      <h2
        id={id}
        className="font-display text-base font-semibold text-foreground"
      >
        {titulo}
      </h2>
      <span className="text-[13px] text-muted-foreground">{auxiliar}</span>
    </div>
  );
}

export function TempoPoupado({
  semanas,
}: {
  semanas: PainelDaEquipe["semanas"];
}) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const alturaBarras = 128;
  const maior = Math.max(60, ...semanas.map((s) => s.minutosPoupados));
  const passo = largura > 0 ? (largura - 8) / semanas.length : 0;
  const larguraBarra = Math.min(34, passo * 0.56);
  const atual = semanas.at(-1);
  const algumTrabalho = semanas.some((s) => s.minutosPoupados > 0);
  return (
    <section
      aria-labelledby="titulo-poupado"
      className="min-w-0 overflow-hidden rounded-card border border-border/80 bg-card pb-4 shadow-card"
    >
      <Cabeca
        id="titulo-poupado"
        titulo="Trabalho poupado"
        auxiliar="8 semanas"
      />
      {algumTrabalho && (
        <div ref={ref} data-grafico="poupado" className="min-w-0 px-4 pt-3">
          {largura > 0 && (
            <svg
              viewBox={`0 0 ${largura} ${alturaBarras + 24}`}
              style={{ width: "100%", height: "auto" }}
              role="img"
              aria-label={`Trabalho poupado por semana. ${semanas.map((s) => `semana de ${diaMes(s.inicio)}: ${formatarMinutos(s.minutosPoupados)}`).join("; ")}.`}
              className="block"
            >
              <line
                x1={0}
                x2={largura}
                y1={alturaBarras}
                y2={alturaBarras}
                stroke="hsl(var(--border))"
              />
              {semanas.map((semana, i) => {
                const h =
                  semana.minutosPoupados === 0
                    ? 0
                    : Math.max(
                        3,
                        (semana.minutosPoupados / maior) * (alturaBarras - 18),
                      );
                const bx = 4 + i * passo + (passo - larguraBarra) / 2;
                const ultima = i === semanas.length - 1;
                return (
                  <g key={semana.inicio}>
                    <rect
                      x={bx}
                      y={alturaBarras - h}
                      width={larguraBarra}
                      height={h}
                      rx={4}
                      fill="hsl(var(--primary))"
                      fillOpacity={ultima ? 1 : 0.5}
                    >
                      <title>{`Semana de ${diaMes(semana.inicio)}: ${formatarMinutos(semana.minutosPoupados)} poupados${semana.custoCentavos !== null ? `, ${reais(semana.custoCentavos)} de IA` : ""}`}</title>
                    </rect>
                    {(largura >= 360 || i % 2 === 1) && (
                      <text
                        x={bx + larguraBarra / 2}
                        y={alturaBarras + 17}
                        fontSize={11}
                        fill="hsl(var(--muted-foreground))"
                        textAnchor="middle"
                        className="tabular-nums"
                      >
                        {diaMes(semana.inicio)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      )}
      <p className="px-5 pt-2 text-[12.5px] text-muted-foreground">
        {!algumTrabalho ? (
          "Quando a equipe começar a responder, cada semana aparece aqui."
        ) : (
          <>
            Esta semana:{" "}
            <strong className="font-semibold tabular-nums text-foreground">
              {formatarMinutos(atual?.minutosPoupados ?? 0)} poupados
            </strong>
            {atual?.custoCentavos !== null &&
              atual?.custoCentavos !== undefined && (
                <>
                  {" "}
                  por{" "}
                  <strong className="font-semibold tabular-nums text-foreground">
                    {reais(atual.custoCentavos)}
                  </strong>{" "}
                  de IA
                </>
              )}
            . Estimado pelos minutos de cada tarefa do plano.
          </>
        )}
      </p>
    </section>
  );
}

export function TempoDeResposta({
  tempo,
  cor,
}: {
  tempo: PainelDaEquipe["tempo"];
  cor: string;
}) {
  const [ref, largura] = useLargura<HTMLDivElement>();
  const altura = 140;
  const valores = tempo.serie
    .map((d) => d.medianaMin)
    .filter((v): v is number => v !== null);
  const teto = Math.max(10, ...valores) * 1.2;
  const passo = largura > 0 ? (largura - 40) / (tempo.serie.length - 1) : 0;
  const px = (i: number) => 20 + i * passo;
  const py = (v: number) => altura - 8 - (v / teto) * (altura - 24);
  const trechos: Array<Array<[number, number]>> = [];
  tempo.serie.forEach((dia, i) => {
    if (dia.medianaMin === null) {
      trechos.push([]);
      return;
    }
    if (trechos.length === 0) trechos.push([]);
    trechos[trechos.length - 1].push([px(i), py(dia.medianaMin)]);
  });
  return (
    <section
      aria-labelledby="titulo-tempo"
      className="min-w-0 overflow-hidden rounded-card border border-border/80 bg-card pb-4 shadow-card"
    >
      <Cabeca
        id="titulo-tempo"
        titulo="Tempo até a resposta"
        auxiliar="7 dias"
      />
      {valores.length > 0 && (
        <div ref={ref} data-grafico="tempo" className="min-w-0 px-4 pt-3">
          {largura > 0 && (
            <svg
              viewBox={`0 0 ${largura} ${altura + 22}`}
              style={{ width: "100%", height: "auto" }}
              role="img"
              aria-label={`Mediana do tempo até a resposta, por dia. ${tempo.serie.map((d) => `${diaMes(d.dia)}: ${d.medianaMin === null ? "sem resposta" : formatarMinutos(d.medianaMin)}`).join("; ")}.`}
              className="block"
            >
              <line
                x1={0}
                x2={largura}
                y1={altura - 8}
                y2={altura - 8}
                stroke="hsl(var(--border))"
              />
              {trechos
                .filter((t) => t.length > 1)
                .map((trecho, i) => (
                  <polyline
                    key={i}
                    points={trecho.map(([a, b]) => `${a},${b}`).join(" ")}
                    fill="none"
                    stroke={cor}
                    strokeWidth={2.5}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                ))}
              {tempo.serie.map((dia, i) => (
                <g key={dia.dia}>
                  {dia.medianaMin !== null && (
                    <circle cx={px(i)} cy={py(dia.medianaMin)} r={4} fill={cor}>
                      <title>{`${diaMes(dia.dia)}: ${formatarMinutos(dia.medianaMin)}`}</title>
                    </circle>
                  )}
                  <text
                    x={px(i)}
                    y={altura + 14}
                    fontSize={11}
                    fill="hsl(var(--muted-foreground))"
                    textAnchor="middle"
                  >
                    {i === tempo.serie.length - 1
                      ? "hoje"
                      : DIAS_DA_SEMANA[
                          new Date(`${dia.dia}T12:00:00Z`).getUTCDay()
                        ]}
                  </text>
                </g>
              ))}
            </svg>
          )}
        </div>
      )}
      <p className="px-5 pt-2 text-[12.5px] text-muted-foreground">
        {tempo.hojeMin === null ? (
          valores.length === 0 ? (
            "Sem respostas publicadas nos últimos 7 dias."
          ) : (
            "Nenhuma resposta publicada hoje ainda."
          )
        ) : (
          <>
            Mediana de hoje:{" "}
            <strong className="font-semibold tabular-nums text-foreground">
              {formatarMinutos(tempo.hojeMin)}
            </strong>
            , da chegada da pergunta até a resposta da loja.
          </>
        )}
      </p>
    </section>
  );
}
