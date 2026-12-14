import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { atualizarImplantacao, mudancaImplantacaoSchema } from "@/modules/admin/equipeIa/implantacoes";

export const dynamic = "force-dynamic";

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    const mudanca = mudancaImplantacaoSchema.safeParse(corpo);
    if (!mudanca.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const { resultado, auditoria } = await atualizarImplantacao(id, mudanca.data);
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao atualizar a implantação");
  }
}
