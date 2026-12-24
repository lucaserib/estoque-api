"use client";

import { memo, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { AgirAte } from "./AgirAte";
import { AcoesDoItem, BORDA_DO_STATUS, SeloDeStatus, SeloDeTipo, formatarReais, menorCoberturaEmDias, rupturaPorExtenso, tomDaCobertura } from "./pecas";
import type { ItemDaReposicao } from "./tipos";

function Numero({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{rotulo}</dt>
      <dd className="break-words text-sm font-medium tabular-nums text-foreground">{children}</dd>
    </div>
  );
}

export const ReposicaoCartao = memo(function ReposicaoCartao({
  item,
  onViewDetails,
}: {
  item: ItemDaReposicao;
  onViewDetails: (produtoId: string) => void;
}) {
  const diasRestantes = menorCoberturaEmDias(item);
  const ruptura = rupturaPorExtenso(item);

  return (
    <li
      data-testid="item-da-reposicao"
      data-produto-id={item.produtoId}
      className={cn("space-y-3 px-4 py-4", BORDA_DO_STATUS[item.statusGeral])}
    >
      <div className="min-w-0">
        <p className="break-words font-medium text-foreground">{item.produtoNome}</p>
        <p className="break-words text-sm text-muted-foreground">SKU: {item.sku}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <SeloDeStatus status={item.statusGeral} />
          <SeloDeTipo tipo={item.tipoAnuncio} />
        </div>
      </div>

      <div data-testid="agir-ate" className="rounded-lg bg-muted/60 p-3">
        <p className="mb-1 text-xs font-medium text-muted-foreground">Agir até</p>
        <AgirAte prazo={item.prazo} envioAberto={item.envioAberto} formato="aberto" />
      </div>

      <dl className="grid grid-cols-2 gap-x-4 gap-y-2">
        <Numero rotulo="Estoque local">{item.estoqueLocal}</Numero>
        <Numero rotulo="Estoque Full">
          {item.estoqueFull > 0 ? (
            <>
              {item.estoqueFull}
              {item.estoqueFullIndisponivel > 0 && (
                <span className="font-normal text-muted-foreground"> +{item.estoqueFullIndisponivel} indisp.</span>
              )}
            </>
          ) : (
            "-"
          )}
        </Numero>
        <Numero rotulo="Dias rest.">
          {diasRestantes === null ? "-" : <span className={tomDaCobertura(diasRestantes)}>{diasRestantes}d</span>}
          {ruptura && <span className="font-normal text-muted-foreground"> ruptura {ruptura}</span>}
        </Numero>
        <Numero rotulo="Média/Dia">{item.mediaDiaria.toFixed(1)}</Numero>
        <Numero rotulo="Repor Full">
          {item.reposicaoFull?.necessaria ? `${item.reposicaoFull.quantidadeSugerida} un.` : "-"}
        </Numero>
        <Numero rotulo="Comprar">
          {item.reposicaoLocal.necessaria ? `${item.reposicaoLocal.quantidadeSugerida} un.` : "-"}
        </Numero>
        <Numero rotulo="Custo total">
          {item.custoIndefinido ? (
            <Link href={`/produtos/${item.produtoId}`} className="text-warning-text underline underline-offset-2">
              Custo não definido
            </Link>
          ) : (
            formatarReais(item.custoTotalReposicao)
          )}
        </Numero>
      </dl>

      <AcoesDoItem item={item} onViewDetails={onViewDetails} className="justify-between" />
    </li>
  );
});
