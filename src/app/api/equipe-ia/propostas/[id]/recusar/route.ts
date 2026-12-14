import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { recusar } from "@/modules/equipeIa/decisoes";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({ motivo: z.string().trim().min(1, "Diga o motivo da recusa.").max(300) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const limite = await limitarEquipe(usuario.id, "decidir", 120, 600);
    if (limite) return limite;
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { id } = await params;
    const resultado = await recusar(usuario.contaId, id, { id: usuario.id, role: usuario.role }, corpo.motivo);
    return NextResponse.json(resultado, { status: resultado.status === "REPETIDA" ? 409 : 200 });
  } catch (error) {
    return respostaErroEquipe(error, "recusar");
  }
}
