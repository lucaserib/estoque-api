import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { contextoDaTela } from "@/modules/cadastro/telas";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { definirCustosFreteEmbalagem } from "@/modules/cadastro/produtos";

interface RequestBody {
  custoFreteManual?: number | null;
  custoEmbalagem?: number | null;
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const user = await verifyUserAtivo(request);
    const { id } = await params;
    const body: RequestBody = await request.json().catch(() => ({}));
    const resultado = await definirCustosFreteEmbalagem(contextoDaTela(user), id, {
      custoFreteManual: body.custoFreteManual,
      custoEmbalagem: body.custoEmbalagem,
    });
    return NextResponse.json({ id, ...resultado.depois });
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao atualizar custos de frete/embalagem do produto:", error);
    return NextResponse.json({ error: "Erro ao atualizar custos do produto" }, { status: 500 });
  }
}
