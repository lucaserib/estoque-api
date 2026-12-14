import { NextRequest, NextResponse } from "next/server";
import { demonstrarNina } from "@/modules/equipeIa/demonstracao";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const maxDuration = 60;

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    const limite = await limitarEquipe(usuario.id, "demonstracao", 5, 600);
    if (limite) return limite;
    return NextResponse.json(await demonstrarNina(usuario.contaId, usuario.id));
  } catch (error) {
    return respostaErroEquipe(error, "demonstracao");
  }
}
