import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { detalharContaDaEquipe, executarAcaoContaEquipe } from "@/modules/admin/equipeIa/contas";

export const dynamic = "force-dynamic";

const esquema = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("pausar"), motivo: z.string() }),
  z.object({ acao: z.literal("retomar"), motivo: z.string() }),
  z.object({ acao: z.literal("teto"), tetoCentavos: z.number().int().min(0).max(10_000_000).nullable(), motivo: z.string() }),
  z.object({ acao: z.literal("creditos"), quantidade: z.number().int().min(1).max(100_000), validadeDias: z.number().int().min(1).max(730), motivo: z.string() }),
]);

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyAdminPlataforma(request);
    const { id } = await params;
    return NextResponse.json(await detalharContaDaEquipe(id));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao abrir a conta na Equipe IA");
  }
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const motivo = exigirMotivo(corpo.data.motivo);
    const { motivo: _motivo, ...acao } = corpo.data;
    void _motivo;
    const { resultado, auditoria } = await executarAcaoContaEquipe(id, acao, motivo);
    await auditar({ adminEmail: admin.email, ...auditoria, motivo, ip: ipDoAdmin(request.headers) });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao mudar a conta na Equipe IA");
  }
}
