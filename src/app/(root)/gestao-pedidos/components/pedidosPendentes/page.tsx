"use client";
import { useEffect, useState, useCallback } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Pedido, PedidoProduto, Armazem } from "../../types";
import { useFetch } from "../../../../hooks/useFetch";
import {
  brlToCents,
  formatBRL,
  exibirValorEmReais,
  centsToBRL,
} from "@/utils/currency";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";

import { Check, ChevronDown, ClipboardList, Loader2, Pencil, RefreshCw, Search, Trash2, X } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

const PedidosPendentes = () => {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const {
    data: pedidos,
    loading: pedidosLoading,
    error: pedidosError,
    refetch: refetchPedidos,
  } = useFetch<Pedido[]>(
    "/api/pedidos-compra",
    (data: unknown) =>
      (data as Pedido[]).filter((pedido) => pedido.status === "pendente"),
    [refreshTrigger]
  );

  const {
    data: armazens,
    loading: armazensLoading,
    error: armazensError,
  } = useFetch<Armazem[]>("/api/estoque/criarArmazem");

  const [filteredPedidos, setFilteredPedidos] = useState<Pedido[]>([]);
  const [editPedido, setEditPedido] = useState<Pedido | null>(null);
  const [armazemId, setArmazemId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [deletingPedidoId, setDeletingPedidoId] = useState<number | null>(null);

  useEffect(() => {
    if (pedidos) {
      console.log("Pedidos pendentes recebidos:", pedidos.length);
      setFilteredPedidos(pedidos);
    }
  }, [pedidos]);

  const refreshData = useCallback(() => {
    setRefreshTrigger((prev) => prev + 1);
    setSuccessMessage("");
    setError("");
    setEditPedido(null);
    setArmazemId(null);
  }, []);

  useEffect(() => {
    if (successMessage || error) {
      const timer = setTimeout(() => {
        setSuccessMessage("");
        setError("");
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [successMessage, error]);

  const handleSearchChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setSearch(value);

    if (!pedidos) return;

    const lowerCaseSearch = value.toLowerCase();
    setFilteredPedidos(
      pedidos.filter(
        (pedido) =>
          pedido.fornecedor.nome.toLowerCase().includes(lowerCaseSearch) ||
          pedido.id.toString().includes(lowerCaseSearch) ||
          pedido.produtos.some(
            (produto) =>
              produto.produto?.sku.toLowerCase().includes(lowerCaseSearch) ||
              produto.produto?.nome.toLowerCase().includes(lowerCaseSearch)
          )
      )
    );
  };

  const handleConfirm = async (id: number) => {
    if (!armazemId) {
      setError("Selecione um armazém para confirmar o pedido");
      return;
    }

    const pedidoParaConfirmar = pedidos?.find((pedido) => pedido.id === id);
    if (!pedidoParaConfirmar) {
      setError("Pedido não encontrado");
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await fetch("/api/pedidos-compra", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pedidoId: id,
          armazemId,
          produtosRecebidos: pedidoParaConfirmar.produtos.map((p) => ({
            produtoId: p.produtoId,
            quantidade: p.quantidade,
            custo: p.custo,
            multiplicador: p.multiplicador || p.produto?.multiplicador || 1,
          })),
          comentarios: pedidoParaConfirmar.comentarios,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccessMessage(`Pedido #${id} confirmado com sucesso!`);

        if (data.novoPedidoId) {
          setSuccessMessage(
            (prev) =>
              `${prev} Um novo pedido #${data.novoPedidoId} foi criado para os itens não recebidos.`
          );
        }

        refreshData();
        setEditPedido(null);
        setArmazemId(null);
      } else {
        setError(data.error || "Erro ao confirmar pedido");
      }
    } catch (error) {
      console.error("Erro ao confirmar pedido:", error);
      setError("Erro ao confirmar pedido. Verifique sua conexão de internet.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (pedido: Pedido) => {
    setEditPedido(JSON.parse(JSON.stringify(pedido)));
    setArmazemId(null);
    setError("");
  };

  const handleSave = async () => {
    if (!editPedido || !armazemId) {
      setError("Selecione um armazém para salvar o pedido");
      return;
    }

    const invalidProducts = editPedido.produtos.filter((p) => p.quantidade < 0);
    if (invalidProducts.length > 0) {
      setError(
        "Todos os produtos devem ter quantidade igual ou maior que zero"
      );
      return;
    }

    setIsSubmitting(true);

    const produtosRecebidos = editPedido.produtos.map((produto) => ({
      produtoId: produto.produtoId,
      quantidade: produto.quantidade,
      custo: produto.custo,
      multiplicador:
        produto.multiplicador || produto.produto?.multiplicador || 1,
    }));

    try {
      const response = await fetch("/api/pedidos-compra", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pedidoId: editPedido.id,
          armazemId,
          produtosRecebidos,
          comentarios: editPedido.comentarios,
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccessMessage(`Pedido #${editPedido.id} confirmado com sucesso!`);

        if (data.novoPedidoId) {
          setSuccessMessage(
            (prev) =>
              `${prev} Um novo pedido #${data.novoPedidoId} foi criado para os itens não recebidos.`
          );
        }

        refreshData();
        setEditPedido(null);
        setArmazemId(null);
      } else {
        setError(data.error || "Erro ao salvar alterações");
      }
    } catch (error) {
      console.error("Erro ao salvar alterações:", error);
      setError("Erro ao salvar alterações. Verifique sua conexão de internet.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (
      !confirm(
        `Tem certeza que deseja excluir o pedido #${id}? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }

    setDeletingPedidoId(id);
    setError("");

    try {
      const response = await fetch("/api/pedidos-compra", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pedidoId: id }),
      });

      const data = await response.json();

      if (response.ok) {
        setSuccessMessage(`Pedido #${id} excluído com sucesso!`);
        refreshData();
      } else {
        setError(data.error || "Erro ao deletar pedido");
      }
    } catch (error) {
      console.error("Erro ao deletar pedido:", error);
      setError("Erro ao deletar pedido. Verifique sua conexão de internet.");
    } finally {
      setDeletingPedidoId(null);
    }
  };

  const handleProdutoChange = (
    produtoId: string,
    field: keyof PedidoProduto,
    value: number
  ) => {
    if (!editPedido) return;
    const updatedProdutos = editPedido.produtos.map((produto) =>
      produto.produtoId === produtoId ? { ...produto, [field]: value } : produto
    );
    setEditPedido({ ...editPedido, produtos: updatedProdutos });
  };

  const calcularValorTotalPedido = (pedido: Pedido) =>
    pedido.produtos.reduce((subtotal, produto) => {
      const quantidade = produto.quantidade;
      const custo = produto.custo;
      const multiplicador =
        produto.multiplicador || produto.produto?.multiplicador || 1;
      return subtotal + quantidade * custo * multiplicador;
    }, 0);

  const calcularValorTotal = () =>
    filteredPedidos.reduce(
      (total, pedido) => total + calcularValorTotalPedido(pedido),
      0
    );

  const loading = pedidosLoading || armazensLoading;
  const systemError = pedidosError || armazensError;

  if (loading) {
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Carregando pedidos pendentes...">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-48 rounded-card" />
        ))}
      </div>
    );
  }

  if (systemError) {
    return (
      <ErrorState title={String(systemError)} onRetry={refreshData} />
    );
  }

  return (
    <div className="rounded-card border border-border bg-card p-5 shadow-card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Pedidos pendentes ({filteredPedidos.length})
        </h2>
        <Button
          onClick={refreshData}
          variant="outline"
          size="sm"
          className="gap-1.5"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Atualizar
        </Button>
      </div>

      {successMessage && (
        <Alert variant="success" className="mb-4">
          <AlertDescription>{successMessage}</AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="mb-4">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <Input
        type="text"
        value={search}
        onChange={handleSearchChange}
        placeholder="Pesquisar por fornecedor, ID ou produto"
        className="mb-5"
      />

      {pedidos?.length === 0 ? (
        <EmptyState
          icon={ClipboardList}
          title="Nenhum pedido pendente"
          description="Crie um novo pedido de compra para começar."
        />
      ) : filteredPedidos.length === 0 ? (
        <EmptyState icon={Search} title="Nenhum pedido encontrado com os critérios de pesquisa." />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredPedidos.map((pedido) => (
            <Card key={pedido.id} className="overflow-hidden shadow-none">
              <CardContent className="p-4">
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-display text-base font-semibold">Pedido #{pedido.id}</h3>
                  <div className="flex gap-2">
                    <Button
                      onClick={() => handleEdit(pedido)}
                      size="icon-sm"
                      variant="outline"
                      disabled={isSubmitting || deletingPedidoId === pedido.id}
                      title="Editar e confirmar pedido"
                      aria-label="Editar e confirmar pedido"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      onClick={() => handleDelete(pedido.id)}
                      size="icon-sm"
                      variant="outline"
                      className="text-destructive-text hover:bg-destructive/10"
                      disabled={isSubmitting || deletingPedidoId === pedido.id}
                      title="Excluir pedido"
                      aria-label="Excluir pedido"
                    >
                      {deletingPedidoId === pedido.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </Button>
                  </div>
                </div>
                <div className="space-y-1 text-sm">
                  <p>
                    <span className="font-medium">Fornecedor:</span>{" "}
                    {pedido.fornecedor.nome}
                  </p>
                  <p>
                    <span className="font-medium">Comentários:</span>{" "}
                    {pedido.comentarios || "Nenhum"}
                  </p>
                  {pedido.dataPrevista && (
                    <p>
                      <span className="font-medium">Data Prevista:</span>{" "}
                      {format(new Date(pedido.dataPrevista), "dd/MM/yyyy", {
                        locale: ptBR,
                      })}
                    </p>
                  )}
                  <p className="font-medium">
                    Valor Total: {formatBRL(calcularValorTotalPedido(pedido))}
                  </p>
                </div>

                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-sm text-muted-foreground mb-1 font-medium">
                    Produtos:
                  </p>
                  <ul className="text-xs text-muted-foreground space-y-1">
                    {pedido.produtos.slice(0, 3).map((produto) => (
                      <li key={produto.produtoId}>
                        {produto.produto?.sku}: {produto.quantidade} un. ×{" "}
                        {produto.custo} = {produto.quantidade * produto.custo}
                      </li>
                    ))}
                    {pedido.produtos.length > 3 && (
                      <li className="italic">
                        + {pedido.produtos.length - 3} outros produtos...
                      </li>
                    )}
                  </ul>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editPedido && (
        <div className="mt-6 rounded-lg border border-border bg-muted/40 p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="flex items-center font-display text-lg font-semibold text-foreground">
              <Pencil className="mr-2 h-4 w-4 text-primary" />
              Editar e Confirmar Pedido #{editPedido.id}
            </h3>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setEditPedido(null)}
              disabled={isSubmitting}
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
            <div className="space-y-2">
              <Label>Comentários</Label>
              <Textarea
                value={editPedido.comentarios || ""}
                onChange={(e) =>
                  setEditPedido({ ...editPedido, comentarios: e.target.value })
                }
                placeholder="Comentários sobre o recebimento..."
                disabled={isSubmitting}
              />
            </div>

            <div className="space-y-2">
              <Label>
                Armazém Destino <span className="text-destructive-text">*</span>
              </Label>
              <div className="relative">
                <Select
                  value={armazemId || ""}
                  onValueChange={(value) => setArmazemId(value)}
                  disabled={isSubmitting}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione um armazém" />
                  </SelectTrigger>
                  <SelectContent>
                    {armazens?.map((armazem) => (
                      <SelectItem
                        key={armazem.id}
                        value={armazem.id.toString()}
                      >
                        {armazem.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {!armazemId && (
                <p className="text-xs text-warning-text">
                  Você precisa selecionar um armazém para confirmar o pedido
                </p>
              )}
            </div>
          </div>

          <div className="mb-4">
            <div className="flex justify-between items-center mb-2">
              <h4 className="font-medium">Produtos Recebidos</h4>
              <div className="text-xs text-info">
                Se recebeu menos do que pediu, um novo pedido será criado
                automaticamente
              </div>
            </div>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Produto</TableHead>
                  <TableHead className="text-center">Qtd. Original</TableHead>
                  <TableHead className="text-center">Qtd. Recebida</TableHead>
                  <TableHead className="text-right">Custo</TableHead>
                  <TableHead className="text-right">Subtotal</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {editPedido.produtos.map((produto, index) => {
                  const originalProduto = pedidos
                    ?.find((p) => p.id === editPedido.id)
                    ?.produtos.find((p) => p.produtoId === produto.produtoId);
                  const subtotal =
                    produto.quantidade *
                    produto.custo *
                    (produto.multiplicador ||
                      produto.produto?.multiplicador ||
                      1);
                  const isLessQuantity =
                    originalProduto &&
                    produto.quantidade < originalProduto.quantidade;

                  return (
                    <TableRow key={produto.produtoId}>
                      <TableCell>
                        <div className="font-medium">
                          {produto.produto?.nome}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          SKU: {produto.produto?.sku}
                        </div>
                      </TableCell>
                      <TableCell className="text-center">
                        {originalProduto?.quantidade || produto.quantidade}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-center">
                          <Input
                            type="number"
                            min="0"
                            value={produto.quantidade}
                            onChange={(e) =>
                              handleProdutoChange(
                                produto.produtoId,
                                "quantidade",
                                Number(e.target.value)
                              )
                            }
                            className={`w-20 text-center ${
                              isLessQuantity
                                ? "border-warning bg-warning/10"
                                : ""
                            }`}
                            disabled={isSubmitting}
                          />
                        </div>
                        {isLessQuantity && (
                          <div className="mt-1 text-center text-xs text-warning-text">
                            {originalProduto.quantidade - produto.quantidade}{" "}
                            unid. pendentes
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Input
                          type="number"
                          min="0"
                          step="0.01"
                          value={(produto.custo / 100).toFixed(2)}
                          onChange={(e) =>
                            handleProdutoChange(
                              produto.produtoId,
                              "custo",
                              Math.round(parseFloat(e.target.value) * 100)
                            )
                          }
                          className="w-24 text-right ml-auto"
                          disabled={isSubmitting}
                        />
                      </TableCell>
                      <TableCell className="text-right font-medium">
                        {formatBRL(
                          produto.quantidade *
                            produto.custo *
                            (produto.multiplicador || 1)
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
                <TableRow>
                  <TableCell colSpan={4} className="text-right font-semibold">
                    Total:
                  </TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">
                    {formatBRL(calcularValorTotalPedido(editPedido))}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
          </div>

          <div className="flex justify-end gap-3">
            <Button
              variant="outline"
              onClick={() => setEditPedido(null)}
              disabled={isSubmitting}
            >
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={isSubmitting || !armazemId}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Processando...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" /> Confirmar recebimento
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      <div className="mt-6">
        <p className="font-display text-base font-semibold tabular-nums text-foreground">
          Total Geral: {formatBRL(calcularValorTotal())}
        </p>
      </div>
    </div>
  );
};

export default PedidosPendentes;
