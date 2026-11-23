import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import { obterAvisosConferencia } from "@/modules/financeiro/relatorios/avisosConferencia";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "FINANCEIRO_VER");
    const mes = new URL(request.url).searchParams.get("mes");
    if (!mes || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
      return NextResponse.json({ error: "Parâmetro 'mes' é obrigatório no formato AAAA-MM" }, { status: 400 });
    }
    const [ano, numero] = mes.split("-").map(Number);
    return NextResponse.json(await obterAvisosConferencia(user.contaId, { ano, mes: numero }));
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;
    console.error("Erro ao ler os avisos da conferência:", error);
    return NextResponse.json({ error: "Erro ao ler os avisos da conferência" }, { status: 500 });
  }
}
