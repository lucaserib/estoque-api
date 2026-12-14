import { prisma } from "@/lib/prisma";

export interface ItemParaRascunho {
  produtoId: string;
  fornecedorId: string;
  fornecedorNome: string | null;
  caixas: number;
  custoMedio: number | null;
}

export interface RascunhoCriado {
  id: number;
  fornecedorId: string;
  fornecedorNome: string | null;
  itens: number;
}

export const COMENTARIO_RASCUNHO_REPOSICAO = "Rascunho gerado automaticamente pela sugestão de reposição.";

export async function criarRascunhosDePedido(contaId: string, itens: ItemParaRascunho[], comentarios: string = COMENTARIO_RASCUNHO_REPOSICAO): Promise<RascunhoCriado[]> {
  if (itens.length === 0) return [];
  const produtoFornecedores = await prisma.produtoFornecedor.findMany({
    where: { produtoId: { in: itens.map((i) => i.produtoId) }, principal: true },
    select: { produtoId: true, preco: true, precoUnitario: true, multiplicador: true },
  });
  const precoPorProduto = new Map(produtoFornecedores.map((pf) => [pf.produtoId, pf]));
  const porFornecedor = new Map<string, ItemParaRascunho[]>();
  for (const item of itens) porFornecedor.set(item.fornecedorId, [...(porFornecedor.get(item.fornecedorId) ?? []), item]);

  const criados: RascunhoCriado[] = [];
  for (const [fornecedorId, doFornecedor] of porFornecedor) {
    const pedido = await prisma.pedidoCompra.create({
      data: {
        userId: contaId,
        fornecedorId,
        status: "pendente",
        comentarios,
        produtos: {
          create: doFornecedor.map((item) => {
            const fornecedorProduto = precoPorProduto.get(item.produtoId);
            const multiplicador = Math.max(1, Math.round(fornecedorProduto?.multiplicador ?? 1));
            const custoPorUnidade = fornecedorProduto?.precoUnitario
              ? fornecedorProduto.precoUnitario
              : fornecedorProduto?.preco
                ? fornecedorProduto.preco / multiplicador
                : item.custoMedio ?? 0;
            const custo = Math.max(0, Math.round(custoPorUnidade));
            return { produtoId: item.produtoId, quantidade: Math.max(1, item.caixas), custo, multiplicador, custoUnitarioEfetivo: custo };
          }),
        },
      },
      select: { id: true, fornecedorId: true },
    });
    criados.push({ id: pedido.id, fornecedorId: pedido.fornecedorId, fornecedorNome: doFornecedor[0].fornecedorNome, itens: doFornecedor.length });
  }
  return criados;
}
