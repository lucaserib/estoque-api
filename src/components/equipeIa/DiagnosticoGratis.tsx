"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { DiagnosticoGratis as Dados } from "@/modules/equipeIa/diagnosticoGratis";

export function DiagnosticoGratis({ titulo = "O que a equipe encontraria na sua loja hoje" }: { titulo?: string }) {
  const [dados, setDados] = useState<Dados | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/equipe-ia/diagnostico", { cache: "no-store" })
      .then((resposta) => (resposta.ok ? resposta.json() : null))
      .then((corpo) => {
        if (vivo) setDados(corpo);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
  }, []);

  if (!dados?.conectado || dados.itens.length === 0) return null;
  return (
    <section aria-labelledby="titulo-diagnostico" className="rounded-card border border-border/80 bg-card p-5 shadow-card">
      <h2 id="titulo-diagnostico" className="font-display text-base font-semibold text-foreground">
        {titulo}
      </h2>
      <ul className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {dados.itens.map((item) => (
          <li key={item.chave} className="rounded-lg border border-border p-3">
            <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ background: item.cor }} />
              {item.nomeAgente} cuidaria disso
            </p>
            <p className="mt-1 font-display text-2xl font-semibold tabular-nums text-foreground">{item.valor}</p>
            <p className="text-sm font-medium text-foreground">{item.titulo}</p>
            <p className="text-xs text-muted-foreground">{item.detalhe}</p>
            <Link href={item.link} className="mt-1 inline-flex min-h-[32px] items-center text-sm font-medium text-primary hover:underline">
              Ver na tela
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted-foreground">Calculado pelo Skubo com os números da sua loja, sem IA e sem projeção de venda.</p>
    </section>
  );
}
