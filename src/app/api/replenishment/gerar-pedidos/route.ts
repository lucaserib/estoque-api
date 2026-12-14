import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { criarRascunhosDePedido } from "@/modules/compras/rascunhoPedido";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import { calcularReposicaoConta } from "@/services/reposicaoService";

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "PEDIDOS_COMPRA_EDITAR");

    const { sugestoes } = await calcularReposicaoConta(user.contaId);

    const precisaComprar = sugestoes.filter(
      (s) => s.quantidadeSugeridaCompraUnidades > 0
    );
    const candidatos = precisaComprar.filter((s) => s.fornecedorPrincipalId);
    const itensIgnoradosSemFornecedor =
      precisaComprar.length - candidatos.length;

    if (candidatos.length === 0) {
      return NextResponse.json({
        pedidosCriados: 0,
        itensIgnoradosSemFornecedor,
        pedidos: [],
      });
    }

    const pedidosCriados = await criarRascunhosDePedido(
      user.contaId,
      candidatos.map((c) => ({
        produtoId: c.produtoId,
        fornecedorId: c.fornecedorPrincipalId!,
        fornecedorNome: c.fornecedorPrincipalNome,
        caixas: c.quantidadeSugeridaCompraCaixas,
        custoMedio: c.custoMedio,
      }))
    );

    return NextResponse.json({
      pedidosCriados: pedidosCriados.length,
      itensIgnoradosSemFornecedor,
      pedidos: pedidosCriados,
    });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("[GERAR_PEDIDOS] Erro ao gerar pedidos de compra:", error);
    return NextResponse.json(
      { error: "Erro ao gerar pedidos de compra" },
      { status: 500 }
    );
  }
}
