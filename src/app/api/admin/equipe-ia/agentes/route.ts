import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { metricasDosAgentes } from "@/modules/admin/equipeIa/agentes";
import { lerPeriodoAdmin } from "@/modules/admin/equipeIa/periodo";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json(await metricasDosAgentes(lerPeriodoAdmin(request.nextUrl.searchParams.get("periodo"))));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao ler os agentes da Equipe IA");
  }
}
