import { NextRequest, NextResponse } from "next/server";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { montarDiagnosticoGratis } from "@/modules/equipeIa/diagnosticoGratis";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    if (!(await obterAcessoEquipe(usuario.contaId)).disponivel) return NextResponse.json({ error: "Equipe IA indisponível." }, { status: 404 });
    const limite = await limitarEquipe(usuario.id, "diagnostico", 20, 600);
    if (limite) return limite;
    return NextResponse.json(await montarDiagnosticoGratis(usuario.contaId, usuario.podeVerCusto));
  } catch (error) {
    return respostaErroEquipe(error, "diagnostico");
  }
}
