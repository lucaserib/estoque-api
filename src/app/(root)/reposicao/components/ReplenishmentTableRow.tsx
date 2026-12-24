"use client";

import { memo } from "react";
import Link from "next/link";
import { ShoppingCart, TrendingUp, Truck } from "lucide-react";
import { DataTableCell, DataTableRow } from "@/components/ui/data-table";
import { AgirAte } from "./AgirAte";
import { AcoesDoItem, BORDA_DO_STATUS, ExplicarSugestao, SeloDeStatus, SeloDeTipo, formatarReais, menorCoberturaEmDias, rupturaPorExtenso, tomDaCobertura } from "./pecas";
import type { ItemDaReposicao } from "./tipos";

interface ReplenishmentTableRowProps {
  item: ItemDaReposicao;
  onViewDetails: (produtoId: string) => void;
}

export const ReplenishmentTableRow = memo(function ReplenishmentTableRow({
  item,
  onViewDetails,
}: ReplenishmentTableRowProps) {
  const diasRestantes = menorCoberturaEmDias(item);
  const ruptura = rupturaPorExtenso(item);

  return (
    <DataTableRow
      className={BORDA_DO_STATUS[item.statusGeral]}
      data-testid="item-da-reposicao"
      data-produto-id={item.produtoId}
    >
      <DataTableCell sticky className="z-20 min-w-[11rem] max-w-[17rem] py-3 pl-4">
        <p className="break-words font-medium text-foreground">{item.produtoNome}</p>
        <p className="break-words text-sm text-muted-foreground">SKU: {item.sku}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <SeloDeStatus status={item.statusGeral} />
          <SeloDeTipo tipo={item.tipoAnuncio} />
        </div>
      </DataTableCell>

      <DataTableCell data-testid="agir-ate" className="min-w-[15rem] max-w-[21rem] py-3">
        <AgirAte prazo={item.prazo} envioAberto={item.envioAberto} formato="linha" />
        <ExplicarSugestao item={item} className="-ml-2 mt-1" />
      </DataTableCell>

      <DataTableCell numeric>
        <span className="font-medium text-foreground">{item.estoqueLocal}</span>
      </DataTableCell>

      <DataTableCell numeric>
        {item.estoqueFull > 0 ? (
          <div className="flex flex-col items-end">
            <span className="font-medium text-info">{item.estoqueFull}</span>
            {item.estoqueFullIndisponivel > 0 && (
              <span className="text-xs text-muted-foreground">+{item.estoqueFullIndisponivel} indisp.</span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </DataTableCell>

      <DataTableCell numeric>
        <div className="flex flex-col items-end">
          {diasRestantes === null ? (
            <span className="text-muted-foreground">-</span>
          ) : (
            <span className={tomDaCobertura(diasRestantes)}>{diasRestantes}d</span>
          )}
          {ruptura && <span className="text-xs text-muted-foreground">ruptura {ruptura}</span>}
        </div>
      </DataTableCell>

      <DataTableCell numeric>
        <div className="flex items-center justify-end gap-1">
          <TrendingUp className="h-3 w-3 text-muted-foreground" />
          <span className="text-sm font-medium text-foreground">{item.mediaDiaria.toFixed(1)}</span>
        </div>
      </DataTableCell>

      <DataTableCell numeric>
        {item.reposicaoFull?.necessaria ? (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              <Truck className="h-3 w-3 text-info" />
              <span className="font-medium text-info">{item.reposicaoFull.quantidadeSugerida}</span>
            </div>
            {item.reposicaoFull.custoTotal > 0 && (
              <span className="text-xs text-muted-foreground">{formatarReais(item.reposicaoFull.custoTotal)}</span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </DataTableCell>

      <DataTableCell numeric>
        {item.reposicaoLocal.necessaria ? (
          <div className="flex flex-col items-end gap-1">
            <div className="flex items-center gap-1">
              <ShoppingCart className="h-3 w-3 text-warning-text" />
              <span className="font-medium text-warning-text">{item.reposicaoLocal.quantidadeSugerida}</span>
            </div>
            {item.custoIndefinido ? (
              <Link href={`/produtos/${item.produtoId}`} className="text-xs text-warning-text underline underline-offset-2">
                Custo não definido
              </Link>
            ) : (
              <span className="text-xs text-muted-foreground">{formatarReais(item.reposicaoLocal.custoTotal)}</span>
            )}
          </div>
        ) : (
          <span className="text-muted-foreground">-</span>
        )}
      </DataTableCell>

      <DataTableCell className="sticky right-0 z-20 border-l border-border bg-card py-3 pr-4 group-hover:bg-accent">
        <AcoesDoItem item={item} onViewDetails={onViewDetails} comExplicacao={false} className="flex-nowrap justify-end" />
      </DataTableCell>
    </DataTableRow>
  );
});
