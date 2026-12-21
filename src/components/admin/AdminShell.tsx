"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ArrowUpRight,
  Bot,
  Building2,
  Calculator,
  CreditCard,
  Gift,
  Landmark,
  LayoutDashboard,
  LogOut,
  Mail,
  Menu,
  Moon,
  ScrollText,
  Sparkles,
  Sun,
  Tags,
  UserRound,
  UsersRound,
  Wallet,
  X,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import { Logo } from "@/components/brand/Logo";
import { Button } from "@/components/ui/button";
import { ItemDeNavegacao, TituloDeGrupo } from "@/components/navegacao/ItemDeNavegacao";
import { cn } from "@/lib/utils";

const GRUPOS = [
  { titulo: null, itens: [{ href: "/admin", rotulo: "Visão geral", icone: LayoutDashboard }] },
  {
    titulo: "Clientes",
    itens: [
      { href: "/admin/contas", rotulo: "Contas", icone: Building2 },
      { href: "/admin/usuarios", rotulo: "Usuários", icone: UserRound },
    ],
  },
  {
    titulo: "Dinheiro",
    itens: [
      { href: "/admin/pagamentos", rotulo: "Assinaturas e pagamentos", icone: CreditCard },
      { href: "/admin/receita", rotulo: "Receita", icone: Landmark },
      { href: "/admin/financeiro", rotulo: "Financeiro", icone: Calculator },
      { href: "/admin/precos", rotulo: "Preços e ofertas", icone: Tags },
      { href: "/admin/creditos", rotulo: "Créditos de IA", icone: Wallet },
      { href: "/admin/indicacoes", rotulo: "Indicações", icone: Gift },
    ],
  },
  { titulo: "Comunicação", itens: [{ href: "/admin/emails", rotulo: "E-mails e campanhas", icone: Mail }] },
  {
    titulo: "Inteligência",
    itens: [
      { href: "/admin/ia/feedback", rotulo: "IA", icone: Sparkles },
      { href: "/admin/agente", rotulo: "Kubo", icone: Bot },
      { href: "/admin/equipe-ia", rotulo: "Equipe IA", icone: UsersRound },
    ],
  },
  { titulo: "Segurança", itens: [{ href: "/admin/auditoria", rotulo: "Auditoria", icone: ScrollText }] },
];

function SeloAdmin() {
  return <span className="rounded-full bg-foreground px-2 py-0.5 text-xs font-semibold text-background">Admin</span>;
}

function AlternadorDeTema() {
  const { resolvedTheme, setTheme } = useTheme();
  const [montado, setMontado] = useState(false);
  useEffect(() => setMontado(true), []);
  const escuro = montado && resolvedTheme === "dark";
  return (
    <Button variant="outline" size="icon-sm" aria-label="Alternar tema" title="Alternar tema" onClick={() => setTheme(escuro ? "light" : "dark")}>
      {escuro ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </Button>
  );
}

export function AdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  const caminho = usePathname();
  const [aberto, setAberto] = useState(false);
  const ativo = (href: string) => (href === "/admin" ? caminho === "/admin" || caminho === "/" : caminho.startsWith(href));

  useEffect(() => setAberto(false), [caminho]);

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (evento: KeyboardEvent) => evento.key === "Escape" && setAberto(false);
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberto]);

  return (
    <div className="flex min-h-dvh w-full bg-background bg-app text-foreground">
      {aberto && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" aria-hidden="true" onClick={() => setAberto(false)} />}

      <aside
        id="menu-do-admin"
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex h-dvh w-[248px] flex-col border-r border-border bg-card transition-transform duration-300 lg:translate-x-0",
          aberto ? "translate-x-0" : "invisible -translate-x-full lg:visible"
        )}
      >
        <div className="flex shrink-0 items-center justify-between gap-2 px-5 pb-3 pt-5">
          <Link href="/admin" className="flex items-center gap-2" aria-label="Skubo Admin">
            <Logo size="sm" />
            <SeloAdmin />
          </Link>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" onClick={() => setAberto(false)} aria-label="Fechar menu">
            <X className="h-4 w-4" />
          </Button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4" aria-label="Seções do admin">
          {GRUPOS.map((grupo) => (
            <div key={grupo.titulo ?? "inicio"}>
              {grupo.titulo && <TituloDeGrupo>{grupo.titulo}</TituloDeGrupo>}
              <div className="space-y-0.5">
                {grupo.itens.map((item) => (
                  <ItemDeNavegacao key={item.href} href={item.href} icone={item.icone} rotulo={item.rotulo} ativo={ativo(item.href)} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-2 border-t border-border p-3">
          {email && (
            <p className="truncate px-1 text-xs text-muted-foreground" title={email}>
              {email}
            </p>
          )}
          <div className="flex items-center gap-2">
            <Button asChild variant="outline" size="sm" className="flex-1 gap-1.5">
              <a href={process.env.NEXT_PUBLIC_APP_URL || "/"}>
                Abrir o app <ArrowUpRight className="h-3.5 w-3.5" />
              </a>
            </Button>
            <AlternadorDeTema />
            <Button variant="ghost" size="icon-sm" onClick={() => signOut({ callbackUrl: "/login" })} aria-label="Sair" title="Sair">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col lg:pl-[248px]">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-card px-4 lg:hidden">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setAberto(true)}
            aria-label="Abrir menu"
            aria-expanded={aberto}
            aria-controls="menu-do-admin"
          >
            <Menu className="h-4 w-4" />
          </Button>
          <Link href="/admin" className="flex items-center gap-2" aria-label="Skubo Admin">
            <Logo size="sm" />
            <SeloAdmin />
          </Link>
        </header>
        <main className="mx-auto w-full min-w-0 max-w-[1440px] px-4 py-6 md:px-6 md:py-8">{children}</main>
      </div>
    </div>
  );
}
