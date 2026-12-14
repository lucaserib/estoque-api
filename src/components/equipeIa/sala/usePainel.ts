"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PainelDaEquipe } from "@/modules/equipeIa/painel";
import { EVENTO_SALA_MUDOU } from "../useSala";

const INTERVALO_MS = 60_000;

export function usePainel() {
  const [painel, setPainel] = useState<PainelDaEquipe | null>(null);
  const [falhou, setFalhou] = useState(false);
  const vivo = useRef(true);

  const carregar = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const resposta = await fetch("/api/equipe-ia/painel", { cache: "no-store" });
      if (!resposta.ok) throw new Error();
      const dados = (await resposta.json()) as PainelDaEquipe;
      if (!vivo.current) return;
      setPainel(dados);
      setFalhou(false);
    } catch {
      if (vivo.current) setFalhou(true);
    }
  }, []);

  useEffect(() => {
    vivo.current = true;
    carregar();
    const relogio = setInterval(carregar, INTERVALO_MS);
    window.addEventListener(EVENTO_SALA_MUDOU, carregar);
    document.addEventListener("visibilitychange", carregar);
    return () => {
      vivo.current = false;
      clearInterval(relogio);
      window.removeEventListener(EVENTO_SALA_MUDOU, carregar);
      document.removeEventListener("visibilitychange", carregar);
    };
  }, [carregar]);

  return { painel, falhou, recarregar: carregar };
}
