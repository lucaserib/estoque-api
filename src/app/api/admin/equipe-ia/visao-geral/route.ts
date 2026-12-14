import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { lerPeriodoAdmin } from "@/modules/admin/equipeIa/periodo";
import { visaoGeralEquipe } from "@/modules/admin/equipeIa/visaoGeral";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json(await visaoGeralEquipe(lerPeriodoAdmin(request.nextUrl.searchParams.get("periodo"))));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao montar a visão geral da Equipe IA");
  }
}
