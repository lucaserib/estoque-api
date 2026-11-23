"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StatusPill } from "@/components/ui/status-pill";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { MemoriaCalculo, SeloMemoria } from "@/modules/financeiro/dominio/memoria";

const TOM: Record<SeloMemoria, "success" | "warning" | "critical"> = {
  confirmado: "success",
  estimado: "warning",
  faltando: "critical",
};

export function OrigemDoValor({
  memoria,
  children,
  className,
  formatar = formatBRL,
}: {
  memoria: MemoriaCalculo | null | undefined;
  children: React.ReactNode;
  className?: string;
  formatar?: (centavos: number) => string;
}) {
  if (!memoria) return <>{children}</>;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn("cursor-help rounded-sm underline decoration-dotted decoration-muted-foreground/60 underline-offset-4 hover:decoration-foreground", className)}
          aria-label={`De onde veio: ${memoria.rotulo}`}
          onClick={(e) => e.stopPropagation()}
        >
          {children}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[min(92vw,380px)] p-4" align="end" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-semibold text-foreground">
            {memoria.rotulo} {formatar(memoria.valor)}
          </p>
          <StatusPill tone={TOM[memoria.selo]}>{memoria.selo}</StatusPill>
        </div>
        <ul className="mt-3 space-y-2">
          {memoria.parcelas.map((parcela, i) => (
            <li key={`${parcela.rotulo}-${i}`} className="text-sm">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-foreground">
                  {i === 0 && parcela.sinal === 1 ? "" : parcela.sinal === 1 ? "+ " : "− "}
                  {parcela.rotulo}
                </span>
                <span className="tabular-nums text-foreground">{formatar(parcela.valor)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">{parcela.fonte}</span>
                {parcela.selo !== "confirmado" && (
                  <span className={cn("text-[11px]", parcela.selo === "faltando" ? "text-destructive-text" : "text-warning-text")}>{parcela.selo}</span>
                )}
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-baseline justify-between border-t border-divider pt-2 text-sm font-semibold">
          <span>= {memoria.rotulo}</span>
          <span className="tabular-nums">{formatar(memoria.valor)}</span>
        </div>
      </PopoverContent>
    </Popover>
  );
}
