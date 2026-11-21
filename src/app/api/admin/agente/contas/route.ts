import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { buscarContas } from "@/modules/admin/agente";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json({ contas: await buscarContas(request.nextUrl.searchParams.get("busca") ?? "") });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao buscar contas");
  }
}
