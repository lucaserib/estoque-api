"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const ITENS = [
  { href: "/equipe-ia", rotulo: "Sala de comando", curto: "Sala" },
  { href: "/equipe-ia/aprovacoes", rotulo: "Aprovações", curto: "Aprovações" },
  { href: "/equipe-ia/agenda", rotulo: "Agenda da equipe", curto: "Agenda" },
  { href: "/equipe-ia/reuniao", rotulo: "Reunião da semana", curto: "Reunião" },
  { href: "/equipe-ia/planos", rotulo: "Planos e conexão", curto: "Planos" },
];

export function MenuEquipe({ esperando = 0 }: { esperando?: number }) {
  const caminho = usePathname();
  return (
    <nav aria-label="Equipe IA" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
      {ITENS.map((item) => {
        const ativo = caminho === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={ativo ? "page" : undefined}
            className={cn(
              "inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors",
              ativo ? "bg-primary/10 text-primary" : "text-fg2 hover:bg-muted"
            )}
          >
            <span className="sm:hidden">{item.curto}</span>
            <span className="hidden sm:inline">{item.rotulo}</span>
            {item.href === "/equipe-ia/aprovacoes" && esperando > 0 && (
              <span className="rounded-full bg-primary px-1.5 text-xs font-bold leading-5 text-primary-foreground tabular-nums">{esperando}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
