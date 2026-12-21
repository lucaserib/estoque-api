"use client";

import { useEffect, useState } from "react";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import { CICLO_DE_EXEMPLO } from "@/modules/equipeIa/vitrine";

export const INTERVALO_DO_CICLO_MS = 4_000;

export function eventoDoCiclo(volta: number, agora: number): EventoPublico {
  const passo = CICLO_DE_EXEMPLO[volta % CICLO_DE_EXEMPLO.length];
  return {
    seq: String(volta + 1),
    agente: passo.agente,
    tipo: passo.tipo,
    texto: passo.texto,
    trabalhoId: passo.tipo === "TRABALHANDO" ? `exemplo-${volta}` : null,
    propostaId: null,
    dados: passo.de ? { de: passo.de } : null,
    em: new Date(agora).toISOString(),
  };
}

export function useCicloDaVitrine(): EventoPublico[] {
  const [eventos, setEventos] = useState<EventoPublico[]>([]);
  useEffect(() => {
    const consulta = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    let relogio: ReturnType<typeof setInterval> | null = null;
    let volta = 0;
    const ligar = () => {
      if (relogio) clearInterval(relogio);
      relogio = null;
      if (consulta?.matches) return;
      relogio = setInterval(() => {
        const novo = eventoDoCiclo(volta, Date.now());
        volta += 1;
        setEventos((atuais) => [...atuais, novo].slice(-12));
      }, INTERVALO_DO_CICLO_MS);
    };
    ligar();
    consulta?.addEventListener?.("change", ligar);
    return () => {
      if (relogio) clearInterval(relogio);
      consulta?.removeEventListener?.("change", ligar);
    };
  }, []);
  return eventos;
}
