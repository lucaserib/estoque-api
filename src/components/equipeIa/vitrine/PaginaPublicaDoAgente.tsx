import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import type { PaginaPublicaDoAgenteDados } from "@/modules/equipeIa/vitrine";

export function PaginaPublicaDoAgente({ dados, destino }: { dados: PaginaPublicaDoAgenteDados; destino: string }) {
  const blocos: Array<[string, string]> = [
    ["O que faz", dados.faz],
    ["O que nunca faz", `Nunca: ${dados.nunca.charAt(0).toLowerCase()}${dados.nunca.slice(1)}`],
    ["Quando trabalha", dados.quando],
    ["Em qual plano vem", dados.planoQueInclui ? `Vem no plano ${dados.planoQueInclui} e no teste grátis de 7 dias, junto com o resto da equipe.` : "Disponível no teste grátis de 7 dias."],
  ];
  return (
    <article className="space-y-10">
      <header className="flex flex-col gap-5 sm:flex-row sm:items-center">
        <span aria-hidden className="grid h-20 w-20 shrink-0 place-items-center rounded-card font-display text-4xl font-bold text-white" style={{ background: dados.cor }}>
          {dados.nome.slice(0, 1)}
        </span>
        <div className="max-w-[60ch]">
          <p className="text-sm font-medium text-muted-foreground">Equipe IA do Skubo</p>
          <h1 className="text-balance font-display text-title font-semibold text-foreground sm:text-display">
            {dados.nome}, {dados.papel.toLowerCase()} para a sua loja no Mercado Livre
          </h1>
          {dados.soSugere && <p className="mt-2 text-sm text-muted-foreground">Por enquanto só sugere. Quem muda é você.</p>}
        </div>
      </header>
      <dl className="grid gap-x-10 gap-y-6 border-y border-divider py-6 sm:grid-cols-2">
        {blocos.map(([titulo, texto]) => (
          <div key={titulo}>
            <dt className="font-display text-lg font-semibold text-foreground">{titulo}</dt>
            <dd className="mt-1 max-w-[56ch] text-base leading-relaxed text-muted-foreground">{texto}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-center gap-3">
        <Link href={destino} className={buttonVariants({ size: "lg" })}>
          Começar grátis
        </Link>
        <Link href="/planos/equipe-ia" className={buttonVariants({ variant: "outline", size: "lg" })}>
          Ver a equipe inteira
        </Link>
      </div>
    </article>
  );
}
