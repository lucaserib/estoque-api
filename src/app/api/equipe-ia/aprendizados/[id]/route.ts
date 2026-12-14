import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { editarAprendizado } from "@/modules/equipeIa/aprendizados";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({ regra: z.string().trim().min(3).max(500).optional(), ativa: z.boolean().optional() });

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { id } = await params;
    const aprendizado = await editarAprendizado(usuario.contaId, id, corpo);
    if (!aprendizado) return NextResponse.json({ error: "Regra não encontrada." }, { status: 404 });
    return NextResponse.json({ aprendizado });
  } catch (error) {
    return respostaErroEquipe(error, "aprendizado");
  }
}
