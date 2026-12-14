import { NextRequest, NextResponse } from "next/server";
import { novidadesDaSala } from "@/modules/equipeIa/sala";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const bruto = request.nextUrl.searchParams.get("desde");
    const desde = bruto && /^\d{1,19}$/.test(bruto) ? BigInt(bruto) : null;
    return NextResponse.json(await novidadesDaSala(usuario, desde));
  } catch (error) {
    return respostaErroEquipe(error, "eventos");
  }
}
