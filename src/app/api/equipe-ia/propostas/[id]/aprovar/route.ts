import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { aprovar } from "@/modules/equipeIa/decisoes";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({
  texto: z.string().max(2000).nullish(),
  usarSempre: z.boolean().optional(),
  corrigiuFato: z.boolean().optional(),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const limite = await limitarEquipe(usuario.id, "decidir", 120, 600);
    if (limite) return limite;
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { id } = await params;
    const resultado = await aprovar({ contaId: usuario.contaId, propostaId: id, autor: { id: usuario.id, role: usuario.role }, ...corpo });
    const status = resultado.status === "EXECUTADA" || resultado.status === "SIMULADA" || resultado.status === "FEITO" ? 200 : resultado.status === "REPETIDA" ? 409 : 422;
    return NextResponse.json(resultado, { status });
  } catch (error) {
    return respostaErroEquipe(error, "aprovar");
  }
}
