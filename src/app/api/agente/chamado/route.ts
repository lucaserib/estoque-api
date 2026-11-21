import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { abrirChamado } from "@/modules/agente/ajuda";
import { contextoDoAgente, respostaErroAgente } from "@/modules/agente/http";

const esquema = z.object({ assunto: z.string().trim().min(3).max(1000), sessaoId: z.string().uuid().nullable().optional() });

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    const limite = await checkRateLimit("agente-chamado", user.id, 10, 3600);
    if (!limite.allowed) return rateLimitResponse(limite);
    const corpo = esquema.parse(await request.json());
    return NextResponse.json(await abrirChamado(contextoDoAgente(user), { assunto: corpo.assunto, sessaoId: corpo.sessaoId ?? null }), { status: 201 });
  } catch (error) {
    return respostaErroAgente(error, "abrir chamado");
  }
}
