"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { ALTURA_CENA, LARGURA_CENA } from "@/components/equipeIa/cena/projetar";
import { cn } from "@/lib/utils";

const CenaDaEntrada = dynamic(() => import("./CenaDaEntrada"), { ssr: false });

export const PROVAS_DA_ENTRADA = [
  "Mercado Livre e Bling sincronizados com o estoque local",
  "Custo médio por entrada e lucro de verdade em cada venda",
  "Reposição projetada sobre a venda real",
];

function useTelaLarga(): boolean {
  const [larga, setLarga] = useState(false);
  useEffect(() => {
    const consulta = window.matchMedia("(min-width: 1024px)");
    const atualizar = () => setLarga(consulta.matches);
    atualizar();
    consulta.addEventListener("change", atualizar);
    return () => consulta.removeEventListener("change", atualizar);
  }, []);
  return larga;
}

export interface OfertaNoPainel {
  titulo: string;
  subtitulo: string;
  provas: string[];
}

export function PainelDaEntrada({ oferta = null }: { oferta?: OfertaNoPainel | null }) {
  const larga = useTelaLarga();
  const provas = oferta?.provas ?? PROVAS_DA_ENTRADA;
  return (
    <aside className="sticky top-0 hidden h-dvh flex-1 self-start p-4 lg:flex">
      <div className="relative flex w-full flex-col gap-6 overflow-hidden rounded-[24px] border border-border bg-gradient-to-b from-primary-soft to-card px-11 pb-9 pt-11 dark:bg-card dark:bg-[radial-gradient(700px_360px_at_30%_0%,hsl(var(--primary)/0.18),transparent_70%)]">
        <div className="max-w-[560px]">
          <h2 className={cn("text-balance font-display font-semibold text-foreground", oferta ? "text-title [@media(min-height:800px)]:xl:text-display" : "text-display")}>{oferta?.titulo ?? "O estoque e o lucro da sua loja, num cubo só."}</h2>
          {oferta && <p className="mt-3 text-base text-fg2" data-testid="preco-da-entrada">{oferta.subtitulo}</p>}
        </div>
        <figure role="img" aria-label="Escritório da equipe de IA do Skubo" className="flex min-h-0 flex-1 items-center justify-center">
          {oferta ? (
            <div className="flex h-full max-w-[min(100%,700px)] items-center" style={{ aspectRatio: `${LARGURA_CENA} / ${ALTURA_CENA}` }}>
              <div className="w-full">{larga && <CenaDaEntrada />}</div>
            </div>
          ) : (
            <div className="w-full max-w-[700px]">{larga && <CenaDaEntrada />}</div>
          )}
        </figure>
        <ul className="grid gap-x-8 gap-y-3 text-sm text-fg2 xl:grid-cols-2">
          {provas.map((prova) => (
            <li key={prova} className="flex items-start gap-3">
              <span aria-hidden className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              <span>{prova}</span>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );
}
