import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import { competenciaDe } from "@/modules/financeiro/dominio/periodo";
import { obterSeloConferencia } from "@/modules/financeiro/relatorios/conferencia";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "FINANCEIRO_VER");
    return NextResponse.json({ selo: await obterSeloConferencia(user.contaId, competenciaDe(new Date())) });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("Erro ao ler o selo da conferência:", error);
    return NextResponse.json({ error: "Erro ao ler o selo da conferência" }, { status: 500 });
  }
}
