"use client";

import { useCallback, useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function useAdminJson<T>(url: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  const carregar = useCallback(async () => {
    if (!url) return;
    setCarregando(true);
    setErro(null);
    try {
      const resposta = await fetch(url, { cache: "no-store" });
      const corpo = await resposta.json().catch(() => null);
      if (!resposta.ok) throw new Error(corpo?.error ?? "Não foi possível carregar.");
      setDados(corpo as T);
    } catch (error) {
      setErro(error instanceof Error ? error.message : "Não foi possível carregar.");
    } finally {
      setCarregando(false);
    }
  }, [url]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  return { dados, erro, carregando, recarregar: carregar };
}

export function Numero({ rotulo, valor, detalhe, tom = "neutro" }: { rotulo: string; valor: string; detalhe?: string; tom?: "neutro" | "bom" | "alerta" | "ruim" }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p
        className={cn(
          "mt-1 whitespace-nowrap font-display text-[22px] font-semibold leading-tight tabular-nums sm:text-[26px]",
          tom === "bom" && "text-success-text",
          tom === "alerta" && "text-warning-text",
          tom === "ruim" && "text-destructive-text",
          tom === "neutro" && "text-foreground"
        )}
      >
        {valor}
      </p>
      {detalhe && <p className="mt-0.5 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  );
}

export const PERIODOS = [
  { chave: "mes", rotulo: "Este mês" },
  { chave: "mes-anterior", rotulo: "Mês passado" },
  { chave: "30d", rotulo: "30 dias" },
  { chave: "90d", rotulo: "90 dias" },
] as const;

export function SeletorPeriodo({ valor, aoMudar }: { valor: string; aoMudar: (valor: string) => void }) {
  return (
    <div role="group" aria-label="Período" className="flex flex-wrap items-center gap-1 text-sm">
      {PERIODOS.map((p) => (
        <button
          key={p.chave}
          type="button"
          onClick={() => aoMudar(p.chave)}
          aria-pressed={valor === p.chave}
          className={cn("min-h-[36px] rounded-lg px-3", valor === p.chave ? "bg-primary/10 font-semibold text-primary" : "text-fg2 hover:bg-muted")}
        >
          {p.rotulo}
        </button>
      ))}
    </div>
  );
}

export function reais(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return "-";
  const pequeno = Math.abs(centavos) > 0 && Math.abs(centavos) < 10;
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2, maximumFractionDigits: pequeno ? 4 : 2 });
}

export function porcento(fracao: number | null | undefined, casas = 0): string {
  if (fracao === null || fracao === undefined) return "-";
  return `${(fracao * 100).toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}

export function dataHora(iso: string | null | undefined): string {
  if (!iso) return "-";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export const NOME_DO_NIVEL: Record<string, string> = { OBSERVA: "Observa", SUGERE: "Sugere", FAZ_COM_LIMITE: "Faz com limite" };
