"use client";

import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/ui/status-pill";
import { toast } from "sonner";
import {
  TrendingUp,
  Save,
  AlertCircle,
  AlertTriangle,
  CheckCircle,
  Loader2,
  ShoppingCart,
  Truck,
  Package,
  DollarSign,
  Calendar,
  Clock,
  Box,
  BarChart3,
  Settings,
} from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PrazoDoProduto } from "./PrazoDoProduto";
import type { ItemDaReposicao } from "./tipos";

interface ReplenishmentDetailModalProps {
  produtoId: string;
  item?: ItemDaReposicao | null;
  isOpen: boolean;
  onClose: () => void;
  onConfigUpdated?: () => void;
}

interface ReplenishmentConfig {
  avgDeliveryDays: number;
  fullReleaseDays: number;
  safetyStock: number;
  minCoverageDays: number;
  analysisPeriodDays: number;
}

interface ReplenishmentSuggestion {
  tipoAnuncio: "full" | "local" | "ambos";
  estoqueLocal: number;
  estoqueFull: number;
  estoqueTotal: number;
  mediaVendas90d: number;
  mediaDiaria: number;
  reposicaoFull: {
    necessaria: boolean;
    pontoReposicao: number;
    diasRestantes: number;
    quantidadeSugerida: number;
    temEstoqueLocal: boolean;
    status: "ok" | "atencao" | "critico";
    mensagem: string;
    acaoRecomendada: "transferir" | "aguardar_compra" | "nenhuma";
  } | null;
  reposicaoLocal: {
    necessaria: boolean;
    pontoReposicao: number;
    diasRestantes: number;
    quantidadeSugerida: number;
    quantidadeParaFull: number;
    quantidadeParaLocal: number;
    status: "ok" | "atencao" | "critico";
    mensagem: string;
    acaoRecomendada: "comprar" | "nenhuma";
  };
  acoesPrioritarias: Array<{
    tipo: "transferir_full" | "comprar_local";
    quantidade: number;
    origem: string;
    destino: string;
    prazo: string;
    prioridade: "alta" | "media" | "baixa";
  }>;
  statusGeral: "ok" | "atencao" | "critico";
}

interface ProdutoDetalhes {
  id: string;
  nome: string;
  sku: string;
  custoMedio: number;
  estoques: Array<{
    quantidade: number;
    armazem: {
      nome: string;
    };
  }>;
}

export function ReplenishmentDetailModal({
  produtoId,
  item = null,
  isOpen,
  onClose,
  onConfigUpdated,
}: ReplenishmentDetailModalProps) {
  const [loading, setLoading] = useState(false);
  const [calculando, setCalculando] = useState(false);
  const [produto, setProduto] = useState<ProdutoDetalhes | null>(null);
  const [config, setConfig] = useState<ReplenishmentConfig>({
    avgDeliveryDays: 7,
    fullReleaseDays: 3,
    safetyStock: 10,
    minCoverageDays: 30,
    analysisPeriodDays: 90,
  });
  const [sugestao, setSugestao] = useState<ReplenishmentSuggestion | null>(null);

  useEffect(() => {
    if (isOpen && produtoId) {
      buscarDadosProduto();
      buscarConfiguracao();
      calcularSugestao();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, produtoId]);

  const buscarDadosProduto = async () => {
    try {
      const response = await fetch(`/api/produtos/${produtoId}`);
      if (response.ok) {
        const data = await response.json();
        setProduto(data.produto ?? null);
      }
    } catch (error) {
      console.error("Erro ao buscar produto:", error);
    }
  };

  const buscarConfiguracao = async () => {
    try {
      const response = await fetch(
        `/api/replenishment/config?produtoId=${produtoId}`
      );
      if (response.ok) {
        const data = await response.json();
        if (data.config && !data.isGlobal) {
          setConfig({
            avgDeliveryDays: data.config.avgDeliveryDays,
            fullReleaseDays: data.config.fullReleaseDays,
            safetyStock: data.config.safetyStock,
            minCoverageDays: data.config.minCoverageDays || 30,
            analysisPeriodDays: data.config.analysisPeriodDays || 90,
          });
        }
      }
    } catch (error) {
      console.error("Erro ao buscar configuração:", error);
    }
  };

  const calcularSugestao = async () => {
    setCalculando(true);
    try {
      const response = await fetch(
        `/api/replenishment/suggestions/${produtoId}`
      );
      if (response.ok) {
        const data = await response.json();
        setSugestao(data.suggestion);
      }
    } catch (error) {
      console.error("Erro ao calcular sugestão:", error);
    } finally {
      setCalculando(false);
    }
  };

  const handleSalvar = async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/replenishment/config", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          produtoId,
          ...config,
        }),
      });

      if (response.ok) {
        toast.success("Configuração salva com sucesso!");
        await calcularSugestao();
        onConfigUpdated?.();
      } else {
        throw new Error("Erro ao salvar configuração");
      }
    } catch (error) {
      toast.error("Não foi possível salvar a configuração.");
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
    }).format(value / 100);
  };

  const prazoDaLista = item?.prazo ?? null;
  const acoesPrioritarias = (sugestao?.acoesPrioritarias ?? []).filter(
    (acao) => !prazoDaLista || acao.tipo !== "transferir_full"
  );
  const statusDoCabecalho = item?.statusGeral ?? sugestao?.statusGeral ?? null;

  const getStatusBadge = (status: "ok" | "atencao" | "critico") => {
    switch (status) {
      case "critico":
        return (
          <StatusPill tone="critical" className="gap-1">
            <AlertCircle className="h-3 w-3" />
            Crítico
          </StatusPill>
        );
      case "atencao":
        return (
          <StatusPill tone="warning" className="gap-1">
            <AlertTriangle className="h-3 w-3" />
            Atenção
          </StatusPill>
        );
      default:
        return (
          <StatusPill tone="success" className="gap-1">
            <CheckCircle className="h-3 w-3" />
            OK
          </StatusPill>
        );
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto p-0 gap-0">
        <div className="sticky top-0 z-20 backdrop-blur-md bg-card/90 border-b border-border rounded-t-card">
          <DialogHeader className="p-6 pb-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <DialogTitle className="flex items-center gap-2 text-xl font-bold text-foreground">
                  <Package className="h-5 w-5 text-primary" />
                  Análise detalhada de reposição
                </DialogTitle>
                <DialogDescription className="text-muted-foreground mt-2">
                  {produto ? (
                    <>
                      <span className="font-semibold text-foreground">
                        {produto.nome}
                      </span>
                      <br />
                      SKU: {produto.sku} • Custo: {formatCurrency(produto.custoMedio)}
                    </>
                  ) : (
                    item && (
                      <>
                        <span className="font-semibold text-foreground">
                          {item.produtoNome}
                        </span>
                        <br />
                        SKU: {item.sku}
                      </>
                    )
                  )}
                </DialogDescription>
              </div>
              {statusDoCabecalho && getStatusBadge(statusDoCabecalho)}
            </div>
          </DialogHeader>
        </div>

        <div className="p-6">
          <Tabs defaultValue="analise" className="w-full">
            <TabsList className="grid w-full grid-cols-3 mb-6">
              <TabsTrigger value="analise" className="gap-1.5 px-1.5 text-xs sm:px-3 sm:text-sm">
                <BarChart3 className="hidden h-4 w-4 sm:block" />
                Análise
              </TabsTrigger>
              <TabsTrigger value="configuracao" className="gap-1.5 px-1.5 text-xs sm:px-3 sm:text-sm">
                <Settings className="hidden h-4 w-4 sm:block" />
                Configuração
              </TabsTrigger>
              <TabsTrigger value="detalhes" className="gap-1.5 px-1.5 text-xs sm:px-3 sm:text-sm">
                <Package className="hidden h-4 w-4 sm:block" />
                Detalhes
              </TabsTrigger>
            </TabsList>

            <TabsContent value="analise" className="space-y-6">
              {item && <PrazoDoProduto item={item} />}
              {calculando ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-8 w-8 animate-spin text-primary" />
                  <span className="ml-3 text-muted-foreground">
                    Calculando sugestões...
                  </span>
                </div>
              ) : sugestao ? (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">
                          Estoque local
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-between">
                          <span className="text-3xl font-bold text-foreground">
                            {sugestao.estoqueLocal}
                          </span>
                          <Box className="h-8 w-8 text-muted-foreground" />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          {sugestao.reposicaoLocal.diasRestantes > 999
                            ? "Estoque ilimitado"
                            : `${sugestao.reposicaoLocal.diasRestantes} dias restantes`}
                        </p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">
                          Estoque Full
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-between">
                          <span className="text-3xl font-bold text-info">
                            {sugestao.estoqueFull}
                          </span>
                          <Truck className="h-8 w-8 text-info/70" />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          {sugestao.reposicaoFull
                            ? sugestao.reposicaoFull.diasRestantes > 999
                              ? "Estoque ilimitado"
                              : `${sugestao.reposicaoFull.diasRestantes} dias restantes`
                            : "Não aplicável"}
                        </p>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm font-medium text-muted-foreground">
                          Média diária
                        </CardTitle>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center justify-between">
                          <span className="text-3xl font-bold text-primary">
                            {sugestao.mediaDiaria.toFixed(1)}
                          </span>
                          <TrendingUp className="h-8 w-8 text-primary/70" />
                        </div>
                        <p className="text-xs text-muted-foreground mt-2">
                          {sugestao.mediaVendas90d} vendas ({config.analysisPeriodDays}d)
                        </p>
                      </CardContent>
                    </Card>
                  </div>

                  {acoesPrioritarias.length > 0 && (
                    <Card className="border-primary/30">
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2 text-lg">
                          <AlertCircle className="h-5 w-5 text-primary" />
                          Ações recomendadas
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        {acoesPrioritarias.map((acao, index) => (
                          <div
                            key={index}
                            className={`flex flex-wrap items-center justify-between gap-3 p-4 rounded-lg border-2 ${
                              acao.prioridade === "alta"
                                ? "bg-destructive/10 border-destructive/30"
                                : acao.prioridade === "media"
                                ? "bg-warning/10 border-warning/30"
                                : "bg-success/10 border-success/30"
                            }`}
                          >
                            <div className="flex flex-1 flex-wrap items-center gap-3 sm:gap-4">
                              <div
                                className={`flex items-center justify-center w-10 h-10 rounded-full font-bold text-lg ${
                                  acao.prioridade === "alta"
                                    ? "bg-destructive text-destructive-foreground"
                                    : acao.prioridade === "media"
                                    ? "bg-warning text-warning-foreground"
                                    : "bg-success text-success-foreground"
                                }`}
                              >
                                {index + 1}
                              </div>
                              <div className="min-w-[8rem] flex-1">
                                <p className="font-semibold text-foreground">
                                  {acao.tipo === "transferir_full" ? (
                                    <>
                                      <Truck className="inline h-4 w-4 mr-1" />
                                      Transferir {acao.quantidade} unidades para Full
                                    </>
                                  ) : (
                                    <>
                                      <ShoppingCart className="inline h-4 w-4 mr-1" />
                                      Comprar {acao.quantidade} unidades do fornecedor
                                    </>
                                  )}
                                </p>
                                <p className="text-sm text-muted-foreground mt-1">
                                  {acao.origem} → {acao.destino}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2">
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    Prazo: {acao.prazo}
                                  </span>
                                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                    <DollarSign className="h-3 w-3" />
                                    Custo: {formatCurrency((acao.quantidade * (produto?.custoMedio || 0)))}
                                  </span>
                                </div>
                              </div>
                              <Badge
                                variant={
                                  acao.prioridade === "alta"
                                    ? "destructive"
                                    : acao.prioridade === "media"
                                    ? "default"
                                    : "outline"
                                }
                                className={
                                  acao.prioridade === "media"
                                    ? "bg-warning text-warning-foreground hover:bg-warning/90"
                                    : ""
                                }
                              >
                                {acao.prioridade === "alta"
                                  ? "Urgente"
                                  : acao.prioridade === "media"
                                  ? "Importante"
                                  : "Normal"}
                              </Badge>
                            </div>
                            <Button
                              size="sm"
                              className={`${
                                acao.tipo === "transferir_full"
                                  ? "bg-info text-info-foreground hover:bg-info/90"
                                  : "bg-warning text-warning-foreground hover:bg-warning/90"
                              }`}
                              onClick={() => {
                                toast.info("Funcionalidade em desenvolvimento");
                              }}
                            >
                              {acao.tipo === "transferir_full" ? "Transferir" : "Gerar pedido"}
                            </Button>
                          </div>
                        ))}
                      </CardContent>
                    </Card>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {sugestao.reposicaoFull && !prazoDaLista && (
                      <Card className="border-info/30">
                        <CardHeader className="bg-info/10">
                          <CardTitle className="flex items-center justify-between text-sm">
                            <span className="flex items-center gap-2">
                              <Truck className="h-4 w-4 text-info" />
                              Reposição Full
                            </span>
                            {getStatusBadge(sugestao.reposicaoFull.status)}
                          </CardTitle>
                        </CardHeader>
                        <CardContent className="pt-4 space-y-3">
                          <div className="grid grid-cols-2 gap-2 text-sm">
                            <div>
                              <p className="text-muted-foreground">Ponto reposição:</p>
                              <p className="font-bold text-info">
                                {sugestao.reposicaoFull.pontoReposicao} un
                              </p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Sugerido:</p>
                              <p className="font-bold text-info">
                                {sugestao.reposicaoFull.quantidadeSugerida} un
                              </p>
                            </div>
                          </div>
                          <div className="pt-2 border-t">
                            <p className="text-sm text-foreground">
                              {sugestao.reposicaoFull.mensagem}
                            </p>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    <Card className="border-warning/30">
                      <CardHeader className="bg-warning/10">
                        <CardTitle className="flex items-center justify-between text-sm">
                          <span className="flex items-center gap-2">
                            <ShoppingCart className="h-4 w-4 text-warning-text" />
                            Reposição local
                          </span>
                          {getStatusBadge(sugestao.reposicaoLocal.status)}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="pt-4 space-y-3">
                        <div className="grid grid-cols-2 gap-2 text-sm">
                          <div>
                            <p className="text-muted-foreground">Ponto reposição:</p>
                            <p className="font-bold text-warning-text">
                              {sugestao.reposicaoLocal.pontoReposicao} un
                            </p>
                          </div>
                          <div>
                            <p className="text-muted-foreground">Sugerido:</p>
                            <p className="font-bold text-warning-text">
                              {sugestao.reposicaoLocal.quantidadeSugerida} un
                            </p>
                          </div>
                        </div>
                        {(!prazoDaLista || sugestao.reposicaoLocal.quantidadeParaFull === 0) && (
                          <div className="pt-2 border-t">
                            <p className="text-sm text-foreground">
                              {sugestao.reposicaoLocal.mensagem}
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                </div>
              ) : (
                !item && (
                  <div className="text-center py-8 text-muted-foreground">
                    Nenhuma análise disponível
                  </div>
                )
              )}
            </TabsContent>

            <TabsContent value="configuracao" className="space-y-6">
              <Card className="border-2 border-primary/30">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Calendar className="h-5 w-5 text-primary" />
                    Período de análise de vendas
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ ...config, analysisPeriodDays: 30 });
                        setTimeout(calcularSugestao, 100);
                      }}
                      className={`px-1 py-3 text-base sm:px-6 sm:py-4 sm:text-lg rounded-lg font-semibold transition-all ${
                        config.analysisPeriodDays === 30
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground border-2 border-input hover:border-primary/50"
                      }`}
                    >
                      30 dias
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ ...config, analysisPeriodDays: 60 });
                        setTimeout(calcularSugestao, 100);
                      }}
                      className={`px-1 py-3 text-base sm:px-6 sm:py-4 sm:text-lg rounded-lg font-semibold transition-all ${
                        config.analysisPeriodDays === 60
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground border-2 border-input hover:border-primary/50"
                      }`}
                    >
                      60 dias
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfig({ ...config, analysisPeriodDays: 90 });
                        setTimeout(calcularSugestao, 100);
                      }}
                      className={`px-1 py-3 text-base sm:px-6 sm:py-4 sm:text-lg rounded-lg font-semibold transition-all ${
                        config.analysisPeriodDays === 90
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted text-foreground border-2 border-input hover:border-primary/50"
                      }`}
                    >
                      90 dias
                    </button>
                  </div>
                  <p className="text-sm text-muted-foreground mt-3">
                    Define quantos dias de vendas serão considerados para calcular a média diária.
                    A análise será recalculada automaticamente ao mudar o período.
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Parâmetros de Tempo e Segurança</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="avgDeliveryDays">
                        Tempo de Entrega (dias)
                      </Label>
                      <Input
                        id="avgDeliveryDays"
                        type="number"
                        min="1"
                        value={config.avgDeliveryDays}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            avgDeliveryDays: parseInt(e.target.value) || 0,
                          })
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="fullReleaseDays">Tempo Full (dias)</Label>
                      <Input
                        id="fullReleaseDays"
                        type="number"
                        min="0"
                        value={config.fullReleaseDays}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            fullReleaseDays: parseInt(e.target.value) || 0,
                          })
                        }
                      />
                      <p className="text-xs text-muted-foreground">
                        Soma no prazo do fornecedor quando o produto vende pelo
                        Full. A cobertura do Full é da loja, 30 dias por padrão,
                        e fica em Ajustes.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="safetyStock">Estoque Segurança (unid.)</Label>
                      <Input
                        id="safetyStock"
                        type="number"
                        min="0"
                        value={config.safetyStock}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            safetyStock: parseInt(e.target.value) || 0,
                          })
                        }
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="minCoverageDays">Cobertura Mínima (dias)</Label>
                      <Input
                        id="minCoverageDays"
                        type="number"
                        min="1"
                        value={config.minCoverageDays}
                        onChange={(e) =>
                          setConfig({
                            ...config,
                            minCoverageDays: parseInt(e.target.value) || 30,
                          })
                        }
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="detalhes" className="space-y-6">
              {produto && (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Informações do Produto</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="text-muted-foreground">Nome:</p>
                          <p className="font-semibold">{produto.nome}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">SKU:</p>
                          <p className="font-semibold">{produto.sku}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Custo médio:</p>
                          <p className="font-semibold text-success-text">
                            {formatCurrency(produto.custoMedio)}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">Estoque total:</p>
                          <p className="font-semibold">
                            {produto.estoques.reduce((sum, e) => sum + e.quantidade, 0)} un
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base">Estoque por Armazém</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-2">
                        {produto.estoques.map((estoque, index) => (
                          <div
                            key={index}
                            className="flex justify-between items-center p-3 bg-background rounded-lg"
                          >
                            <span className="font-medium">{estoque.armazem.nome}</span>
                            <span className="font-bold text-lg">{estoque.quantidade} un</span>
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </TabsContent>
          </Tabs>
        </div>

        <div className="sticky bottom-0 z-20 backdrop-blur-md bg-card/90 border-t border-border p-6 rounded-b-card">
          <DialogFooter className="flex items-center justify-between">
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
            <Button onClick={handleSalvar} disabled={loading}>
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Salvando...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4 mr-2" />
                  Salvar configuração
                </>
              )}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
