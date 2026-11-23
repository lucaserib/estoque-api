import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { exigirVisualizacao, permissaoErrorResponse } from "@/lib/permissoes";
import { resolverPeriodoRapido } from "@/modules/financeiro/dominio/periodo";
import { calcularDesempenhoAnuncios } from "@/modules/anuncios/desempenho";

export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirVisualizacao(user.role, "VER_CUSTO");
    const periodo = resolverPeriodoRapido(new URL(request.url).searchParams.get("periodo"));
    const desempenho = await calcularDesempenhoAnuncios(user.contaId, periodo.desde, periodo.ate);
    return NextResponse.json({ periodo: { chave: periodo.chave, rotulo: periodo.rotulo }, ...desempenho });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("Erro ao calcular o desempenho dos anúncios:", error);
    return NextResponse.json({ error: "Erro ao calcular o desempenho dos anúncios" }, { status: 500 });
  }
}
