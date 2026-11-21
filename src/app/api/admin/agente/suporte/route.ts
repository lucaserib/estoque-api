import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarSuporte } from "@/modules/admin/agente";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json(await listarSuporte());
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar o suporte do Kubo");
  }
}
