import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { criarAprendizado, listarAprendizados } from "@/modules/equipeIa/aprendizados";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({ agente: z.enum(["nina"]).default("nina"), regra: z.string().trim().min(3).max(500) });

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    return NextResponse.json({ aprendizados: await listarAprendizados(usuario.contaId) });
  } catch (error) {
    return respostaErroEquipe(error, "aprendizados");
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    return NextResponse.json({ aprendizado: await criarAprendizado({ contaId: usuario.contaId, agente: corpo.agente, regra: corpo.regra, autorId: usuario.id }) }, { status: 201 });
  } catch (error) {
    return respostaErroEquipe(error, "aprendizados");
  }
}
