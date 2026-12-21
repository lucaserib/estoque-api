"use client";

import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Icone = ComponentType<{ className?: string }>;

export function classeDoItemDeNavegacao({
  ativo,
  recolhido = false,
  recuado = false,
}: {
  ativo: boolean;
  recolhido?: boolean;
  recuado?: boolean;
}) {
  return cn(
    "flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-lg text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
    recolhido ? "justify-center py-2.5" : recuado ? "py-1.5 pl-8 pr-2.5" : "px-2.5 py-2",
    ativo ? "bg-primary-soft font-semibold text-primary-strong" : "font-normal text-fg2 hover:bg-muted hover:text-foreground"
  );
}

export function ItemDeNavegacao({
  href,
  icone: Icone,
  rotulo,
  ativo,
  recolhido = false,
  recuado = false,
  selo,
  dataTour,
  aoNavegar,
}: {
  href: string;
  icone: Icone;
  rotulo: string;
  ativo: boolean;
  recolhido?: boolean;
  recuado?: boolean;
  selo?: string;
  dataTour?: string;
  aoNavegar?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={aoNavegar}
      title={recolhido ? rotulo : undefined}
      aria-label={recolhido ? rotulo : undefined}
      aria-current={ativo ? "page" : undefined}
      data-tour={dataTour}
      className={classeDoItemDeNavegacao({ ativo, recolhido, recuado })}
    >
      <Icone className="h-4 w-4 shrink-0" />
      {!recolhido && <span className="truncate">{rotulo}</span>}
      {!recolhido && selo && (
        <span className="ml-auto shrink-0 rounded-full bg-success/[0.14] px-1.5 py-0.5 text-xs font-semibold leading-none text-success-text">
          {selo}
        </span>
      )}
    </Link>
  );
}

export function TituloDeGrupo({
  children,
  recolhido = false,
  recuado = false,
}: {
  children: ReactNode;
  recolhido?: boolean;
  recuado?: boolean;
}) {
  if (recolhido) return <div className="mx-2 my-3 h-px bg-border" />;
  return (
    <p className={cn("pb-1 text-xs font-medium text-muted-foreground", recuado ? "pl-8 pr-2.5 pt-1" : "px-2.5 pt-5")}>
      {children}
    </p>
  );
}
