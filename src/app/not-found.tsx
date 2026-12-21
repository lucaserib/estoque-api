import Link from "next/link";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <CascaSolta>
      <div className="space-y-6 text-center">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-semibold text-foreground sm:text-title">Página não encontrada</h1>
          <p className="text-muted-foreground">O endereço que você acessou não existe ou foi movido.</p>
        </div>
        <Button asChild>
          <Link href="/dashboard">Voltar para o início</Link>
        </Button>
      </div>
    </CascaSolta>
  );
}
