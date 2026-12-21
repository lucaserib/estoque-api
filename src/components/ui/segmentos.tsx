"use client";

import { cn } from "@/lib/utils";

export interface OpcaoDeSegmento<T extends string> {
  valor: T;
  rotulo: string;
}

export function Segmentos<T extends string>({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  className,
}: {
  rotulo: string;
  opcoes: ReadonlyArray<OpcaoDeSegmento<T>>;
  valor: T;
  aoMudar: (valor: T) => void;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={rotulo}
      className={cn("inline-flex h-9 max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-1 text-muted-foreground", className)}
    >
      {opcoes.map((opcao) => {
        const ativo = opcao.valor === valor;
        return (
          <button
            key={opcao.valor}
            type="button"
            aria-pressed={ativo}
            onClick={() => aoMudar(opcao.valor)}
            className={cn(
              "inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ativo && "bg-card text-foreground shadow-card"
            )}
          >
            {opcao.rotulo}
          </button>
        );
      })}
    </div>
  );
}
