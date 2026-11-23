import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { prisma } from "@/lib/prisma";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { definirPrecoVenda } from "@/modules/cadastro/produtos";
import { contextoDaTela } from "@/modules/cadastro/telas";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await verifyUserAtivo(request);
    const { id } = await params;
    const produto = await prisma.produto.findFirst({ where: { id, userId: user.contaId }, select: { precoBling: true } });
    if (!produto) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    if (produto.precoBling == null) {
      return NextResponse.json({ error: "Esse produto ainda não tem preço vindo do Bling." }, { status: 400 });
    }
    const resultado = await definirPrecoVenda(contextoDaTela(user), id, produto.precoBling, { origemPreco: "BLING" });
    return NextResponse.json(resultado.depois);
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao usar o preço do Bling:", error);
    return NextResponse.json({ error: "Erro ao usar o preço do Bling" }, { status: 500 });
  }
}
