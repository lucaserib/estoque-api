"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MessageSquare, X } from "lucide-react";
import { PrazosDoBeto } from "@/components/reposicao/PrazosDoBeto";
import type { AgenteNaSala, PropostaPublica } from "@/modules/equipeIa/sala";
import type { CaminhoDoErro } from "./cena/estados";
import { FormaDoEstado, TEXTO_DO_ESTADO } from "./EstadoDoAgente";
import { ControlesDoAgente } from "./ControlesDoAgente";
import { ItemDaProposta } from "./PaineisDaSala";

export function linhaDoAgora(agente: Pick<AgenteNaSala, "estado" | "trabalhoAtual">, noBalcao: boolean): string {
  if (agente.estado === "TRABALHANDO") return agente.trabalhoAtual ?? TEXTO_DO_ESTADO.TRABALHANDO;
  if (agente.estado === "ESPERANDO") return noBalcao ? "no balcão, esperando você" : TEXTO_DO_ESTADO.ESPERANDO;
  return TEXTO_DO_ESTADO[agente.estado];
}

export interface PropsPainelAgente {
  agente: AgenteNaSala;
  podeConfigurar: boolean;
  aoFechar: () => void;
  embutido?: boolean;
  propostas?: PropostaPublica[] | null;
  noBalcao?: boolean;
  caminho?: CaminhoDoErro | null;
  aoFalar?: (nome: string) => void;
}

export function PainelAgente({ agente, podeConfigurar, aoFechar, embutido = false, propostas = null, noBalcao = false, caminho = null, aoFalar }: PropsPainelAgente) {
  const ehKubo = agente.id === "kubo";
  const abertas = (propostas ?? []).filter((p) => p.agente === agente.id);

  return (
    <section aria-labelledby="titulo-agente" className={embutido ? "p-5" : "rounded-card border border-border/80 bg-card p-4 shadow-card"}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 id="titulo-agente" className="font-display text-lg font-semibold text-foreground">
            {agente.nome}
          </h2>
          <p className="text-sm text-muted-foreground">{agente.papel}</p>
        </div>
        <button type="button" onClick={aoFechar} aria-label="Fechar" className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-muted">
          <X className="h-4 w-4" />
        </button>
      </div>

      <p data-agora className="mt-3 flex flex-wrap items-center gap-1.5 rounded-lg bg-muted/60 px-3 py-2 text-sm">
        <FormaDoEstado estado={agente.estado} />
        <span className="text-muted-foreground">Agora:</span>
        <span className="font-semibold text-foreground">{linhaDoAgora(agente, noBalcao)}</span>
        {agente.estado === "ERRO" && caminho && (
          <Link href={caminho.href} className="font-medium text-destructive-text underline-offset-4 hover:underline">
            {caminho.texto}
          </Link>
        )}
      </p>

      {aoFalar && (
        <Button variant="outline"
          type="button"
          onClick={() => aoFalar(agente.nome)}
          className="mt-3 gap-2">
          <MessageSquare className="h-4 w-4" aria-hidden /> Falar com {agente.nome}
        </Button>
      )}

      <div className="mt-4">
        <h3 className="text-sm font-semibold text-foreground">
          Esperando você {abertas.length > 0 && <span className="font-normal text-muted-foreground">({abertas.length})</span>}
        </h3>
        {propostas === null ? (
          <p className="mt-1 text-sm text-muted-foreground">Carregando as propostas…</p>
        ) : abertas.length === 0 ? (
          <p className="mt-1 text-sm text-muted-foreground">Nada de {agente.nome} esperando você agora.</p>
        ) : (
          <ul className="mt-1 divide-y divide-divider">
            {abertas.map((proposta) => (
              <li key={proposta.id} className="py-3">
                <ItemDaProposta proposta={proposta} cor={agente.cor} />
              </li>
            ))}
          </ul>
        )}
      </div>

      {agente.id === "beto" && <PrazosDoBeto />}

      <p className="mt-4 text-sm text-foreground">{agente.faz}</p>

      {!ehKubo && (
        <div className="mt-4">
          <ControlesDoAgente agente={agente} podeConfigurar={podeConfigurar} />
        </div>
      )}

      <div className="mt-4 rounded-lg bg-muted/60 p-3">
        <p className="text-sm font-semibold text-foreground">Nunca faz sem você</p>
        <p className="text-sm text-muted-foreground">{agente.nunca}</p>
      </div>
      <div className="mt-3">
        <p className="text-sm font-semibold text-foreground">Hoje</p>
        <p className="text-sm text-muted-foreground">{agente.hoje}</p>
      </div>
      <Link href={`/equipe-ia/agentes/${agente.id}`} className="mt-4 inline-flex min-h-[40px] items-center text-sm font-medium text-primary underline-offset-4 hover:underline">
        Ver a página de {agente.nome}
      </Link>
    </section>
  );
}
