"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ABAS = [
  { href: "/admin/equipe-ia", rotulo: "Visão geral" },
  { href: "/admin/equipe-ia/agentes", rotulo: "Agentes" },
  { href: "/admin/equipe-ia/planos", rotulo: "Planos e gastos" },
  { href: "/admin/equipe-ia/contas", rotulo: "Contas" },
  { href: "/admin/equipe-ia/execucoes", rotulo: "Execuções no ML" },
  { href: "/admin/equipe-ia/testar", rotulo: "Testar" },
  { href: "/admin/equipe-ia/implantacoes", rotulo: "Implantações" },
  { href: "/admin/equipe-ia/prontidao", rotulo: "Prontidão" },
];

export function AbasEquipeIa() {
  const caminho = usePathname();
  const semPrefixo = (href: string) => href.replace("/admin", "");
  const ativo = (href: string) =>
    href === "/admin/equipe-ia" ? caminho === href || caminho === semPrefixo(href) : caminho.startsWith(href) || caminho.startsWith(semPrefixo(href));
  return (
    <nav aria-label="Seções da Equipe IA" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
      {ABAS.map((aba) => (
        <Link
          key={aba.href}
          href={aba.href}
          aria-current={ativo(aba.href) ? "page" : undefined}
          className={cn(
            "inline-flex min-h-[40px] items-center whitespace-nowrap rounded-xl px-3 text-sm transition-colors",
            ativo(aba.href) ? "bg-primary/10 font-semibold text-primary" : "text-fg2 hover:bg-muted hover:text-foreground"
          )}
        >
          {aba.rotulo}
        </Link>
      ))}
    </nav>
  );
}
