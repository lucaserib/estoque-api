import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { permissaoErrorResponse } from "@/lib/permissoes";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { definirForaDeLinha } from "@/modules/cadastro/produtos";
import { contextoDaTela } from "@/modules/cadastro/telas";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await verifyUserAtivo(request);
    const { id } = await params;
    const corpo = (await request.json().catch(() => ({}))) as { foraDeLinha?: unknown };
    if (typeof corpo.foraDeLinha !== "boolean") {
      return NextResponse.json({ error: "Informe foraDeLinha como verdadeiro ou falso." }, { status: 400 });
    }
    const resultado = await definirForaDeLinha(contextoDaTela(user), id, corpo.foraDeLinha);
    return NextResponse.json(resultado.depois);
  } catch (error) {
    const resposta = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (resposta) return resposta;
    console.error("Erro ao marcar o produto como fora de linha:", error);
    return NextResponse.json({ error: "Erro ao marcar o produto como fora de linha" }, { status: 500 });
  }
}
