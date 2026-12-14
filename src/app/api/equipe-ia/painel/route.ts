import { NextRequest, NextResponse } from "next/server";
import { montarPainel } from "@/modules/equipeIa/painel";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    return NextResponse.json(await montarPainel(usuario));
  } catch (error) {
    return respostaErroEquipe(error, "painel");
  }
}
