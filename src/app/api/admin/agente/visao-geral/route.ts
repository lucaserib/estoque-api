import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { visaoGeralAgente } from "@/modules/admin/agente";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const dias = Math.min(180, Math.max(7, Number(request.nextUrl.searchParams.get("dias")) || 30));
    return NextResponse.json(await visaoGeralAgente(dias));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao montar a visão geral do Kubo");
  }
}
