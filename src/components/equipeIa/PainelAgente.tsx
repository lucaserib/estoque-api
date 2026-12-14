"use client";

import Link from "next/link";
import { X } from "lucide-react";
import type { AgenteNaSala } from "@/modules/equipeIa/sala";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "./EstadoDoAgente";
import { ControlesDoAgente } from "./ControlesDoAgente";

export function PainelAgente({ agente, podeConfigurar, aoFechar, embutido = false }: { agente: AgenteNaSala; podeConfigurar: boolean; aoFechar: () => void; embutido?: boolean }) {
  const ehKubo = agente.id === "kubo";

  return (
    <section aria-labelledby="titulo-agente" className={embutido ? "p-5" : "rounded-card border border-border/80 bg-card p-4 shadow-card"}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="titulo-agente" className="font-display text-lg font-semibold text-foreground">
            {agente.nome}
          </h2>
          <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
            {agente.papel} · <FormaDoEstado estado={agente.estado} /> {TEXTO_DO_ESTADO[agente.estado]}
          </p>
        </div>
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>
      <p className="mt-3 text-sm text-foreground">{agente.faz}</p>

      {!ehKubo && (
        <div className="mt-4">
          <ControlesDoAgente agente={agente} podeConfigurar={podeConfigurar} />
        </div>
      )}

      <div className="mt-4 rounded-xl bg-muted/60 p-3">
        <p className="text-sm font-semibold text-foreground">Nunca faz sem você</p>
        <p className="text-sm text-muted-foreground">{agente.nunca}</p>
      </div>
      <div className="mt-3">
        <p className="text-sm font-semibold text-foreground">Hoje</p>
        <p className="text-sm text-muted-foreground">{agente.trabalhoAtual ? `Agora: ${agente.trabalhoAtual}. ` : ""}{agente.hoje}</p>
      </div>
      <Link href={`/equipe-ia/agentes/${agente.id}`} className="mt-4 inline-flex min-h-[40px] items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
        Ver a página de {agente.nome}
      </Link>
    </section>
  );
}
