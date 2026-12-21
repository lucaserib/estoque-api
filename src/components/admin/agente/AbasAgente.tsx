"use client";

import { usePathname } from "next/navigation";
import { AbasDeNavegacao } from "@/components/navegacao/AbasDeNavegacao";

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
  return <AbasDeNavegacao rotulo="Seções do Kubo" abas={ABAS} ativa={ativo} />;
}
