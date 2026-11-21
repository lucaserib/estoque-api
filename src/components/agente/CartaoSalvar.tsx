"use client";

import { useState } from "react";
import { AlertTriangle, ArrowRight, Check, Pencil, SkipForward } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CartaoConfirmacao } from "./useConversaKubo";

interface Props {
  cartao: CartaoConfirmacao;
  carregando: boolean;
  aoConfirmar: (opcoes: { substituir: string[]; confirmoAvisos: boolean }) => void;
  aoCorrigir: () => void;
  aoPular: () => void;
}

export function CartaoSalvar({ cartao, carregando, aoConfirmar, aoCorrigir, aoPular }: Props) {
  const [trocar, setTrocar] = useState<Set<string>>(new Set());
  const [conferido, setConferido] = useState(false);
  const alertas = [...cartao.divergencias, ...cartao.avisos];
  const bloqueado = carregando || (cartao.exigeConfirmacaoExtra && !conferido);

  const alternar = (id: string, valor: boolean) =>
    setTrocar((atual) => {
      const novo = new Set(atual);
      if (valor) novo.add(id);
      else novo.delete(id);
      return novo;
    });

  return (
    <section aria-label="Vou salvar" className="rounded-xl border border-primary/30 bg-primary/[0.04] p-3 sm:p-4" data-testid="cartao-salvar">
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-primary">Vou salvar</p>
      <div className="space-y-3">
        {cartao.itens.map((item) => (
          <div key={item.alteracaoId} className="space-y-1.5">
            {cartao.itens.length > 1 && <p className="truncate text-xs font-medium text-muted-foreground">{item.titulo}</p>}
            {item.linhas.map((linha, indice) => (
              <div
                key={`${item.alteracaoId}-${indice}`}
                className={cn(
                  "rounded-lg px-2.5 py-2 text-sm",
                  linha.substitui ? "border border-warning/40 bg-warning/10" : "bg-background/60"
                )}
              >
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="font-medium text-foreground">{linha.rotulo}:</span>
                  <span className="text-muted-foreground">{linha.antes}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" aria-label="vira" />
                  <span className="font-semibold text-foreground">{linha.depois}</span>
                </div>
                {linha.substitui && (
                  <fieldset className="mt-1.5 flex flex-wrap items-center gap-2 text-xs">
                    <legend className="sr-only">Já existe um valor</legend>
                    <span className="text-warning-text">Hoje está {linha.antes}. Trocar?</span>
                    <label className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        name={`troca-${item.alteracaoId}-${indice}`}
                        checked={!trocar.has(item.alteracaoId)}
                        onChange={() => alternar(item.alteracaoId, false)}
                      />
                      Manter
                    </label>
                    <label className="flex cursor-pointer items-center gap-1">
                      <input
                        type="radio"
                        name={`troca-${item.alteracaoId}-${indice}`}
                        checked={trocar.has(item.alteracaoId)}
                        onChange={() => alternar(item.alteracaoId, true)}
                      />
                      Trocar
                    </label>
                  </fieldset>
                )}
              </div>
            ))}
          </div>
        ))}
      </div>
      {alertas.length > 0 && (
        <div className="mt-3 space-y-1.5 rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-sm text-foreground" role="alert">
          {alertas.map((alerta) => (
            <p key={alerta} className="flex gap-1.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-warning-text" />
              <span>{alerta}</span>
            </p>
          ))}
          <label className="flex cursor-pointer items-center gap-2 pt-1 text-sm font-medium">
            <input type="checkbox" checked={conferido} onChange={(e) => setConferido(e.target.checked)} />
            Conferi, pode salvar assim
          </label>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          type="button"
          onClick={() => aoConfirmar({ substituir: [...trocar], confirmoAvisos: conferido })}
          disabled={bloqueado}
          className="min-h-10 flex-1 sm:flex-none"
        >
          <Check className="h-4 w-4" />
          Confirmar
        </Button>
        <Button type="button" variant="outline" onClick={aoCorrigir} disabled={carregando} className="min-h-10">
          <Pencil className="h-4 w-4" />
          Corrigir
        </Button>
        <Button type="button" variant="ghost" onClick={aoPular} disabled={carregando} className="min-h-10">
          <SkipForward className="h-4 w-4" />
          Pular
        </Button>
      </div>
    </section>
  );
}
