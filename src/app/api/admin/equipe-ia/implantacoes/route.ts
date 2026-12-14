import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { listarImplantacoes } from "@/modules/admin/equipeIa/implantacoes";
import { SITUACOES_IMPLANTACAO } from "@/modules/equipeIa/implantacao";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json({ pedidos: await listarImplantacoes(), situacoes: SITUACOES_IMPLANTACAO });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao listar as implantações");
  }
}
