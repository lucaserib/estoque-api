"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import type { BalaoNaCena, LugarNaCena } from "./Cena";
import { MotorDaCena, type FotoDoMotor } from "./motor";
import { balaoFixoDo, type AgenteEmMovimento, type PropostaNoBalcao } from "./movimentos";
import { BALCAO } from "./planta";

export interface EntradaDoMovimento {
  agentes: AgenteEmMovimento[];
  esperando: PropostaNoBalcao[];
  eventos: EventoPublico[];
}

export interface SaidaDoMovimento {
  lugares: Partial<Record<IdAgente, LugarNaCena>>;
  baloes: Partial<Record<IdAgente, BalaoNaCena>>;
  simulacaoNaSaida: boolean;
  balcao: IdAgente[];
}

const VAZIA: FotoDoMotor = { lugares: {}, falas: {}, balcao: [], selo: false };

export function baloesDaFoto(foto: FotoDoMotor, esperando: PropostaNoBalcao[]): Partial<Record<IdAgente, BalaoNaCena>> {
  const resultado: Partial<Record<IdAgente, BalaoNaCena>> = {};
  for (const [id, texto] of Object.entries(foto.falas) as Array<[IdAgente, string | undefined]>) if (texto) resultado[id] = { texto, fixo: false };
  const fixo = balaoFixoDo(foto.balcao, esperando);
  const lugar = fixo ? foto.lugares[fixo.agente] : undefined;
  if (fixo && lugar && !resultado[fixo.agente] && !lugar.andando && Math.abs(lugar.x - BALCAO[0][0]) < 0.05 && Math.abs(lugar.y - BALCAO[0][1]) < 0.05) resultado[fixo.agente] = { texto: fixo.texto, fixo: true };
  return resultado;
}

export function useMovimentoDaCena({ agentes, esperando, eventos }: EntradaDoMovimento): SaidaDoMovimento {
  const [foto, setFoto] = useState<FotoDoMotor>(VAZIA);
  const motor = useRef<MotorDaCena | null>(null);
  const entrada = useRef({ agentes, esperando, eventos });
  entrada.current = { agentes, esperando, eventos };

  const assinatura = useMemo(
    () => JSON.stringify([agentes.map((a) => `${a.id}:${a.estado}`), esperando.map((p) => `${p.agente}:${p.titulo}:${p.expiraEm}`), eventos.map((e) => e.seq)]),
    [agentes, esperando, eventos]
  );

  useEffect(() => {
    const novo = new MotorDaCena(setFoto);
    motor.current = novo;
    const consulta = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    novo.reduzido = Boolean(consulta?.matches);
    const aoMudar = () => {
      novo.reduzido = Boolean(consulta?.matches);
    };
    consulta?.addEventListener?.("change", aoMudar);
    novo.atualizar({ ...entrada.current, agora: Date.now() });
    return () => {
      consulta?.removeEventListener?.("change", aoMudar);
      novo.encerrar();
      motor.current = null;
    };
  }, []);

  useEffect(() => {
    motor.current?.atualizar({ ...entrada.current, agora: Date.now() });
  }, [assinatura]);

  const baloes = useMemo(() => baloesDaFoto(foto, esperando), [foto, esperando]);
  return { lugares: foto.lugares, baloes, simulacaoNaSaida: foto.selo, balcao: foto.balcao };
}
