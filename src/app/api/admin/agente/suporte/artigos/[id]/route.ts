import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { atualizarArtigo } from "@/modules/admin/agente";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    const { resultado, auditoria } = await atualizarArtigo(admin.email, id, corpo?.artigo ?? {});
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao atualizar o artigo");
  }
}
