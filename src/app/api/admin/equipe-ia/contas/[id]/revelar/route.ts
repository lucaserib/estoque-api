import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { revelarTextosDoTrabalho } from "@/modules/admin/equipeIa/contas";

export const dynamic = "force-dynamic";

const esquema = z.object({ trabalhoId: z.string().min(1).max(100), motivo: z.string() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const motivo = exigirMotivo(corpo.data.motivo);
    const textos = await revelarTextosDoTrabalho(id, corpo.data.trabalhoId);
    await auditar({
      adminEmail: admin.email,
      acao: "EQUIPE_IA_VER_TEXTO_DO_COMPRADOR",
      alvoTipo: "TRABALHO_EQUIPE_IA",
      alvoId: corpo.data.trabalhoId,
      depois: { contaId: id },
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json(textos);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao abrir o texto do comprador");
  }
}
