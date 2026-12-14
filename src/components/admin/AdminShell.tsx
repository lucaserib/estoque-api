"use client";

import { useEffect, useRef } from "react";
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
  ScrollText,
  Sparkles,
  Tags,
  UserRound,
  UsersRound,
  Wallet,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";

const NAVEGACAO = [
  { href: "/admin", rotulo: "Visão geral", icone: LayoutDashboard },
  { href: "/admin/contas", rotulo: "Contas", icone: Building2 },
  { href: "/admin/usuarios", rotulo: "Usuários", icone: UserRound },
  { href: "/admin/pagamentos", rotulo: "Assinaturas e pagamentos", icone: CreditCard },
  { href: "/admin/receita", rotulo: "Receita", icone: Landmark },
  { href: "/admin/creditos", rotulo: "Créditos de IA", icone: Wallet },
  { href: "/admin/indicacoes", rotulo: "Indicações", icone: Gift },
  { href: "/admin/emails", rotulo: "E-mails e campanhas", icone: Mail },
  { href: "/admin/precos", rotulo: "Preços e ofertas", icone: Tags },
  { href: "/admin/financeiro", rotulo: "Financeiro", icone: Calculator },
  { href: "/admin/auditoria", rotulo: "Auditoria", icone: ScrollText },
  { href: "/admin/ia/feedback", rotulo: "IA", icone: Sparkles },
  { href: "/admin/agente", rotulo: "Kubo", icone: Bot },
  { href: "/admin/equipe-ia", rotulo: "Equipe IA", icone: UsersRound },
];

export function AdminShell({ email, children }: { email: string; children: React.ReactNode }) {
  const caminho = usePathname();
  const ativo = (href: string) => (href === "/admin" ? caminho === "/admin" || caminho === "/" : caminho.startsWith(href));
  const menu = useRef<HTMLElement>(null);

  useEffect(() => {
    menu.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [caminho]);

  return (
    <div className="min-h-screen bg-background bg-app text-foreground">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-card/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-4 px-4 sm:px-6">
          <Link href="/admin" className="flex items-center gap-2" aria-label="Skubo Admin">
            <Logo size="sm" />
            <span className="rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary-foreground">
              Admin
            </span>
          </Link>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden text-xs text-muted-foreground md:inline">{email}</span>
            <a
              href={process.env.NEXT_PUBLIC_APP_URL || "/"}
              className="hidden items-center gap-1 rounded-xl px-3 py-2 text-sm text-fg2 hover:bg-muted sm:flex"
            >
              Abrir o app <ArrowUpRight className="h-3.5 w-3.5" />
            </a>
            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="rounded-xl p-2 text-fg2 hover:bg-muted"
              aria-label="Sair"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
        <nav ref={menu} className="mx-auto flex max-w-[1440px] items-center gap-1 overflow-x-auto px-4 pb-2 sm:px-6" aria-label="Seções do admin">
          {NAVEGACAO.map(({ href, rotulo, icone: Icone }) => (
            <Link
              key={href}
              href={href}
              title={rotulo}
              aria-label={rotulo}
              aria-current={ativo(href) ? "page" : undefined}
              className={cn(
                "flex items-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm transition-colors",
                ativo(href) ? "bg-primary/10 font-semibold text-primary" : "text-fg2 hover:bg-muted hover:text-foreground"
              )}
            >
              <Icone className="h-4 w-4" />
              <span className="hidden md:inline">{rotulo}</span>
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8">{children}</main>
    </div>
  );
}
