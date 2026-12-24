"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import {
  RefreshCw,
  AlertCircle,
  Search,
  Package,
  TrendingDown,
} from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { SincronizacaoCatalogo } from "@/components/sincronizacao/SincronizacaoCatalogo";
import { StatCard, StatCardGrid, type StatCardItem } from "@/components/ui/stat-card";
import { SectionCard } from "@/components/ui/section-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Segmentos } from "@/components/ui/segmentos";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableHeader,
  DataTableRow,
} from "@/components/ui/data-table";
import { useMediaQuery } from "@/hooks/use-media-query";
import { ReplenishmentTableRow } from "./components/ReplenishmentTableRow";
import { ReposicaoCartao } from "./components/ReposicaoCartao";
import { ReplenishmentDetailModal } from "./components/ReplenishmentDetailModal";
import { CapitalParadoCard } from "./components/CapitalParadoCard";
import { FILTRO_INICIAL, contarPorFiltro, opcoesDoFiltro, passaNoFiltro, type FiltroDeSituacao } from "./components/situacao";
import type { ItemDaReposicao, RespostaDaReposicao } from "./components/tipos";
import { BotaoResolverComKubo } from "@/components/agente/BotaoResolverComKubo";
import { PedirAEquipe } from "@/components/kubo/PedirAEquipe";

const SEM_ITENS: ItemDaReposicao[] = [];
const TELA_DA_TABELA = "(min-width: 1280px)";

const ReposicaoPage = () => {
  const [analyzing, setAnalyzing] = useState(false);
  const [selectedProdutoId, setSelectedProdutoId] = useState<string | null>(
    null
  );
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  const [analysisData, setAnalysisData] = useState<RespostaDaReposicao | null>(
    null
  );
  const [filtro, setFiltro] = useState<FiltroDeSituacao>(FILTRO_INICIAL);
  const emTabela = useMediaQuery(TELA_DA_TABELA);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/replenishment/batch-analysis");
      if (!response.ok) {
        throw new Error("Erro ao buscar análise");
      }
      const data = await response.json();
      setAnalysisData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro desconhecido");
      console.error("Erro ao buscar análise:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const refetch = fetchData;

  const handleAnalyze = async () => {
    setAnalyzing(true);
    try {
      await refetch();
      toast.success("Análise de reposição atualizada!");
    } catch (error) {
      toast.error("Erro ao analisar produtos");
      console.error("Erro na análise:", error);
    } finally {
      setAnalyzing(false);
    }
  };

  const handleViewDetails = useCallback((produtoId: string) => {
    setSelectedProdutoId(produtoId);
    setShowDetailsModal(true);
  }, []);

  const handleCloseModal = () => {
    setShowDetailsModal(false);
    setSelectedProdutoId(null);
  };

  const handleConfigUpdated = () => {
    refetch();
  };

  const [gerandoPedidos, setGerandoPedidos] = useState(false);

  const handleGerarPedidos = async () => {
    setGerandoPedidos(true);
    try {
      const response = await fetch("/api/replenishment/gerar-pedidos", {
        method: "POST",
      });
      if (!response.ok) throw new Error();
      const data = await response.json();

      if (data.pedidosCriados === 0) {
        toast.info("Nenhum pedido criado: nenhum item com fornecedor principal precisa de compra.");
      } else {
        toast.success(
          `${data.pedidosCriados} pedido(s) de compra gerado(s) como rascunho.` +
            (data.itensIgnoradosSemFornecedor > 0
              ? ` ${data.itensIgnoradosSemFornecedor} item(ns) sem fornecedor principal foram ignorados.`
              : "")
        );
      }
    } catch {
      toast.error("Erro ao gerar pedidos de compra");
    } finally {
      setGerandoPedidos(false);
    }
  };

  const formatCurrency = (value: number) =>
    new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value);

  const itens = analysisData?.results ?? SEM_ITENS;
  const contagens = useMemo(() => contarPorFiltro(itens), [itens]);
  const opcoes = useMemo(() => opcoesDoFiltro(contagens), [contagens]);
  const visiveis = useMemo(() => itens.filter((item) => passaNoFiltro(item, filtro)), [itens, filtro]);
  const itemSelecionado = selectedProdutoId
    ? itens.find((item) => item.produtoId === selectedProdutoId) ?? null
    : null;

  const statItems: StatCardItem[] = analysisData
    ? [
        {
          label: "Produtos em alerta",
          value: String(analysisData.summary.critico + analysisData.summary.atencao),
        },
        { label: "Críticos", value: String(analysisData.summary.critico) },
        { label: "Atenção", value: String(analysisData.summary.atencao) },
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-8">
      <PageHeader
        title="Reposição"
        subtitle="Até que dia comprar ou agendar o envio ao Full para não ficar sem estoque."
        actions={
          <div className="flex flex-wrap justify-end gap-2">
            <PedirAEquipe contexto="Sobre a reposição" />
            <SincronizacaoCatalogo compacto onConcluido={() => fetchData()} />
            <Button
              variant="outline"
              onClick={handleGerarPedidos}
              disabled={
                gerandoPedidos || !analysisData || analysisData.results.length === 0
              }
              className="gap-2"
            >
              {gerandoPedidos ? "Gerando..." : "Gerar pedidos de compra"}
            </Button>
            <Button onClick={handleAnalyze} disabled={analyzing || loading} className="gap-2">
              {analyzing || loading ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Analisando...
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Verificar estoque
                </>
              )}
            </Button>
          </div>
        }
      />

      <Alert className="border-info/30 bg-info/10">
        <AlertCircle className="h-4 w-4 text-info" />
        <AlertDescription className="text-sm text-info">
          <strong>Importante:</strong> Esta análise considera as configurações
          de reposição de cada produto. Para ajustar os parâmetros, acesse a
          página de Produtos e clique em "Ver reposição" no produto desejado.
          Os prazos de envio e a cobertura do Full são da loja e ficam em{" "}
          <Link href="/ajustes#envios-full" className="font-medium underline underline-offset-2">
            Ajustes
          </Link>
          .
        </AlertDescription>
      </Alert>

      {loading && !analysisData && (
        <>
          <Skeleton className="h-[124px] rounded-md" />
          <Skeleton className="h-16 rounded-md" />
          <Skeleton className="h-96 rounded-md" />
        </>
      )}

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Erro ao carregar análise de reposição. Tente novamente.
          </AlertDescription>
        </Alert>
      )}

      {analysisData?.parcial && !loading && (
        <Alert variant="warning">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            Alguns pedidos do Mercado Livre não puderam ser carregados. A
            demanda calculada pode estar incompleta.
          </AlertDescription>
        </Alert>
      )}

      {analysisData && !loading && analysisData.summary && (
        <>
          <StatCard
            size="lg"
            label="Custo total para reposição completa"
            value={formatCurrency(analysisData.summary.custoTotalGeral)}
            note={
              analysisData.results.some((r) => r.custoIndefinido)
                ? `Investimento estimado. ${
                    analysisData.results.filter((r) => r.custoIndefinido).length
                  } item(ns) sem custo não somados ao total.`
                : "Investimento estimado para repor todos os produtos em alerta ao nível ideal."
            }
          />

          {analysisData.results.some((r) => r.custoIndefinido) && (
            <div className="flex flex-wrap items-center gap-2 rounded-card border border-warning/30 bg-warning/[0.06] px-3 py-2 text-sm text-fg2">
              <span>Produtos sem custo ficam fora do total de compra.</span>
              <BotaoResolverComKubo perguntaChave="custo" />
            </div>
          )}

          <StatCardGrid items={statItems} />

          <SectionCard
            title="Produtos"
            description="Em ordem de data limite: quem vence primeiro aparece em cima."
            contentClassName={itens.length === 0 ? undefined : "p-0"}
          >
            {itens.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 px-4">
                <div className="h-16 w-16 bg-success/10 rounded-full flex items-center justify-center mb-4">
                  <Package className="h-8 w-8 text-success-text" />
                </div>
                <h3 className="text-lg font-semibold text-foreground mb-2">
                  Nenhum produto precisa de reposição
                </h3>
                <p className="text-sm text-muted-foreground text-center max-w-md">
                  Todos os produtos estão com estoque adequado. Clique em
                  "Verificar estoque" para atualizar a análise.
                </p>
              </div>
            ) : (
              <>
                <div
                  data-testid="filtro-situacao"
                  className="min-w-0 border-b border-divider px-4 py-3"
                >
                  <Segmentos
                    rotulo="Filtrar por situação"
                    opcoes={opcoes}
                    valor={filtro}
                    aoMudar={setFiltro}
                  />
                </div>

                {visiveis.length === 0 ? (
                  <div className="p-5">
                    <EmptyState
                      icon={Package}
                      title={
                        filtro === "PRECISA_AGIR"
                          ? "Nada para agir agora"
                          : "Nenhum produto nesta situação"
                      }
                      description={
                        filtro === "PRECISA_AGIR"
                          ? "Nenhum produto vence nesta semana nem está em alerta."
                          : "Escolha outra situação ou veja todos os produtos."
                      }
                      action={
                        <Button variant="outline" size="sm" onClick={() => setFiltro("TODOS")}>
                          Ver todos
                        </Button>
                      }
                    />
                  </div>
                ) : emTabela ? (
                  <DataTable>
                    <DataTableHeader>
                      <DataTableRow className="hover:bg-transparent">
                        <DataTableHead sticky className="z-20 pl-4">
                          Produto
                        </DataTableHead>
                        <DataTableHead>Agir até</DataTableHead>
                        <DataTableHead className="text-right">
                          Estoque local
                        </DataTableHead>
                        <DataTableHead className="text-right">
                          Estoque Full
                        </DataTableHead>
                        <DataTableHead className="text-right">
                          Dias rest.
                        </DataTableHead>
                        <DataTableHead className="text-right">
                          Média/Dia
                        </DataTableHead>
                        <DataTableHead className="text-right">
                          Repor Full
                        </DataTableHead>
                        <DataTableHead className="text-right">
                          Comprar
                        </DataTableHead>
                        <DataTableHead className="sticky right-0 z-20 border-l border-border bg-card pr-4 text-right">
                          Ações
                        </DataTableHead>
                      </DataTableRow>
                    </DataTableHeader>
                    <DataTableBody>
                      {visiveis.map((item) => (
                        <ReplenishmentTableRow
                          key={item.produtoId}
                          item={item}
                          onViewDetails={handleViewDetails}
                        />
                      ))}
                    </DataTableBody>
                  </DataTable>
                ) : (
                  <ul className="divide-y divide-border">
                    {visiveis.map((item) => (
                      <ReposicaoCartao
                        key={item.produtoId}
                        item={item}
                        onViewDetails={handleViewDetails}
                      />
                    ))}
                  </ul>
                )}
              </>
            )}
          </SectionCard>

          {itens.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 p-4 bg-background rounded-md border border-border">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <TrendingDown className="h-4 w-4 shrink-0" />
                <span data-testid="contagem-da-lista">
                  Exibindo {visiveis.length} de {itens.length} produto(s)
                </span>
              </div>
              <div className="text-sm font-medium text-foreground">
                Investimento necessário:{" "}
                {formatCurrency(analysisData?.summary?.custoTotalGeral || 0)}
              </div>
            </div>
          )}
        </>
      )}

      <CapitalParadoCard />

      {selectedProdutoId && (
        <ReplenishmentDetailModal
          produtoId={selectedProdutoId}
          item={itemSelecionado}
          isOpen={showDetailsModal}
          onClose={handleCloseModal}
          onConfigUpdated={handleConfigUpdated}
        />
      )}
    </div>
  );
};

export default ReposicaoPage;
