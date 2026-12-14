import { NextRequest, NextResponse } from "next/server";
import { listarPropostas } from "@/modules/equipeIa/sala";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const status = request.nextUrl.searchParams.get("status") === "decididas" ? "DECIDIDA" : "ABERTA";
    return NextResponse.json({ propostas: await listarPropostas(usuario.contaId, usuario.role, usuario.podeVerCusto, { status, limite: 100 }) });
  } catch (error) {
    return respostaErroEquipe(error, "propostas");
  }
}
