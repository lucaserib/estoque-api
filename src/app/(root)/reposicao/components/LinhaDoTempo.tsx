import { cn } from "@/lib/utils";
import type { PontoDaLinhaDoTempo, PrazoDoItem } from "./tipos";

const PONTO_DA_ACAO: Record<NonNullable<PrazoDoItem["acao"]>, PontoDaLinhaDoTempo["ponto"]> = {
  COMPRAR: "COMPRAR_ATE",
  AGENDAR_ENVIO: "AGENDAR_ATE",
};

function corDoPonto(ponto: PontoDaLinhaDoTempo["ponto"], daAcao: boolean): { marca: string; rotulo: string } {
  if (ponto === "ACABA") return { marca: "border-destructive bg-destructive", rotulo: "text-destructive-text" };
  if (daAcao) return { marca: "border-primary bg-primary", rotulo: "text-primary" };
  if (ponto === "HOJE") return { marca: "border-muted-foreground bg-muted-foreground", rotulo: "text-muted-foreground" };
  return { marca: "border-muted-foreground/60 bg-card", rotulo: "text-muted-foreground" };
}

export function LinhaDoTempo({ prazo }: { prazo: PrazoDoItem }) {
  const pontos = prazo.linhaDoTempo;
  if (pontos.length === 0) return null;
  const pontoDaAcao = prazo.acao ? PONTO_DA_ACAO[prazo.acao] : null;

  return (
    <ol
      data-testid="linha-do-tempo"
      aria-label="Linha do tempo da reposição"
      className="grid gap-4 lg:grid-flow-col lg:auto-cols-fr lg:gap-3"
    >
      {pontos.map((ponto, indice) => {
        const cor = corDoPonto(ponto.ponto, ponto.ponto === pontoDaAcao);
        const ultimo = indice === pontos.length - 1;
        return (
          <li
            key={`${ponto.ponto}-${ponto.dia}`}
            data-ponto={ponto.ponto}
            data-dia={ponto.dia}
            className="relative min-w-0 pl-6 lg:pl-0 lg:pt-6"
          >
            {!ultimo && (
              <span
                aria-hidden="true"
                className="absolute -bottom-4 left-1.5 top-4 w-px bg-border lg:-right-3 lg:bottom-auto lg:left-3 lg:top-1.5 lg:h-px lg:w-auto"
              />
            )}
            <span
              aria-hidden="true"
              className={cn("absolute left-0 top-1 h-3 w-3 rounded-full border-2 lg:top-0", cor.marca)}
            />
            <p className={cn("text-xs font-medium", cor.rotulo)}>{ponto.rotulo}</p>
            <p className="text-sm font-semibold text-foreground">{ponto.data}</p>
            <p className="mt-0.5 break-words text-xs text-muted-foreground">{ponto.frase}</p>
          </li>
        );
      })}
    </ol>
  );
}
