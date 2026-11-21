"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ABAS = [
  { href: "/admin/agente", rotulo: "Visão geral" },
  { href: "/admin/agente/conversas", rotulo: "Conversas" },
  { href: "/admin/agente/perguntas", rotulo: "Perguntas" },
  { href: "/admin/agente/suporte", rotulo: "Suporte" },
  { href: "/admin/agente/avatar", rotulo: "Avatar e regras" },
  { href: "/admin/agente/testar", rotulo: "Testar" },
];

export function AbasAgente() {
  const caminho = usePathname();
  const ativo = (href: string) => (href === "/admin/agente" ? caminho === href || caminho === "/agente" : caminho.startsWith(href) || caminho === href.replace("/admin", ""));
  return (
    <nav aria-label="Seções do Kubo" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {ABAS.map((aba) => (
        <Link
          key={aba.href}
          href={aba.href}
          className={cn(
            "whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors",
            ativo(aba.href) ? "bg-primary/10 font-semibold text-primary" : "text-fg2 hover:bg-muted hover:text-foreground"
          )}
        >
          {aba.rotulo}
        </Link>
      ))}
    </nav>
  );
}
