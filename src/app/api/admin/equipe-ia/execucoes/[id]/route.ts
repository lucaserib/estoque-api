import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { ErroAdmin, respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, exigirMotivo, ipDoAdmin } from "@/modules/admin/auditoria";
import { tentarDeNovoExecucao } from "@/modules/equipeIa/executor";

export const dynamic = "force-dynamic";

const esquema = z.object({ motivo: z.string() });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const { id } = await params;
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
    const motivo = exigirMotivo(corpo.data.motivo);
    const antes = await prisma.execucaoMl.findUnique({ where: { id }, select: { status: true, httpStatus: true, contaId: true, propostaId: true } });
    if (!antes) throw new ErroAdmin("Execução não encontrada.", 404);
    const resultado = await tentarDeNovoExecucao(id);
    await auditar({
      adminEmail: admin.email,
      acao: "EQUIPE_IA_TENTAR_DE_NOVO",
      alvoTipo: "EXECUCAO_ML",
      alvoId: id,
      antes,
      depois: { resultado: resultado.resultado, execucao: resultado.execucao?.status ?? null },
      motivo,
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao tentar de novo no Mercado Livre");
  }
}
