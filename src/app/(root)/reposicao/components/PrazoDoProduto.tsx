"use client";

import { emUnidades, porDia } from "@/modules/reposicao/dominio/textos";
import { AgirAte } from "./AgirAte";
import { LinhaDoTempo } from "./LinhaDoTempo";
import type { ItemDaReposicao } from "./tipos";

function estoqueNoFull(item: ItemDaReposicao): string {
  const partes = [`${emUnidades(item.estoqueFullDisponivel)} disponíveis`];
  if (item.estoqueFullEmTransito > 0) {
    partes.push(`${emUnidades(item.estoqueFullEmTransito)} em transferência entre armazéns do ML`);
  }
  if (item.estoqueFullIndisponivel > 0) {
    partes.push(`${emUnidades(item.estoqueFullIndisponivel)} indisponíveis`);
  }
  return partes.join(" · ");
}

export function PrazoDoProduto({ item }: { item: ItemDaReposicao }) {
  const prazo = item.prazo ?? null;
  const envio = prazo?.envio ?? null;
  const temAnuncioFull = item.tipoAnuncio !== "local";
  const temEstoqueNoFull = temAnuncioFull || item.estoqueFull > 0 || item.estoqueFullIndisponivel > 0;

  return (
    <section
      data-testid="prazo-do-produto"
      aria-label="Data limite"
      className="space-y-5 rounded-card border border-border bg-card p-4 shadow-card sm:p-5"
    >
      <div data-testid="agir-ate-detalhe">
        <p className="mb-1 text-xs font-medium text-muted-foreground">Agir até</p>
        <AgirAte prazo={prazo} envioAberto={item.envioAberto} formato="aberto" destaque />
      </div>

      <dl className="grid gap-x-6 gap-y-3 border-t border-divider pt-4 sm:grid-cols-2">
        <div className="min-w-0">
          <dt className="text-xs font-medium text-muted-foreground">Venda por dia</dt>
          <dd data-testid="venda-por-dia" className="text-sm text-foreground">
            Full: {porDia(item.vendaDiaFull ?? 0)} · Galpão: {porDia(item.vendaDiaGalpao ?? 0)}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-xs font-medium text-muted-foreground">Estoque</dt>
          <dd className="text-sm text-foreground">Galpão: {emUnidades(item.estoqueLocal)}</dd>
          {temEstoqueNoFull && <dd className="text-sm text-foreground">Full: {estoqueNoFull(item)}</dd>}
        </div>
        {!envio && prazo && temAnuncioFull && (
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">Envio ao Full</dt>
            <dd className="text-sm text-muted-foreground">Nenhum envio para agendar agora.</dd>
          </div>
        )}
        {envio && (
          <div className="min-w-0" data-testid="envio-do-prazo">
            <dt className="text-xs font-medium text-muted-foreground">Envio ao Full</dt>
            <dd data-testid="quantidade-do-envio" className="text-sm font-semibold text-foreground">
              {emUnidades(envio.quantidade)}
            </dd>
            {envio.faltaNoGalpao > 0 && (
              <dd data-testid="falta-no-galpao" className="text-xs font-medium text-warning-text">
                faltam {emUnidades(envio.faltaNoGalpao)} no galpão para este envio
              </dd>
            )}
          </div>
        )}
      </dl>

      {prazo && prazo.linhaDoTempo.length > 0 && (
        <div className="border-t border-divider pt-4">
          <p className="mb-3 text-xs font-medium text-muted-foreground">Linha do tempo</p>
          <LinhaDoTempo prazo={prazo} />
        </div>
      )}
    </section>
  );
}
