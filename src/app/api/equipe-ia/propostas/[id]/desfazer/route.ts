import { NextRequest, NextResponse } from "next/server";
import { desfazer } from "@/modules/equipeIa/executor";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const limite = await limitarEquipe(usuario.id, "decidir", 120, 600);
    if (limite) return limite;
    const { id } = await params;
    const resultado = await desfazer(usuario.contaId, id, { id: usuario.id, role: usuario.role });
    return NextResponse.json(resultado, { status: resultado.status === "DESFEITA" ? 200 : 409 });
  } catch (error) {
    return respostaErroEquipe(error, "desfazer");
  }
}
