import Link from "next/link";
import { cn } from "@/lib/utils";

const FOCO = "rounded-md hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function RodapeLegal({ className, comRegulamento = false, rotuloTermos = "Termos" }: { className?: string; comRegulamento?: boolean; rotuloTermos?: string }) {
  return (
    <footer className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      <span>© {new Date().getFullYear()} Skubo</span>
      <Link href="/termos" className={FOCO}>
        {rotuloTermos}
      </Link>
      <Link href="/privacidade" className={FOCO}>
        Privacidade
      </Link>
      <Link href="/planos" className={FOCO}>
        Planos
      </Link>
      {comRegulamento && (
        <Link href="/indique/regulamento" className={FOCO}>
          Regulamento do Indique e ganhe
        </Link>
      )}
    </footer>
  );
}
