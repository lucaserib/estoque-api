import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarRecalculoCiclo19 } from "@/modules/financeiro/recalculo/admin";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json({ contas: await listarRecalculoCiclo19() });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar o recálculo do Ciclo 19");
  }
}
