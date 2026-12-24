"use client";

import Link from "next/link";
import { ShoppingCart, Truck } from "lucide-react";
import { StatusPill } from "@/components/ui/status-pill";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { hrefDoEnvio } from "@/modules/reposicao/dominio/quadro";
import { ROTULO_DA_SITUACAO_DO_ENVIO } from "@/modules/reposicao/dominio/textos";
import { TOM_DA_SITUACAO } from "./situacao";
import type { EnvioAbertoDoItem, PrazoDoItem } from "./tipos";

export function LinkDoEnvio({ envio }: { envio: EnvioAbertoDoItem }) {
  return (
    <p className="text-xs text-muted-foreground">
      Envio {envio.numero}: {ROTULO_DA_SITUACAO_DO_ENVIO[envio.situacao].toLowerCase()}.{" "}
      <Link
        href={hrefDoEnvio(envio.id)}
        data-testid="ver-o-envio"
        className="font-medium text-primary underline-offset-2 hover:underline"
      >
        Ver o envio
      </Link>
    </p>
  );
}

function DataAproximada({ motivo, formato }: { motivo: string | null; formato: "linha" | "aberto" }) {
  if (formato === "aberto" || !motivo) {
    return (
      <p data-testid="data-aproximada" className="text-xs text-muted-foreground">
        {motivo ?? "data aproximada"}
      </p>
    );
  }
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            data-testid="data-aproximada"
            className="cursor-help text-left text-xs text-muted-foreground underline decoration-dotted underline-offset-2"
          >
            data aproximada
          </button>
        </TooltipTrigger>
        <TooltipContent className="max-w-[260px] text-xs leading-relaxed">{motivo}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function AgirAte({
  prazo,
  envioAberto,
  formato = "linha",
  destaque = false,
}: {
  prazo: PrazoDoItem | null | undefined;
  envioAberto?: EnvioAbertoDoItem | null;
  formato?: "linha" | "aberto";
  destaque?: boolean;
}) {
  if (!prazo?.agirAte || !prazo.agirAteTexto) {
    return (
      <div className="space-y-1">
        <p className="text-muted-foreground">-</p>
        <p className="text-xs text-muted-foreground">sem data limite</p>
        {envioAberto && <LinkDoEnvio envio={envioAberto} />}
      </div>
    );
  }

  const IconeDaAcao = prazo.acao === "COMPRAR" ? ShoppingCart : Truck;

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span
          data-testid="agir-ate-data"
          className={cn("font-semibold text-foreground", destaque ? "font-display text-xl" : "text-sm")}
        >
          {prazo.agirAteTexto}
        </span>
        {prazo.situacao && prazo.situacaoTexto && (
          <StatusPill tone={TOM_DA_SITUACAO[prazo.situacao]} data-testid="situacao-do-prazo" className="whitespace-nowrap">
            {prazo.situacaoTexto}
          </StatusPill>
        )}
      </div>
      {prazo.acaoTexto && (
        <p data-testid="agir-ate-acao" className="flex items-center gap-1.5 text-xs font-medium text-fg2">
          <IconeDaAcao className="h-3 w-3 shrink-0" />
          {prazo.acaoTexto}
        </p>
      )}
      {prazo.consequencia && (
        <p data-testid="agir-ate-consequencia" className={cn("text-muted-foreground", destaque ? "text-sm" : "text-xs")}>
          {prazo.consequencia}
        </p>
      )}
      {prazo.atraso && (
        <p data-testid="agir-ate-atraso" className={cn("font-medium text-foreground", destaque ? "text-sm" : "text-xs")}>
          {prazo.atraso}
        </p>
      )}
      {prazo.aproximada && <DataAproximada motivo={prazo.motivoDaConfianca} formato={formato} />}
      {envioAberto && <LinkDoEnvio envio={envioAberto} />}
    </div>
  );
}
