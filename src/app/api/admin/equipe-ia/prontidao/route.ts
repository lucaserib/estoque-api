import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { montarProntidao } from "@/modules/admin/equipeIa/prontidao";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json(await montarProntidao());
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao montar a prontidão da Equipe IA");
  }
}
