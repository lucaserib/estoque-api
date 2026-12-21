"use client";

import { usePathname } from "next/navigation";
import { AbasDeNavegacao } from "@/components/navegacao/AbasDeNavegacao";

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
  return <AbasDeNavegacao rotulo="Seções da Equipe IA" abas={ABAS} ativa={ativo} />;
}
