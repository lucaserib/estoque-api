import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarContasDaEquipe } from "@/modules/admin/equipeIa/contas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json({ contas: await listarContasDaEquipe(request.nextUrl.searchParams.get("q")) });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar as contas da Equipe IA");
  }
}
