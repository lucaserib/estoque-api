"use client";

import { AlertCircle, AlertTriangle, CheckCircle, ListPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StatusPill } from "@/components/ui/status-pill";
import { BotaoExplicarIa } from "@/components/ia/BotaoExplicarIa";
import { abrirNovaTarefa } from "@/components/operacao/eventos";
import { cn } from "@/lib/utils";
import type { ItemDaReposicao, StatusDaReposicao, TipoDeAnuncio } from "./tipos";

export const BORDA_DO_STATUS: Record<StatusDaReposicao, string> = {
  critico: "border-l-[3px] border-l-destructive",
  atencao: "border-l-[3px] border-l-warning",
  ok: "border-l-[3px] border-l-transparent",
};

export function formatarReais(valor: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);
}

export function menorCoberturaEmDias(item: ItemDaReposicao): number | null {
  const dias = Math.min(item.reposicaoLocal.diasRestantes, item.reposicaoFull?.diasRestantes ?? 999);
  return dias >= 999 ? null : dias;
}

export function tomDaCobertura(dias: number): string {
  if (dias < 3) return "font-bold text-destructive-text";
  if (dias < 7) return "font-bold text-warning-text";
  return "font-bold text-foreground";
}

export function rupturaPorExtenso(item: ItemDaReposicao): string | null {
  const doPrazo = [item.prazo?.rupturaFull, item.prazo?.rupturaGalpao].filter((dia): dia is string => Boolean(dia)).sort()[0];
  const dia = doPrazo ?? item.dataRupturaPrevista;
  if (!dia) return null;
  return new Date(`${dia}T00:00:00`).toLocaleDateString("pt-BR");
}

export function SeloDeStatus({ status }: { status: StatusDaReposicao }) {
  if (status === "critico") {
    return (
      <StatusPill tone="critical" className="gap-1 whitespace-nowrap">
        <AlertCircle className="h-3 w-3" />
        Crítico
      </StatusPill>
    );
  }
  if (status === "atencao") {
    return (
      <StatusPill tone="warning" className="gap-1 whitespace-nowrap">
        <AlertTriangle className="h-3 w-3" />
        Atenção
      </StatusPill>
    );
  }
  return (
    <StatusPill tone="success" className="gap-1 whitespace-nowrap">
      <CheckCircle className="h-3 w-3" />
      OK
    </StatusPill>
  );
}

export function SeloDeTipo({ tipo, className }: { tipo: TipoDeAnuncio; className?: string }) {
  if (tipo === "full") {
    return (
      <Badge variant="outline" className={cn("whitespace-nowrap border-info/40 text-info", className)}>
        Full
      </Badge>
    );
  }
  if (tipo === "ambos") {
    return (
      <Badge variant="outline" className={cn("whitespace-nowrap border-primary/40 text-primary", className)}>
        Full + Local
      </Badge>
    );
  }
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap border-border text-muted-foreground", className)}>
      Local
    </Badge>
  );
}

function criarTarefaDoItem(item: ItemDaReposicao) {
  const full = item.reposicaoFull?.necessaria ? item.reposicaoFull : null;
  const local = item.reposicaoLocal.necessaria ? item.reposicaoLocal : null;
  const prazo = item.prazo?.agirAteTexto && item.prazo.acaoTexto ? ` · ${item.prazo.acaoTexto}: ${item.prazo.agirAteTexto}` : "";
  const diaDaRuptura = rupturaPorExtenso(item);
  const ruptura = diaDaRuptura ? ` · ruptura prevista em ${diaDaRuptura}` : "";
  abrirNovaTarefa({
    titulo: full
      ? `Enviar ${full.quantidadeSugerida} un. de ${item.produtoNome} para o Full`
      : local
        ? `Comprar ${local.quantidadeSugerida} un. de ${item.produtoNome}`
        : `Revisar a reposição de ${item.produtoNome}`,
    descricao: `SKU ${item.sku} · estoque local ${item.estoqueLocal} · Full ${item.estoqueFull} · vende ${item.mediaDiaria.toFixed(1)}/dia${ruptura}${prazo}`,
    origem: "REPOSICAO",
    chaveOrigem: `reposicao:${item.produtoId}`,
    prioridade: item.statusGeral === "critico" ? "ALTA" : "MEDIA",
    vinculo: {
      tipo: "PRODUTO",
      id: item.produtoId,
      rotulo: `${item.produtoNome} (${item.sku})`.slice(0, 120),
      href: `/produtos/${item.produtoId}`,
    },
  });
}

export function ExplicarSugestao({ item, className }: { item: ItemDaReposicao; className?: string }) {
  return (
    <BotaoExplicarIa
      pedido={{ tipo: "reposicao", produtoId: item.produtoId }}
      rotulo="Por que essa sugestão?"
      tamanho="xs"
      alinhamento="start"
      className={className}
      perguntaAssistente={`Por que o Skubo sugere isso para ${item.produtoNome} (SKU ${item.sku}) na Reposição?`}
    />
  );
}

export function AcoesDoItem({
  item,
  onViewDetails,
  comExplicacao = true,
  className,
}: {
  item: ItemDaReposicao;
  onViewDetails: (produtoId: string) => void;
  comExplicacao?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-1", className)}>
      {comExplicacao && <ExplicarSugestao item={item} />}
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Criar tarefa para ${item.produtoNome}`}
          title="Criar tarefa"
          className="text-fg2"
          onClick={() => criarTarefaDoItem(item)}
        >
          <ListPlus className="h-4 w-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => onViewDetails(item.produtoId)}
          className="text-xs"
        >
          Detalhes
        </Button>
      </div>
    </div>
  );
}
