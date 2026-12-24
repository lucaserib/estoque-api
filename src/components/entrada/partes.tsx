import Link from "next/link";
import { cn } from "@/lib/utils";

export function TituloDaEntrada({ titulo, subtitulo, chamada }: { titulo: string; subtitulo?: React.ReactNode; chamada?: string | null }) {
  return (
    <div>
      <h1 className="font-display text-2xl font-semibold text-foreground sm:text-title">{titulo}</h1>
      {chamada && (
        <p className="mt-2 text-sm font-medium text-fg2 lg:hidden" data-testid="chamada-da-entrada">
          {chamada}
        </p>
      )}
      {subtitulo && <p className="mt-2 text-sm text-muted-foreground">{subtitulo}</p>}
    </div>
  );
}

export function DivisorDaEntrada({ texto }: { texto: string }) {
  return (
    <div className="my-6 flex items-center gap-3 text-xs text-muted-foreground">
      <span aria-hidden className="h-px flex-1 bg-border" />
      {texto}
      <span aria-hidden className="h-px flex-1 bg-border" />
    </div>
  );
}

export function LinkDaEntrada({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-md font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        className
      )}
    >
      {children}
    </Link>
  );
}
