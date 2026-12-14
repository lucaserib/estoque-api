"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EstadoDaSala } from "@/modules/equipeIa/sala";
import type { EventoPublico } from "@/modules/equipeIa/eventos";

const ATIVO_MS = 4_000;
const PARADO_MS = 30_000;
const JANELA_ATIVIDADE_MS = 2 * 60_000;
const TIPOS_QUE_MUDAM_A_SALA = new Set(["PROPOSTA", "ESPERANDO_PESSOA", "EXECUTADO", "SIMULADO", "RECUSADO", "EXPIROU", "NIVEL", "CONFIGURACAO", "SEM_CREDITO", "RESUMO", "FALHOU"]);

export const EVENTO_SALA_MUDOU = "equipe-ia:mudou";

export function avisarQueASalaMudou() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENTO_SALA_MUDOU));
}

export function useSala() {
  const [estado, setEstado] = useState<EstadoDaSala | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ultimaSeq = useRef<string | null>(null);
  const ultimaAtividade = useRef(Date.now());
  const relogio = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vivo = useRef(true);
  const totalEsperando = useRef<number | null>(null);

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/equipe-ia/estado", { cache: "no-store" });
      if (!resposta.ok) {
        const corpo = await resposta.json().catch(() => ({}));
        throw new Error(corpo.error ?? "Não consegui abrir a Sala de comando.");
      }
      const dados = (await resposta.json()) as EstadoDaSala;
      if (!vivo.current) return;
      setEstado(dados);
      totalEsperando.current = dados.totalEsperando;
      setErro(null);
      const ultimo = dados.eventos[dados.eventos.length - 1];
      if (ultimo) ultimaSeq.current = ultimo.seq;
    } catch (error) {
      if (vivo.current) setErro(error instanceof Error ? error.message : "Não consegui abrir a Sala de comando.");
    }
  }, []);

  const consultar = useCallback(async () => {
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const desde = ultimaSeq.current ? `?desde=${ultimaSeq.current}` : "";
      const resposta = await fetch(`/api/equipe-ia/eventos${desde}`, { cache: "no-store" });
      if (!resposta.ok) return;
      const dados = (await resposta.json()) as {
        eventos: EventoPublico[];
        estados: Record<string, { estado: EstadoDaSala["agentes"][number]["estado"]; trabalhoAtual: string | null }>;
        totalEsperando: number;
        saldo: number;
      };
      if (!vivo.current) return;
      if (dados.eventos.length > 0) {
        ultimaAtividade.current = Date.now();
        ultimaSeq.current = dados.eventos[dados.eventos.length - 1].seq;
      }
      const recarregar = dados.eventos.some((e) => TIPOS_QUE_MUDAM_A_SALA.has(e.tipo)) || dados.totalEsperando !== totalEsperando.current;
      totalEsperando.current = dados.totalEsperando;
      setEstado((atual) => {
        if (!atual) return atual;
        return {
          ...atual,
          eventos: [...atual.eventos, ...dados.eventos].slice(-12),
          agentes: atual.agentes.map((a) => ({ ...a, estado: dados.estados[a.id]?.estado ?? a.estado, trabalhoAtual: dados.estados[a.id]?.trabalhoAtual ?? null })),
          totalEsperando: dados.totalEsperando,
          creditos: { ...atual.creditos, saldo: dados.saldo },
        };
      });
      if (recarregar) await carregar();
    } catch {}
  }, [carregar]);

  useEffect(() => {
    vivo.current = true;
    carregar();
    const agendar = () => {
      const espera = Date.now() - ultimaAtividade.current < JANELA_ATIVIDADE_MS ? ATIVO_MS : PARADO_MS;
      relogio.current = setTimeout(async () => {
        await consultar();
        if (vivo.current) agendar();
      }, espera);
    };
    agendar();
    const aoVoltar = () => {
      if (!document.hidden) {
        ultimaAtividade.current = Date.now();
        consultar();
      }
    };
    const aoMudar = () => {
      ultimaAtividade.current = Date.now();
      carregar();
    };
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener(EVENTO_SALA_MUDOU, aoMudar);
    return () => {
      vivo.current = false;
      if (relogio.current) clearTimeout(relogio.current);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener(EVENTO_SALA_MUDOU, aoMudar);
    };
  }, [carregar, consultar]);

  const marcarAtividade = useCallback(() => {
    ultimaAtividade.current = Date.now();
  }, []);

  return { estado, erro, recarregar: carregar, marcarAtividade };
}
