import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { CapturaOrigem } from "@/components/publico/CapturaOrigem";
import { ConsentimentoCookies } from "@/components/publico/ConsentimentoCookies";
import { RodapeLegal } from "@/components/publico/RodapeLegal";
import { Button } from "@/components/ui/button";

export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <CapturaOrigem />
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <Link href="/planos" aria-label="Skubo" className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
            <Logo size="sm" />
          </Link>
          <nav className="flex items-center gap-2">
            <Button asChild variant="ghost">
              <Link href="/login">Entrar</Link>
            </Button>
            <Button asChild>
              <Link href="/register">Começar grátis</Link>
            </Button>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:py-12">{children}</main>
      <div className="border-t border-border">
        <RodapeLegal comRegulamento rotuloTermos="Termos de uso" className="mx-auto w-full max-w-5xl px-4 py-6" />
      </div>
      <ConsentimentoCookies />
    </div>
  );
}
