import { NextRequest, NextResponse } from "next/server";
import { AssinaturaEquipeError, cancelarAssinaturaDaEquipe } from "@/modules/equipeIa/assinatura";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    const { usaAte } = await cancelarAssinaturaDaEquipe(usuario.contaId);
    return NextResponse.json({ usaAte: usaAte?.toISOString() ?? null });
  } catch (error) {
    if (error instanceof AssinaturaEquipeError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    return respostaErroEquipe(error, "cancelar");
  }
}
