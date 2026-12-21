import Link from "next/link";
import { Logo } from "@/components/brand/Logo";
import { CapturaOrigem } from "@/components/publico/CapturaOrigem";
import { ConsentimentoCookies } from "@/components/publico/ConsentimentoCookies";
import { RodapeLegal } from "@/components/publico/RodapeLegal";
import { cn } from "@/lib/utils";
import { obterOfertaComEquipe } from "@/modules/comercial/ofertaComEquipe";
import { PainelDaEntrada } from "./PainelDaEntrada";

export async function CascaDaEntrada({ children, painel = true }: { children: React.ReactNode; painel?: boolean }) {
  const oferta = painel ? await obterOfertaComEquipe() : null;
  return (
    <div className="flex min-h-dvh w-full bg-background">
      <CapturaOrigem />
      <div className={cn("flex min-w-0 flex-1 flex-col px-5 pt-6 sm:px-10", painel && "lg:max-w-[45%] lg:basis-[45%] lg:px-12 xl:px-16")}>
        <Link href="/planos" aria-label="Skubo" className="self-start rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background">
          <Logo size="sm" />
        </Link>
        <main className="flex flex-1 flex-col py-8">
          <div className="mx-auto my-auto w-full max-w-[384px] has-[[data-alinhar=topo]]:my-0">{children}</div>
        </main>
        <RodapeLegal className="pb-6" />
        <ConsentimentoCookies classeDaBarra={painel ? "lg:right-auto lg:w-[45%]" : undefined} />
      </div>
      {painel && <PainelDaEntrada oferta={oferta && { titulo: oferta.frase, subtitulo: oferta.preco, provas: oferta.frentes.map((f) => f.resumo) }} />}
    </div>
  );
}
