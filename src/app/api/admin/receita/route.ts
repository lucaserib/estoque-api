import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { assinaturasDaEquipe, listarAlertasDeCobranca, listarDivergencias, mrrDoSkubo, receitaPorLinha } from "@/modules/admin/receita";
import { competenciaDe } from "@/modules/cobranca/livro";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const pedida = request.nextUrl.searchParams.get("competencia");
    const competencia = pedida && /^\d{4}-\d{2}$/.test(pedida) ? pedida : competenciaDe(new Date());
    const [linhas, skubo, equipe, divergencias, alertas] = await Promise.all([receitaPorLinha(competencia), mrrDoSkubo(), assinaturasDaEquipe(), listarDivergencias("ABERTA"), listarAlertasDeCobranca()]);
    return NextResponse.json({ competencia, linhas, skubo, equipe, divergencias, alertas, nfseLigada: Boolean(process.env.NFSE_PROVEDOR) });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao ler a receita");
  }
}
