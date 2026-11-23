import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { NextRequest, NextResponse } from "next/server";
import { custosEfetivosDasLinhas, lerCustosDaNota, type CustosDaNota } from "@/modules/compras/custoEfetivo";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { Prisma, PedidoCompra } from "@prisma/client";
import { serializeWithEAN } from "@/utils/api";
import { NotificationService } from "@/services/notificationService";
import { exigirPermissao, exigirVisualizacao, permissaoErrorResponse, podeVer } from "@/lib/permissoes";
import { gerarContaAPagarDePedidoCompra } from "@/modules/financeiro/lancamentos/pedidoCompra";
import { atualizarCustoDasVendasAposMudanca } from "@/modules/financeiro/ingestao/sincronizador";

const serializeBigInt = (obj: unknown): unknown => {
  return JSON.parse(
    JSON.stringify(obj, (key, value) =>
      typeof value === "bigint" ? value.toString() : value
    )
  );
};

const calcularCustoMedioPonderado = async (
  produtoId: string,
  novaQuantidade: number,
  novoCusto: number
) => {
  try {
    const produto = await prisma.produto.findUnique({
      where: { id: produtoId },
      select: { custoMedio: true },
    });

    const estoques = await prisma.estoque.findMany({
      where: { produtoId },
      select: { quantidade: true },
    });

    const quantidadeAtual = estoques.reduce(
      (total, estoque) => total + estoque.quantidade,
      0
    );

    const custoMedioAtual = produto?.custoMedio || 0;

    if (quantidadeAtual === 0 || custoMedioAtual === 0) {
      return novoCusto;
    }

    const valorTotal =
      quantidadeAtual * custoMedioAtual + novaQuantidade * novoCusto;
    const quantidadeTotal = quantidadeAtual + novaQuantidade;

    if (quantidadeTotal <= 0) return 0;

    const novoCustoMedio = Math.round(valorTotal / quantidadeTotal);


    return novoCustoMedio;
  } catch (error) {
    console.error("Erro ao calcular custo médio ponderado:", error);
    throw error;
  }
};

interface ProdutoRecebido {
  produtoId: string;
  quantidade: number;
  custo: number;
  multiplicador?: number;
}

interface RequestBodyPost {
  fornecedorId: string;
  produtos: ProdutoRecebido[];
  comentarios?: string;
  dataPrevista?: string;
  custosNota?: Partial<CustosDaNota>;
}

interface RequestBodyPut {
  pedidoId: number;
  armazemId: string;
  produtosRecebidos: ProdutoRecebido[];
  comentarios?: string;
  custosNota?: Partial<CustosDaNota>;
}

function custosDaNotaOuErro(entrada: unknown): CustosDaNota | NextResponse {
  try {
    return lerCustosDaNota(entrada);
  } catch (erro) {
    return NextResponse.json({ error: erro instanceof Error ? erro.message : "Custos da nota inválidos" }, { status: 400 });
  }
}

interface RequestBodyDelete {
  pedidoId: number;
}

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "PEDIDOS_COMPRA_EDITAR");
    const body: RequestBodyPost = await request.json();
    const { fornecedorId, produtos, comentarios, dataPrevista } = body;
    const custosNota = custosDaNotaOuErro(body.custosNota);
    if (custosNota instanceof NextResponse) return custosNota;

    if (!fornecedorId || !produtos || produtos.length === 0) {
      return NextResponse.json(
        { error: "Fornecedor e produtos são obrigatórios" },
        { status: 400 }
      );
    }

    for (const produto of produtos) {
      if (!Number.isInteger(produto.custo) || produto.custo < 0) {
        return NextResponse.json(
          { error: "Custo deve ser um valor inteiro não-negativo em centavos" },
          { status: 400 }
        );
      }
    }

    const efetivos = custosEfetivosDasLinhas(
      produtos.map((p) => ({ custo: Math.round(p.custo), quantidade: p.quantidade, multiplicador: p.multiplicador || 1 })),
      custosNota
    );
    const pedido = await prisma.pedidoCompra.create({
      data: {
        userId: user.contaId,
        fornecedorId,
        comentarios,
        status: "pendente",
        dataPrevista: dataPrevista ? new Date(dataPrevista) : null,
        ...custosNota,
        produtos: {
          create: produtos.map((produto, i) => ({
            produtoId: produto.produtoId,
            quantidade: produto.quantidade,
            custo: Math.round(produto.custo),
            multiplicador: produto.multiplicador || 1,
            custoUnitarioEfetivo: efetivos[i].custoUnitarioEfetivo,
          })),
        },
      },
      include: {
        fornecedor: true,
        produtos: {
          include: {
            produto: true,
          },
        },
      },
    });

    return NextResponse.json(serializeWithEAN(pedido), { status: 201 });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao criar pedido de compra:", error);
    return NextResponse.json(
      { error: "Erro ao criar pedido de compra" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session || !session.user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    exigirVisualizacao(session.user.role, "PEDIDOS_COMPRA_VER");

    const searchParams = request.nextUrl.searchParams;
    const status = searchParams.get("status");
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const fornecedorId = searchParams.get("fornecedorId");

    const baseQuery: Prisma.PedidoCompraFindManyArgs = {
      where: {
        userId: session.user.contaId,
        ...(status && { status: status }),
        ...(fornecedorId && { fornecedorId: fornecedorId }),
      },
      include: {
        fornecedor: true,
        produtos: {
          include: {
            produto: true,
          },
        },
      },
      orderBy: {
        id: "desc",
      },
    };

    if (startDate || endDate) {
      type DateFilter = {
        dataConclusao?: {
          gte?: Date;
          lte?: Date;
        };
        dataPrevista?: {
          gte?: Date;
          lte?: Date;
        };
      };

      const dateFilter: DateFilter = {};

      if (startDate) {
        const parsedStartDate = new Date(startDate);

        if (status === "confirmado") {
          dateFilter.dataConclusao = {
            ...dateFilter.dataConclusao,
            gte: parsedStartDate,
          };
        }
        else {
          dateFilter.dataPrevista = {
            ...dateFilter.dataPrevista,
            gte: parsedStartDate,
          };
        }
      }

      if (endDate) {
        const parsedEndDate = new Date(endDate);

        parsedEndDate.setHours(23, 59, 59, 999);

        if (status === "confirmado") {
          dateFilter.dataConclusao = {
            ...dateFilter.dataConclusao,
            lte: parsedEndDate,
          };
        }
        else {
          dateFilter.dataPrevista = {
            ...dateFilter.dataPrevista,
            lte: parsedEndDate,
          };
        }
      }

      baseQuery.where = {
        ...baseQuery.where,
        ...dateFilter,
      };
    }

    const pedidos = await prisma.pedidoCompra.findMany(baseQuery);

    type PedidoCompra = (typeof pedidos)[0] & {
      produtos?: {
        id: string;
        produtoId: string;
        quantidade: number;
        custo: number;
        multiplicador: number;
        produto?: { custoMedio: number | null } & Record<string, unknown>;
      }[];
    };

    const verCusto = podeVer(session.user.role, "VER_CUSTO");

    const pedidosWithProducts = pedidos.map((pedido) => {
      const pedidoWithProdutos = pedido as PedidoCompra;

      if (
        !pedidoWithProdutos.produtos ||
        pedidoWithProdutos.produtos.length === 0
      ) {
        console.warn(`Pedido #${pedido.id} não tem produtos associados`);
      }

      if (verCusto) return pedidoWithProdutos;

      return {
        ...pedidoWithProdutos,
        produtos: pedidoWithProdutos.produtos?.map((produtoPedido) => ({
          ...produtoPedido,
          custo: 0,
          produto: produtoPedido.produto ? { ...produtoPedido.produto, custoMedio: null } : undefined,
        })),
      };
    });

    return NextResponse.json(serializeWithEAN(pedidosWithProducts));
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao buscar pedidos:", error);
    return NextResponse.json(
      { error: "Erro ao buscar pedidos" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "PEDIDOS_COMPRA_EDITAR");
    const body: RequestBodyPut = await request.json();
    const { pedidoId, armazemId, produtosRecebidos, comentarios } = body;

    if (!pedidoId || !armazemId || !produtosRecebidos) {
      return NextResponse.json(
        { error: "Pedido, armazém e produtos recebidos são obrigatórios" },
        { status: 400 }
      );
    }

    for (const produto of produtosRecebidos) {
      if (!Number.isInteger(produto.custo) || produto.custo < 0) {
        return NextResponse.json(
          { error: "Custo deve ser um valor inteiro não-negativo em centavos" },
          { status: 400 }
        );
      }
    }

    const armazemExiste = await prisma.armazem.findUnique({
      where: { id: armazemId },
    });
    if (!armazemExiste) {
      return NextResponse.json(
        { error: "Armazém não encontrado" },
        { status: 404 }
      );
    }

    const pedidoExiste = await prisma.pedidoCompra.findUnique({
      where: { id: pedidoId },
      include: {
        produtos: true,
        fornecedor: true,
      },
    });

    if (!pedidoExiste) {
      return NextResponse.json(
        { error: "Pedido não encontrado" },
        { status: 404 }
      );
    }

    if (pedidoExiste.userId !== user.contaId) {
      return NextResponse.json(
        { error: "Não autorizado a modificar este pedido" },
        { status: 403 }
      );
    }

    const custosNota = custosDaNotaOuErro(
      body.custosNota ?? {
        freteCompra: pedidoExiste.freteCompra,
        ipi: pedidoExiste.ipi,
        icmsSt: pedidoExiste.icmsSt,
        seguro: pedidoExiste.seguro,
        outrasDespesas: pedidoExiste.outrasDespesas,
        desconto: pedidoExiste.desconto,
      }
    );
    if (custosNota instanceof NextResponse) return custosNota;
    const efetivosRecebidos = custosEfetivosDasLinhas(
      produtosRecebidos.map((p) => {
        const doPedido = pedidoExiste.produtos.find((produto) => produto.produtoId === p.produtoId);
        return { custo: p.custo, quantidade: p.quantidade, multiplicador: p.multiplicador || doPedido?.multiplicador || 1 };
      }),
      custosNota
    );

    const produtosNaoRecebidos: ProdutoRecebido[] = [];

    await Promise.all(
      produtosRecebidos.map(async (produtoRecebido, indiceRecebido) => {
        const custoEfetivoRecebido =
          efetivosRecebidos[indiceRecebido]?.custoUnitarioEfetivo ?? produtoRecebido.custo;
        const produtoPedido = pedidoExiste.produtos.find(
          (produto) => produto.produtoId === produtoRecebido.produtoId
        );

        if (produtoPedido) {
          const quantidadeNaoRecebida =
            produtoPedido.quantidade - produtoRecebido.quantidade;

          if (quantidadeNaoRecebida > 0) {
            produtosNaoRecebidos.push({
              produtoId: produtoPedido.produtoId,
              quantidade: quantidadeNaoRecebida,
              custo: produtoPedido.custo,
              multiplicador: produtoPedido.multiplicador,
            });
          }

          await prisma.pedidoProduto.update({
            where: { id: produtoPedido.id },
            data: {
              quantidade: produtoRecebido.quantidade,
              custo: produtoRecebido.custo,
              multiplicador:
                produtoRecebido.multiplicador ||
                produtoPedido.multiplicador ||
                1,
              custoUnitarioEfetivo: custoEfetivoRecebido,
            },
          });

          const estoqueExiste = await prisma.estoque.findFirst({
            where: { produtoId: produtoRecebido.produtoId, armazemId },
          });

          const quantidadeFinal =
            produtoRecebido.quantidade *
            (produtoRecebido.multiplicador || produtoPedido.multiplicador || 1);

          const novoCustoMedio = await calcularCustoMedioPonderado(
            produtoRecebido.produtoId,
            quantidadeFinal,
            custoEfetivoRecebido
          );

          if (estoqueExiste) {
            await prisma.estoque.update({
              where: {
                produtoId_armazemId: {
                  produtoId: produtoRecebido.produtoId,
                  armazemId,
                },
              },
              data: { quantidade: { increment: quantidadeFinal } },
            });
          } else {
            await prisma.estoque.create({
              data: {
                produtoId: produtoRecebido.produtoId,
                armazemId,
                quantidade: quantidadeFinal,
              },
            });
          }

          await prisma.produto.update({
            where: { id: produtoRecebido.produtoId },
            data: { custoMedio: novoCustoMedio },
          });
        }
      })
    );

    let novoPedidoId = null;
    if (produtosNaoRecebidos.length > 0) {
      const novoPedido = await prisma.pedidoCompra.create({
        data: {
          userId: user.contaId,
          fornecedorId: pedidoExiste.fornecedorId,
          comentarios: `Produtos não recebidos do pedido #${pedidoExiste.id}`,
          status: "pendente",
          produtos: {
            create: produtosNaoRecebidos.map((produto) => ({
              produtoId: produto.produtoId,
              quantidade: produto.quantidade,
              custo: produto.custo,
              multiplicador: produto.multiplicador || 1,
            })),
          },
        },
      });

      novoPedidoId = novoPedido.id;
    }

    const pedidoAtualizado = await prisma.pedidoCompra.update({
      where: { id: pedidoId },
      data: {
        status: "confirmado",
        armazemId,
        dataConclusao: new Date(),
        ...custosNota,
        comentarios:
          comentarios !== undefined ? comentarios : pedidoExiste.comentarios,
      },
      include: {
        produtos: {
          include: {
            produto: true,
          },
        },
        fornecedor: true,
      },
    });

    await NotificationService.notifyPedidoConcluido(
      user.id,
      pedidoAtualizado.fornecedor?.nome ?? "sem fornecedor"
    );
    await atualizarCustoDasVendasAposMudanca(
      user.contaId,
      pedidoAtualizado.produtos.map((p) => p.produtoId)
    );

    try {
      const configGeral = await prisma.configuracaoGeral.findUnique({
        where: { userId: user.contaId },
        select: { gerarContaAPagarAoConfirmarCompra: true, prazoPagamentoPadraoDias: true },
      });
      if (configGeral?.gerarContaAPagarAoConfirmarCompra ?? true) {
        const prazoDias = configGeral?.prazoPagamentoPadraoDias ?? 30;
        const vencimento = new Date(
          pedidoAtualizado.dataConclusao!.getTime() + prazoDias * 24 * 60 * 60 * 1000
        );
        await gerarContaAPagarDePedidoCompra(user.contaId, user.id, pedidoAtualizado.id, {
          vencimento,
        });
      }
    } catch (error) {
      console.error(
        `[PEDIDO_COMPRA] Erro ao gerar conta a pagar automática do pedido ${pedidoAtualizado.id}:`,
        error
      );
    }

    return NextResponse.json({
      message: "Pedido confirmado e estoque atualizado com sucesso",
      pedido: serializeWithEAN(pedidoAtualizado),
      novoPedidoId,
    });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao confirmar pedido:", error);
    return NextResponse.json(
      { error: "Erro ao confirmar pedido e atualizar estoque" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "PEDIDOS_COMPRA_EDITAR");
    const body: RequestBodyDelete = await request.json();
    const { pedidoId } = body;

    if (!pedidoId) {
      return NextResponse.json(
        { error: "ID do pedido é obrigatório" },
        { status: 400 }
      );
    }

    const pedido = await prisma.pedidoCompra.findUnique({
      where: { id: pedidoId },
    });

    if (!pedido) {
      return NextResponse.json(
        { error: "Pedido não encontrado" },
        { status: 404 }
      );
    }

    if (pedido.userId !== user.contaId) {
      return NextResponse.json(
        { error: "Não autorizado a excluir este pedido" },
        { status: 403 }
      );
    }

    await prisma.pedidoProduto.deleteMany({ where: { pedidoId } });

    await prisma.pedidoCompra.delete({ where: { id: pedidoId } });

    return NextResponse.json({
      message: "Pedido deletado com sucesso",
      pedidoId,
    });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao deletar pedido:", error);
    return NextResponse.json(
      { error: "Erro ao deletar pedido" },
      { status: 500 }
    );
  }
}
