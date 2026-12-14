"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "../EstadoDoAgente";

export interface MembroDaEquipe {
  id: string;
  nome: string;
  papel: string;
  cor: string;
  estado: EstadoAgente;
  detalhe: string | null;
}

export function ListaDaEquipe({
  membros,
  loja,
  plano,
  selecionado,
  aoEscolher,
}: {
  membros: MembroDaEquipe[];
  loja: { nome: string | null; logoUrl: string | null };
  plano: string;
  selecionado: string | null;
  aoEscolher: (id: string) => void;
}) {
  const nome = (loja.nome ?? "Sua loja").trim() || "Sua loja";
  const naEquipe = membros.filter((m) => m.estado !== "FORA_DO_PLANO").length;
  const fora = membros.filter((m) => m.estado === "FORA_DO_PLANO").map((m) => m.nome);
  const nomesFora = fora.length > 1 ? `${fora.slice(0, -1).join(", ")} e ${fora.at(-1)}` : fora[0];
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex items-center gap-3 px-5 pb-3 pt-5">
        {loja.logoUrl ? (
          <Image src={loja.logoUrl} alt={nome} width={40} height={40} unoptimized className="h-10 w-10 shrink-0 rounded-xl border border-border/70 bg-white object-contain" />
        ) : (
          <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary font-display text-base font-bold text-primary-foreground">
            {nome.slice(0, 1).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <h2 id="titulo-equipe" className="truncate font-display text-base font-semibold leading-tight text-foreground">
            {nome}
          </h2>
          <p className="text-[13px] text-muted-foreground">
            {naEquipe} de {membros.length} na equipe, plano {plano}
          </p>
        </div>
      </div>
      <ul className="flex-1 px-2 pb-3" aria-labelledby="titulo-equipe">
        {membros.map((m) => {
          const fora = m.estado === "FORA_DO_PLANO";
          const ativo = selecionado === m.id;
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => aoEscolher(m.id)}
                aria-label={`${m.nome}, ${m.papel}, ${TEXTO_DO_ESTADO[m.estado]}`}
                aria-expanded={ativo}
                className={cn(
                  "grid w-full grid-cols-[32px_minmax(0,1fr)_14px] items-center gap-x-3 rounded-xl px-3 py-2 text-left hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  ativo && "bg-primary/[0.07]"
                )}
              >
                <span
                  aria-hidden
                  className={cn("grid h-8 w-8 place-items-center rounded-[9px] font-display text-[13px] font-bold", fora ? "border border-dashed border-muted-foreground/50 bg-muted text-muted-foreground" : "text-white")}
                  style={fora ? undefined : { background: m.cor }}
                >
                  {m.nome.slice(0, 1)}
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className={cn("truncate text-sm font-semibold", fora ? "text-muted-foreground" : "text-foreground")}>{m.nome}</span>
                    <span className={cn("flex shrink-0 items-center gap-1 text-xs", fora ? "text-muted-foreground" : "text-foreground/80")}>
                      <span className={cn("inline-flex", m.estado === "TRABALHANDO" && "eq-trabalhando")}>
                        <FormaDoEstado estado={m.estado} />
                      </span>
                      {TEXTO_DO_ESTADO[m.estado]}
                    </span>
                  </span>
                  <span className="block truncate text-[12.5px] text-muted-foreground">{m.detalhe ?? m.papel}</span>
                </span>
                <ChevronRight aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />
              </button>
            </li>
          );
        })}
      </ul>
      {fora.length > 0 && (
        <div className="mx-4 mb-4 rounded-xl border border-dashed border-primary/40 bg-primary/[0.04] p-4">
          <p className="text-sm font-semibold text-foreground">
            {nomesFora} {fora.length === 1 ? "também pode trabalhar" : "também podem trabalhar"} na sua loja
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">{fora.length === 1 ? "Trabalha" : "Trabalham"} com o mesmo limite e a mesma aprovação da equipe de hoje.</p>
          <Link href="/equipe-ia/planos" className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
            Ver os planos
          </Link>
        </div>
      )}
    </div>
  );
}
