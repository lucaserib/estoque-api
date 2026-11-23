"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { StatusPill } from "@/components/ui/status-pill";
import { formatBRL } from "@/lib/format";

interface Selo {
  competencia: string;
  diferenca: number;
  confere: boolean;
  pedidosFaltando: number;
}

function nomeDoMes(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  const nome = new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", timeZone: "UTC" });
  return nome.charAt(0).toUpperCase() + nome.slice(1);
}

export function SeloConferencia() {
  const [selo, setSelo] = useState<Selo | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/financeiro/conferencia/selo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((corpo) => {
        if (ativo) setSelo(corpo?.selo ?? null);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, []);

  if (!selo) return null;
  const mes = nomeDoMes(selo.competencia);
  if (selo.confere && selo.diferenca === 0) {
    return <StatusPill tone="success">{mes} bate com o Mercado Livre: diferença de {formatBRL(0)}</StatusPill>;
  }
  return (
    <Link href="/financeiro/conferencia">
      <StatusPill tone="warning">
        {mes}: diferença de {formatBRL(Math.abs(selo.diferenca))} com o Mercado Livre
        {selo.pedidosFaltando > 0 ? `, ${selo.pedidosFaltando} pedido(s) faltando` : ""}. Ver
      </StatusPill>
    </Link>
  );
}
