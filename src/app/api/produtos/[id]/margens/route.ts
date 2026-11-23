import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { prisma } from "@/lib/prisma";
import { exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import { calcularMargensDosAnuncios } from "@/modules/financeiro/margemAnuncios";
import { memoriaDoCusto } from "@/modules/financeiro/dominio/margemProduto";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "VER_CUSTO");
    const { id } = await params;
    const produto = await prisma.produto.findFirst({
      where: { id, userId: user.contaId },
      select: {
        id: true,
        isKit: true,
        custoMedio: true,
        custoOrigem: true,
        custoEmbalagem: true,
        componentes: { select: { quantidade: true, produto: { select: { custoMedio: true, nome: true } } } },
        kitsComponentes: { select: { kitId: true } },
      },
    });
    if (!produto) return NextResponse.json({ error: "Produto não encontrado" }, { status: 404 });
    const margens = await calcularMargensDosAnuncios(user.contaId, {
      produtoIds: [produto.id, ...produto.kitsComponentes.map((k) => k.kitId)],
    });
    const custo = memoriaDoCusto({
      isKit: produto.isKit,
      custoMedio: produto.custoMedio,
      custoOrigem: produto.custoOrigem,
      custoEmbalagem: produto.custoEmbalagem,
      componentes: produto.componentes.map((c) => ({ quantidade: c.quantidade, custoMedio: c.produto.custoMedio, nome: c.produto.nome })),
    });
    return NextResponse.json({ margens: Object.fromEntries(margens.porAnuncio), custo });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("Erro ao calcular a margem dos anúncios:", error);
    return NextResponse.json({ error: "Erro ao calcular a margem dos anúncios" }, { status: 500 });
  }
}
