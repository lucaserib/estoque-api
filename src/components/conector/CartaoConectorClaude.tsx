"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { SectionCard } from "@/components/ui/section-card";

export function CartaoConectorClaude() {
  const [conexoes, setConexoes] = useState<number | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/conector/conexoes", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((corpo) => {
        if (ativo && corpo?.ligado) setConexoes(corpo.conexoes.length);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, []);

  if (conexoes === null) return null;

  return (
    <SectionCard contentClassName="p-0" className="overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 p-5">
        <div className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-md border border-border bg-muted">
          <MessagesSquare aria-hidden className="h-5 w-5 text-primary" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[16px] font-semibold text-foreground">Claude</h2>
          <p className="mt-1 text-xs text-faint">
            {conexoes === 0 ? "Converse com os números da loja na sua Claude" : `${conexoes} ${conexoes === 1 ? "conexão ativa" : "conexões ativas"}`}
          </p>
        </div>
        <Link href="/conector" className="inline-flex min-h-[40px] items-center rounded-lg border border-border px-4 text-sm font-medium text-foreground hover:bg-muted">
          {conexoes === 0 ? "Conectar" : "Ver conexões"}
        </Link>
      </div>
    </SectionCard>
  );
}
