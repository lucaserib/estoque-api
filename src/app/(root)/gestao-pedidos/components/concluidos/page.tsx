"use client";
import { useState, useEffect } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Pedido } from "../../types";
import { useFetch } from "../../../../hooks/useFetch";
import { formatBRL } from "@/utils/currency";
import { ClipboardCheck, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";

const PedidosConcluidos = () => {
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const {
    data: pedidos,
    loading,
    error,
    refetch,
  } = useFetch<Pedido[]>(
    "/api/pedidos-compra",
    (data: unknown) => {
      return (data as Pedido[]).filter(
        (pedido) => pedido.status === "confirmado"
      );
    },
    [refreshTrigger]
  );

  const [filteredPedidos, setFilteredPedidos] = useState<Pedido[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (pedidos) {
      console.log("Pedidos confirmados recebidos:", pedidos.length);
      setFilteredPedidos(pedidos);
    }
  }, [pedidos]);

  const refreshData = () => {
    setRefreshTrigger((prev) => prev + 1);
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
            (p) =>
              p.produto?.nome.toLowerCase().includes(lowerCaseSearch) ||
              p.produto?.sku.toLowerCase().includes(lowerCaseSearch)
          )
      )
    );
  };

  if (loading)
    return (
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" aria-label="Carregando pedidos concluídos...">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-48 rounded-card" />
        ))}
      </div>
    );

  if (error) return <ErrorState title={String(error)} onRetry={refreshData} />;

  if (!pedidos || pedidos.length === 0)
    return (
      <EmptyState
        icon={ClipboardCheck}
        title="Nenhum pedido concluído"
        description="Os pedidos confirmados aparecerão aqui."
        action={
          <Button variant="outline" size="sm" onClick={refreshData}>
            Atualizar
          </Button>
        }
      />
    );

  return (
    <div className="rounded-card border border-border bg-card p-5 shadow-card">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-lg font-semibold text-foreground">
          Pedidos Concluídos ({filteredPedidos.length})
        </h2>
        <Button variant="outline" size="sm" onClick={refreshData}>
          Atualizar
        </Button>
      </div>

      <Input
        type="text"
        value={search}
        onChange={handleSearchChange}
        placeholder="Pesquisar por fornecedor, ID ou produto"
        aria-label="Pesquisar pedidos concluídos"
        className="mb-5"
      />

      {filteredPedidos.length === 0 ? (
        <EmptyState icon={Search} title="Nenhum pedido encontrado com os critérios de pesquisa." />
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredPedidos.map((pedido) => (
            <li key={pedido.id} className="rounded-card border border-border bg-card p-4">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-semibold text-foreground">
                  Pedido #{pedido.id}
                </h3>
                {pedido.dataConclusao && (
                  <span className="text-xs text-muted-foreground">
                    {format(new Date(pedido.dataConclusao), "dd/MM/yyyy", {
                      locale: ptBR,
                    })}
                  </span>
                )}
              </div>
              <div className="space-y-1 text-sm text-foreground">
                <p>
                  <span className="font-medium">Fornecedor:</span>{" "}
                  {pedido.fornecedor.nome}
                </p>
                <p>
                  <span className="font-medium">Comentários:</span>{" "}
                  {pedido.comentarios || "Nenhum"}
                </p>
                <p>
                  <span className="font-medium">Valor Total:</span>{" "}
                  <span className="tabular-nums">{formatBRL(calcularValorTotalPedido(pedido))}</span>
                </p>
              </div>
              <ul className="mt-3 space-y-2">
                {pedido.produtos.map((produto) => (
                  <li
                    key={produto.produtoId}
                    className="rounded-lg bg-muted p-2 text-xs text-muted-foreground"
                  >
                    <span className="font-medium text-foreground">{produto.produto?.sku}</span>{" "}
                    - {produto.produto?.nome}
                    <br />
                    Qtd: {produto.quantidade} | Custo:{" "}
                    {formatBRL(produto.custo)} | Mult:{" "}
                    {produto.multiplicador ||
                      produto.produto?.multiplicador ||
                      1}{" "}
                    | Total:{" "}
                    {formatBRL(
                      produto.quantidade *
                        produto.custo *
                        (produto.multiplicador ||
                          produto.produto?.multiplicador ||
                          1)
                    )}
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        <p className="font-display text-base font-semibold tabular-nums text-foreground">
          Total Geral: {formatBRL(calcularValorTotal())}
        </p>
      </div>
    </div>
  );
};

export default PedidosConcluidos;
