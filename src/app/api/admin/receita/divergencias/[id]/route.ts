import { NextRequest, NextResponse } from "next/server";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { marcarDivergenciaConferida, reprocessarDivergenciaDoAdmin } from "@/modules/admin/receita";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = await request.json().catch(() => ({}));
    const motivo = exigirMotivo(corpo?.motivo);
    if (corpo?.acao !== "reprocessar" && corpo?.acao !== "conferida") return NextResponse.json({ error: "Ação inválida." }, { status: 400 });
    const { resultado, auditoria } = corpo.acao === "reprocessar" ? await reprocessarDivergenciaDoAdmin(id, admin.email) : await marcarDivergenciaConferida(id, admin.email);
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao tratar a divergência");
  }
}
