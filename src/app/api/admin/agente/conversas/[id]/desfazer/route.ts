import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { desfazerAlteracaoPeloAdmin } from "@/modules/admin/agente";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    if (typeof corpo?.propostaId !== "string") return NextResponse.json({ error: "Informe a alteração." }, { status: 400 });
    const { resultado, auditoria } = await desfazerAlteracaoPeloAdmin(admin.email, id, corpo.propostaId);
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao desfazer a alteração");
  }
}
