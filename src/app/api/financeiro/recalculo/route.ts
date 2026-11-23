import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import { compararRetratos } from "@/modules/financeiro/recalculo/ciclo19";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "FINANCEIRO_VER");
    return NextResponse.json({ meses: await compararRetratos(user.contaId) });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("Erro ao ler o recálculo:", error);
    return NextResponse.json({ error: "Erro ao ler o recálculo" }, { status: 500 });
  }
}
