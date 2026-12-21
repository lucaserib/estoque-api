import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { RodapeLegal } from "./RodapeLegal";

export function CascaSolta({ children, largura = "max-w-lg", alinhar = "centro", acao }: { children: React.ReactNode; largura?: string; alinhar?: "centro" | "topo"; acao?: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <header className="flex items-center justify-between gap-3 px-5 pt-6 sm:px-10">
        <Link href="/" aria-label="Skubo" className="inline-flex rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          <Logo size="sm" />
        </Link>
        {acao}
      </header>
      <main className="flex flex-1 flex-col px-5 py-10 sm:px-10">
        <div className={cn("mx-auto w-full", largura, alinhar === "centro" && "my-auto")}>{children}</div>
      </main>
      <RodapeLegal className="px-5 pb-6 sm:px-10" />
    </div>
  );
}
