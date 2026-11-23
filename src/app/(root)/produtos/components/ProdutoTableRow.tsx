"use client";

import React, { memo } from "react";
import Link from "next/link";
import { FaTrash, FaEdit, FaEye, FaLink, FaWarehouse } from "react-icons/fa";
import { AlertTriangle, Archive, ArchiveRestore, TrendingUp, Loader2 } from "lucide-react";
import { Produto } from "../types";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DataTableCell, DataTableRow } from "@/components/ui/data-table";
import { StatusPill } from "@/components/ui/status-pill";
import { ProductImage } from "@/components/ui/product-image";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { InlineStockAdjust } from "./InlineStockAdjust";
import type { Pendencia } from "@/lib/pendencias";
import { ROTULO_ESTADO, type EstadoProduto } from "@/modules/catalogo/estadosProduto";
import { BotaoResolverComKubo } from "@/components/agente/BotaoResolverComKubo";
import { chavePerguntaDaPendencia, kuboResolvePendencia } from "@/components/agente/eventos";

interface ArmazemOption {
  id: string;
  nome: string;
}

interface ProdutoTableRowProps {
  produto: Produto;
  stockQuantity?: number;
  stockMinimum?: number;
  isLoadingStock: boolean;
  replenishmentStatus?: "ok" | "atencao" | "critico";
  armazens: ArmazemOption[];
  selected: boolean;
  pendencias?: Pendencia[];
  estado?: EstadoProduto | null;
  estadoMotivo?: string | null;
  inativoNoBling?: boolean;
  foraDeLinha?: boolean;
  onAlternarForaDeLinha?: (id: string, foraDeLinha: boolean) => void;
  onToggleSelected: (id: string) => void;
  onDelete: (id: string) => void;
  onEdit: (produto: Produto) => void;
  onViewSuppliers: (produto: Produto) => void;
  onViewStock: (produto: Produto) => void;
  onViewReplenishment: (produto: Produto) => void;
  onStockAdjusted: () => void;
}

const TONE_POR_SEVERIDADE: Record<
  Pendencia["severidade"],
  "critical" | "warning" | "neutral"
> = {
  critica: "critical",
  atencao: "warning",
  informativa: "neutral",
};

const STATUS_BORDER: Record<"ok" | "atencao" | "critico", string> = {
  critico: "border-l-[3px] border-l-destructive",
  atencao: "border-l-[3px] border-l-warning",
  ok: "border-l-[3px] border-l-transparent",
};

const TOM_ESTADO: Record<EstadoProduto, "success" | "info" | "warning" | "neutral" | "critical"> = {
  NOVO: "info",
  ATIVO: "success",
  PARADO: "warning",
  SEM_ANUNCIO: "neutral",
  FORA_DE_LINHA: "neutral",
};

const actionButtonClass =
  "h-8 w-8 p-0 text-muted-foreground hover:text-foreground hover:bg-accent";

export const ProdutoTableRow = memo<ProdutoTableRowProps>(
  ({
    produto,
    stockQuantity,
    stockMinimum,
    isLoadingStock,
    replenishmentStatus,
    armazens,
    selected,
    pendencias = [],
    estado = null,
    estadoMotivo = null,
    inativoNoBling = false,
    foraDeLinha = false,
    onAlternarForaDeLinha,
    onToggleSelected,
    onDelete,
    onEdit,
    onViewSuppliers,
    onViewStock,
    onViewReplenishment,
    onStockAdjusted,
  }) => {
    const isCritical = replenishmentStatus === "critico";
    const isAttention = replenishmentStatus === "atencao";

    const getStockTone = () => {
      if (stockQuantity === undefined || stockQuantity === 0) return "critical";
      if (stockMinimum !== undefined && stockQuantity <= stockMinimum)
        return "warning";
      return "success";
    };

    return (
      <DataTableRow
        className={cn(
          "group",
          STATUS_BORDER[replenishmentStatus ?? "ok"]
        )}
      >
        <DataTableCell className="pl-4">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggleSelected(produto.id)}
            aria-label={`Selecionar ${produto.nome}`}
          />
        </DataTableCell>

        <DataTableCell>
          <ProductImage src={produto.imagemUrl} alt={produto.nome} size={40} />
        </DataTableCell>

        <DataTableCell emphasis sticky>
          <div className="flex items-center gap-2">
            {isCritical && (
              <AlertTriangle className="h-4 w-4 text-destructive-text flex-shrink-0" />
            )}
            {isAttention && !isCritical && (
              <AlertTriangle className="h-4 w-4 text-warning-text flex-shrink-0" />
            )}
            <div className="min-w-0">
              <p className="truncate">{produto.nome}</p>
              <p className="flex flex-wrap items-center gap-1.5 text-xs font-normal text-muted-foreground">
                {produto.sku}
                {estado && estado !== "ATIVO" && (
                  <span title={estadoMotivo ?? undefined}>
                    <StatusPill tone={TOM_ESTADO[estado]} className="px-2 py-0.5 text-[11px]">
                      {ROTULO_ESTADO[estado]}
                    </StatusPill>
                  </span>
                )}
                {inativoNoBling && (
                  <span title="O produto está inativo no Bling. Se ainda vende, o Skubo continua tratando como vivo.">
                    <StatusPill tone="neutral" className="px-2 py-0.5 text-[11px]">
                      inativo no Bling
                    </StatusPill>
                  </span>
                )}
              </p>
            </div>
          </div>
        </DataTableCell>

        <DataTableCell className="text-muted-foreground">
          {produto.fornecedorPrincipal ? (
            <span>
              {produto.fornecedorPrincipal.nome}
              {typeof produto.fornecedorPrincipal.prazoEntregaDias ===
                "number" &&
                ` · ${produto.fornecedorPrincipal.prazoEntregaDias} dias`}
            </span>
          ) : (
            <span className="text-sm">Sem fornecedor</span>
          )}
        </DataTableCell>

        <DataTableCell>
          {isLoadingStock ? (
            <div className="flex items-center">
              <Loader2 className="h-4 w-4 animate-spin mr-1 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">Carregando...</span>
            </div>
          ) : stockQuantity !== undefined ? (
            <div className="flex items-center gap-1">
              <StatusPill tone={getStockTone()}>{stockQuantity}</StatusPill>
              {stockMinimum !== undefined &&
                stockQuantity <= stockMinimum &&
                stockQuantity > 0 && (
                  <span title="Estoque abaixo do nível mínimo">
                    <AlertTriangle className="h-4 w-4 text-warning-text" />
                  </span>
                )}
              <InlineStockAdjust
                produtoId={produto.id}
                armazens={armazens}
                currentTotal={stockQuantity}
                onAdjusted={onStockAdjusted}
              />
            </div>
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          )}
        </DataTableCell>

        <DataTableCell numeric>
          {produto._mlEstoqueFull ? (
            <span className="font-medium text-info tabular-nums">
              {produto._mlEstoqueFull}
            </span>
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          )}
        </DataTableCell>

        <DataTableCell numeric>
          {produto._mlTotalVendas ? (
            <span className="font-medium text-foreground tabular-nums">
              {produto._mlTotalVendas}
            </span>
          ) : (
            <span className="text-muted-foreground text-sm">-</span>
          )}
        </DataTableCell>

        <DataTableCell className="text-muted-foreground">
          {produto.custoMedio ? formatBRL(produto.custoMedio) : "Não definido"}
        </DataTableCell>

        <DataTableCell>
          {pendencias.length === 0 ? (
            <span className="text-xs text-muted-foreground">-</span>
          ) : (
            <div
              className="flex flex-wrap gap-1"
              title={pendencias.map((p) => p.mensagem).join("\n")}
            >
              {pendencias.slice(0, 3).map((p) => (
                <StatusPill key={p.codigo} tone={TONE_POR_SEVERIDADE[p.severidade]}>
                  {p.codigo}
                </StatusPill>
              ))}
              {pendencias.length > 3 && (
                <StatusPill tone="neutral">+{pendencias.length - 3}</StatusPill>
              )}
              {(() => {
                const resolvivel = pendencias.find((p) => kuboResolvePendencia(p.codigo));
                const chave = resolvivel ? chavePerguntaDaPendencia(resolvivel.codigo, produto.id) : null;
                return chave ? <BotaoResolverComKubo perguntaChave={chave} rotulo="Resolver" variant="ghost" className="h-6 px-1.5 text-xs text-primary" /> : null;
              })()}
            </div>
          )}
        </DataTableCell>

        <DataTableCell className="pr-4 text-right">
          <div className="flex justify-end items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <Button
              asChild
              variant="ghost"
              size="sm"
              className={actionButtonClass}
              title="Ver ficha do produto"
            >
              <Link href={`/produtos/${produto.id}`}>
                <FaEye className="w-4 h-4" />
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(produto)}
              className={actionButtonClass}
              title="Editar produto"
            >
              <FaEdit className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onViewSuppliers(produto)}
              className={actionButtonClass}
              title="Fornecedores"
            >
              <FaLink className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onViewStock(produto)}
              className={actionButtonClass}
              title="Estoque por armazém"
            >
              <FaWarehouse className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onViewReplenishment(produto)}
              className={actionButtonClass}
              title="Sugestão de Reposição"
            >
              <TrendingUp className="w-4 h-4" />
            </Button>
            {onAlternarForaDeLinha && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onAlternarForaDeLinha(produto.id, !foraDeLinha)}
                className={actionButtonClass}
                title={foraDeLinha ? "Voltar para a linha" : "Marcar como fora de linha"}
                aria-label={foraDeLinha ? "Voltar para a linha" : "Marcar como fora de linha"}
              >
                {foraDeLinha ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onDelete(produto.id)}
              className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive-text hover:bg-destructive/10"
              title="Excluir produto"
            >
              <FaTrash className="w-4 h-4" />
            </Button>
          </div>
        </DataTableCell>
      </DataTableRow>
    );
  },
  (prevProps, nextProps) => {
    return (
      prevProps.produto.id === nextProps.produto.id &&
      prevProps.produto.nome === nextProps.produto.nome &&
      prevProps.produto.sku === nextProps.produto.sku &&
      prevProps.produto.imagemUrl === nextProps.produto.imagemUrl &&
      prevProps.produto.fornecedorPrincipal?.nome ===
        nextProps.produto.fornecedorPrincipal?.nome &&
      prevProps.produto.fornecedorPrincipal?.prazoEntregaDias ===
        nextProps.produto.fornecedorPrincipal?.prazoEntregaDias &&
      prevProps.produto.custoMedio === nextProps.produto.custoMedio &&
      prevProps.produto._mlEstoqueFull === nextProps.produto._mlEstoqueFull &&
      prevProps.produto._mlTotalVendas === nextProps.produto._mlTotalVendas &&
      prevProps.stockQuantity === nextProps.stockQuantity &&
      prevProps.stockMinimum === nextProps.stockMinimum &&
      prevProps.isLoadingStock === nextProps.isLoadingStock &&
      prevProps.replenishmentStatus === nextProps.replenishmentStatus &&
      prevProps.selected === nextProps.selected &&
      prevProps.estado === nextProps.estado &&
      prevProps.inativoNoBling === nextProps.inativoNoBling &&
      prevProps.foraDeLinha === nextProps.foraDeLinha &&
      (prevProps.pendencias ?? [])
        .map((p) => p.codigo)
        .join(",") ===
        (nextProps.pendencias ?? []).map((p) => p.codigo).join(",")
    );
  }
);

ProdutoTableRow.displayName = "ProdutoTableRow";
