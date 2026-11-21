import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { criarArtigo } from "@/modules/admin/agente";

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    const { resultado, auditoria } = await criarArtigo(admin.email, corpo?.artigo ?? {}, typeof corpo?.duvidaId === "string" ? corpo.duvidaId : null);
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado, { status: 201 });
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao criar o artigo");
  }
}
