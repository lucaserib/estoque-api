import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUser } from "@/helpers/verifyUser";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { linhasDaConta } from "@/modules/cobranca/minhaAssinatura";
import { AssinaturaEquipeError, cancelarAssinaturaDaEquipe } from "@/modules/equipeIa/assinatura";

export const dynamic = "force-dynamic";

const corpoSchema = z.object({ linha: z.literal("equipe"), acao: z.literal("cancelar") });

export async function GET(request: NextRequest) {
  try {
    const usuario = await verifyUser(request);
    exigirPermissao(usuario.role, "INTEGRACOES_USUARIOS_ASSINATURA");
    return NextResponse.json(await linhasDaConta(usuario.contaId));
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("[ASSINATURA_LINHAS] Falha ao ler", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Não consegui abrir as cobranças agora." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await verifyUser(request);
    exigirPermissao(usuario.role, "INTEGRACOES_USUARIOS_ASSINATURA");
    const limite = await checkRateLimit("assinatura-linhas", usuario.id, 10, 600);
    if (!limite.allowed) return rateLimitResponse(limite);
    corpoSchema.parse(await request.json().catch(() => ({})));
    const { usaAte } = await cancelarAssinaturaDaEquipe(usuario.contaId);
    return NextResponse.json({ usaAte: usaAte?.toISOString() ?? null });
  } catch (error) {
    if (error instanceof AssinaturaEquipeError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    if (error instanceof z.ZodError) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("[ASSINATURA_LINHAS] Falha ao cancelar", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Não consegui cancelar agora." }, { status: 500 });
  }
}
