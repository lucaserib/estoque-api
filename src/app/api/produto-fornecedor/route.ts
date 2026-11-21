import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { contextoDaTela } from "@/modules/cadastro/telas";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { atualizarVinculoFornecedor, desvincularFornecedor, vincularFornecedor } from "@/modules/cadastro/fornecedores";

const serializeBigInt = (obj: unknown): unknown => {
  if (obj === null || obj === undefined) return obj;

  try {
    return JSON.parse(
      JSON.stringify(obj, (key, value) => {
        if (typeof value === "bigint") {
          return value.toString();
        }
        return value;
      })
    );
  } catch (error) {
    console.error("Erro ao serializar objeto:", error);
    return obj;
  }
};

interface RequestBody {
  produtoId: string;
  fornecedorId: string;
  id?: number;
  preco: number;
  multiplicador: number;
  codigoNF: string;
  prazoEntregaDias?: number | null;
  quantidadeMinima?: number | null;
  principal?: boolean;
  codigoNoFornecedor?: string | null;
}

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    const body: RequestBody = await request.json();
    const { produtoId, fornecedorId, preco, multiplicador, codigoNF, prazoEntregaDias, quantidadeMinima, principal, codigoNoFornecedor } = body;

    if (!produtoId || !fornecedorId || preco === undefined || !multiplicador || !codigoNF) {
      return NextResponse.json({ error: "Todos os campos são obrigatórios!" }, { status: 400 });
    }

    const precoNumerico = typeof preco === "number" ? preco : parseFloat(preco as string);
    if (isNaN(precoNumerico) || precoNumerico < 0) {
      return NextResponse.json({ error: "Preço inválido" }, { status: 400 });
    }

    const resultado = await vincularFornecedor(
      contextoDaTela(user),
      produtoId,
      {
        fornecedorId,
        precoCentavos: Math.round(precoNumerico * 100),
        multiplicador: Number(multiplicador),
        codigoNF,
        prazoEntregaDias: prazoEntregaDias ?? null,
        quantidadeMinima: quantidadeMinima ?? null,
        codigoNoFornecedor: codigoNoFornecedor || null,
        principal: principal === true,
      },
      { exigirNovo: true }
    );

    const vinculo = await prisma.produtoFornecedor.findUnique({ where: { id: Number(resultado.depois.vinculoId) } });
    return NextResponse.json(vinculo, { status: 201 });
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao vincular fornecedor:", error);
    return NextResponse.json({ error: "Erro ao vincular fornecedor" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);

    const { searchParams } = new URL(request.url);
    const fornecedorId = searchParams.get("fornecedorId");
    const produtoId = searchParams.get("produtoId");

    if (!fornecedorId && !produtoId) {
      return NextResponse.json(
        { error: "FornecedorId ou ProdutoId é obrigatório" },
        { status: 400 }
      );
    }

    if (fornecedorId) {
      const fornecedor = await prisma.fornecedor.findFirst({
        where: {
          id: fornecedorId,
          userId: user.contaId,
        },
      });

      if (!fornecedor) {
        console.error(
          `API /produto-fornecedor - Fornecedor não encontrado ou não autorizado: ${fornecedorId} para usuário ${user.id}`
        );
        return NextResponse.json(
          { error: "Fornecedor não encontrado ou não autorizado" },
          { status: 404 }
        );
      }

      const produtos = await prisma.produtoFornecedor.findMany({
        where: {
          fornecedorId: fornecedorId,
          produto: {
            userId: user.contaId,
          },
        },
        include: {
          produto: true,
        },
      });

      const serializedProdutos = serializeBigInt(produtos);

      return NextResponse.json(serializedProdutos, { status: 200 });
    } else if (produtoId) {
      
      const produto = await prisma.produto.findFirst({
        where: {
          id: produtoId,
          userId: user.contaId,
        },
      });

      if (!produto) {
        console.error(
          `API /produto-fornecedor - Produto não encontrado ou não autorizado: ${produtoId}`
        );
        return NextResponse.json(
          { error: "Produto não encontrado ou não autorizado" },
          { status: 404 }
        );
      }

      const fornecedores = await prisma.produtoFornecedor.findMany({
        where: {
          produtoId: produtoId,
          fornecedor: {
            userId: user.contaId,
          },
        },
        include: {
          fornecedor: true,
        },
      });

      return NextResponse.json(serializeBigInt(fornecedores), { status: 200 });
    }

    return NextResponse.json([], { status: 200 });
  } catch (error) {
    const respostaAcesso = permissaoErrorResponse(error);
    if (respostaAcesso) return respostaAcesso;
    console.error("Erro ao buscar produtos ou fornecedores:", error);
    return NextResponse.json(
      { error: "Erro ao buscar produtos ou fornecedores" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID é obrigatório" }, { status: 400 });
    }
    await desvincularFornecedor(contextoDaTela(user), Number(id));
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao deletar fornecedor:", error);
    return NextResponse.json({ error: "Erro ao deletar fornecedor" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    const body: RequestBody = await request.json();
    const { id, preco, multiplicador, codigoNF, prazoEntregaDias, quantidadeMinima, principal, codigoNoFornecedor } = body;

    if (!id || preco === undefined || !multiplicador || !codigoNF) {
      return NextResponse.json({ error: "ID, Preço, Multiplicador e Código NF são obrigatórios" }, { status: 400 });
    }

    const precoNumerico = typeof preco === "number" ? preco : parseFloat(preco as string);
    if (isNaN(precoNumerico) || precoNumerico < 0) {
      return NextResponse.json({ error: "Preço inválido" }, { status: 400 });
    }

    const resultado = await atualizarVinculoFornecedor(contextoDaTela(user), Number(id), {
      precoCentavos: Math.round(precoNumerico * 100),
      multiplicador: Number(multiplicador),
      codigoNF,
      prazoEntregaDias: prazoEntregaDias ?? null,
      quantidadeMinima: quantidadeMinima ?? null,
      codigoNoFornecedor: codigoNoFornecedor || null,
      principal: principal === true,
    });

    const vinculo = await prisma.produtoFornecedor.findUnique({ where: { id: Number(resultado.depois.vinculoId) } });
    return NextResponse.json(serializeBigInt(vinculo), { status: 200 });
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao atualizar fornecedor:", error);
    return NextResponse.json({ error: "Erro ao atualizar fornecedor" }, { status: 500 });
  }
}
