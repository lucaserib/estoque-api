import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { amostraDePergunta } from "@/modules/admin/agente";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    const tipo = request.nextUrl.searchParams.get("tipo") ?? "";
    const contaId = request.nextUrl.searchParams.get("contaId");
    return NextResponse.json(await amostraDePergunta(tipo, contaId || null));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao montar a prévia");
  }
}
