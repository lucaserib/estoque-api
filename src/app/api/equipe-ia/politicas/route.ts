import { NextRequest, NextResponse } from "next/server";
import { exigirPermissao } from "@/lib/permissoes";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { listarPoliticas, politicasSchema, salvarPoliticas } from "@/modules/equipeIa/politicas";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    return NextResponse.json({ politicas: await listarPoliticas(usuario.contaId) });
  } catch (error) {
    return respostaErroEquipe(error, "politicas");
  }
}

export async function PUT(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    exigirPermissao(usuario.role, "EQUIPE_IA_CONFIGURAR");
    const limite = await limitarEquipe(usuario.id, "politicas", 30, 600);
    if (limite) return limite;
    const { politicas } = politicasSchema.parse(await request.json().catch(() => ({})));
    await salvarPoliticas(usuario.contaId, politicas, usuario.id);
    return NextResponse.json({ politicas: await listarPoliticas(usuario.contaId) });
  } catch (error) {
    return respostaErroEquipe(error, "politicas");
  }
}
