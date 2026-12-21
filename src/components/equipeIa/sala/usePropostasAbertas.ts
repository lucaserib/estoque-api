"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PropostaPublica } from "@/modules/equipeIa/sala";
import { EVENTO_SALA_MUDOU } from "../useSala";

export function usePropostasAbertas(total: number | null) {
  const [propostas, setPropostas] = useState<PropostaPublica[] | null>(null);
  const vivo = useRef(true);

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/equipe-ia/propostas", { cache: "no-store" });
      if (!resposta.ok) return;
      const dados = (await resposta.json()) as { propostas: PropostaPublica[] };
      if (vivo.current) setPropostas(dados.propostas);
    } catch {}
  }, []);

  useEffect(() => {
    vivo.current = true;
    window.addEventListener(EVENTO_SALA_MUDOU, carregar);
    return () => {
      vivo.current = false;
      window.removeEventListener(EVENTO_SALA_MUDOU, carregar);
    };
  }, [carregar]);

  useEffect(() => {
    if (total !== null) carregar();
  }, [total, carregar]);

  return propostas;
}

export function abertasPorAgente(propostas: Pick<PropostaPublica, "agente">[]): Record<string, number> {
  return propostas.reduce<Record<string, number>>((conta, p) => ({ ...conta, [p.agente]: (conta[p.agente] ?? 0) + 1 }), {});
}
