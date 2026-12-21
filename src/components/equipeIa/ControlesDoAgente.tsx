"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { ehAgente, ligadoDoAgente } from "@/modules/equipeIa/agentes";
import { avisarQueASalaMudou } from "./useSala";

const NIVEIS = [
  { id: "OBSERVA", nome: "Observa", texto: "Lê e mostra o que acharia melhor. Não muda nada." },
  { id: "SUGERE", nome: "Sugere", texto: "Deixa tudo pronto e espera o seu ok." },
  { id: "FAZ_COM_LIMITE", nome: "Faz com limite", texto: "Executa sozinha o que passa em todas as conferências. O resto vem para você." },
] as const;

const ORDEM = { OBSERVA: 0, SUGERE: 1, FAZ_COM_LIMITE: 2 } as const;

export interface AgenteControlavel {
  id: string;
  ligado: boolean;
  nivel: string;
  nivelMaximo: string;
  ofereceFazComLimite: boolean;
}

export function ControlesDoAgente({ agente, podeConfigurar, progresso = null, aoMudar }: { agente: AgenteControlavel; podeConfigurar: boolean; progresso?: string | null; aoMudar?: () => void }) {
  const [salvando, setSalvando] = useState(false);
  const nivelAtual = NIVEIS.find((n) => n.id === agente.nivel) ?? NIVEIS[1];

  const mudar = async (corpo: Record<string, unknown>) => {
    setSalvando(true);
    const resposta = await fetch(`/api/equipe-ia/agentes/${agente.id}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const dados = await resposta.json().catch(() => ({}));
    setSalvando(false);
    if (!resposta.ok) toast.error(dados.error ?? "Não deu certo.");
    avisarQueASalaMudou();
    aoMudar?.();
  };

  return (
    <div>
      <div className="flex items-center justify-between gap-3 rounded-lg border border-border p-3">
        <label htmlFor="agente-ligado" className="text-sm font-medium text-foreground">
          {ehAgente(agente.id) ? ligadoDoAgente(agente.id, agente.ligado) : agente.ligado ? "Ligado" : "Desligado"}
        </label>
        <Switch id="agente-ligado" checked={agente.ligado} disabled={!podeConfigurar || salvando} onCheckedChange={(ligado) => mudar({ ligado })} />
      </div>
      <p className="mt-4 text-sm font-semibold text-foreground">Quanta liberdade</p>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1" role="radiogroup" aria-label="Nível de liberdade">
        {NIVEIS.map((nivel) => {
          const acimaDoMaximo = ORDEM[nivel.id] > ORDEM[agente.nivelMaximo as keyof typeof ORDEM];
          const bloqueadoPelaRegra = nivel.id === "FAZ_COM_LIMITE" && agente.nivel !== "FAZ_COM_LIMITE" && !agente.ofereceFazComLimite;
          const desabilitado = !podeConfigurar || salvando || acimaDoMaximo || bloqueadoPelaRegra;
          const ativo = agente.nivel === nivel.id;
          return (
            <button
              key={nivel.id}
              type="button"
              role="radio"
              aria-checked={ativo}
              disabled={desabilitado && !ativo}
              onClick={() => !ativo && mudar({ nivel: nivel.id })}
              className={cn("min-h-[40px] rounded-lg px-2 text-xs font-semibold transition-colors disabled:opacity-50", ativo ? "bg-primary text-primary-foreground" : "text-fg2 hover:bg-card")}
            >
              {nivel.nome}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-sm text-muted-foreground">{nivelAtual.texto}</p>
      {progresso ? (
        <p className={cn("mt-1 text-xs", agente.ofereceFazComLimite ? "font-medium text-success-text" : "text-muted-foreground")}>{progresso}</p>
      ) : (
        <>
          {agente.nivel !== "FAZ_COM_LIMITE" && !agente.ofereceFazComLimite && agente.nivelMaximo === "FAZ_COM_LIMITE" && (
            <p className="mt-1 text-xs text-muted-foreground">Faz com limite libera depois de 20 respostas aprovadas, com pelo menos 90% sem mudança.</p>
          )}
          {agente.ofereceFazComLimite && agente.nivel !== "FAZ_COM_LIMITE" && (
            <p className="mt-1 text-xs font-medium text-success-text">As últimas respostas saíram quase sem mudança. O nível Faz com limite está liberado.</p>
          )}
        </>
      )}
    </div>
  );
}
