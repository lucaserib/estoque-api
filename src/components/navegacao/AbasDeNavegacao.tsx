"use client";

import Link from "next/link";
import { cn } from "@/lib/utils";

export interface AbaDeNavegacao {
  href: string;
  rotulo: string;
}

export function AbasDeNavegacao({
  rotulo,
  abas,
  ativa,
  className,
}: {
  rotulo: string;
  abas: AbaDeNavegacao[];
  ativa: (href: string) => boolean;
  className?: string;
}) {
  return (
    <nav aria-label={rotulo} className={cn("-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0", className)}>
      <div className="inline-flex h-9 items-center gap-0.5 rounded-lg bg-muted p-1 text-muted-foreground">
        {abas.map((aba) => {
          const atual = ativa(aba.href);
          return (
            <Link
              key={aba.href}
              href={aba.href}
              aria-current={atual ? "page" : undefined}
              className={cn(
                "inline-flex h-7 items-center whitespace-nowrap rounded-md px-3 text-sm font-medium transition-colors duration-150 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                atual && "bg-card text-foreground shadow-card"
              )}
            >
              {aba.rotulo}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
