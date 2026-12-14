import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { respostaErroAdmin, verifyAdminPlataforma } from "@/helpers/verifyAdminPlataforma";
import { auditar, ipDoAdmin } from "@/modules/admin/auditoria";
import { opcoesDeTeste, testarRespostaDaNina } from "@/modules/admin/equipeIa/testar";

export const dynamic = "force-dynamic";

const esquema = z.object({
  contaId: z.string().min(1).max(100),
  mlItemId: z.string().min(1).max(40),
  pergunta: z.string().trim().min(2).max(1000),
});

export async function GET(request: NextRequest) {
  try {
    await verifyAdminPlataforma(request);
    return NextResponse.json(await opcoesDeTeste(request.nextUrl.searchParams.get("q"), request.nextUrl.searchParams.get("conta")));
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao abrir o teste da Equipe IA");
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await verifyAdminPlataforma(request);
    const corpo = esquema.safeParse(await request.json().catch(() => ({})));
    if (!corpo.success) return NextResponse.json({ error: "Escolha a conta, o anúncio e escreva a pergunta." }, { status: 400 });
    const resultado = await testarRespostaDaNina(corpo.data);
    await auditar({
      adminEmail: admin.email,
      acao: "EQUIPE_IA_TESTE",
      alvoTipo: "CONTA",
      alvoId: corpo.data.contaId,
      depois: { mlItemId: corpo.data.mlItemId, chamadas: resultado.chamadas.length, custoCentavos: resultado.custoTotalCentavos },
      motivo: "Teste da Nina pelo admin, sem publicar e sem debitar",
      ip: ipDoAdmin(request.headers),
    });
    return NextResponse.json(resultado);
  } catch (error) {
    return respostaErroAdmin(error, "Erro ao testar a Nina");
  }
}
