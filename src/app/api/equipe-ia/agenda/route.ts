import { NextRequest, NextResponse } from "next/server";
import { podeEditar } from "@/lib/permissoes";
import { montarAgenda } from "@/modules/equipeIa/agendaDaSemana";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const pedida = request.nextUrl.searchParams.get("semana");
    const referencia = pedida && /^\d{4}-\d{2}-\d{2}$/.test(pedida) ? new Date(`${pedida}T15:00:00Z`) : new Date();
    return NextResponse.json(await montarAgenda(usuario.contaId, podeEditar(usuario.role, "EQUIPE_IA_CONFIGURAR"), referencia));
  } catch (error) {
    return respostaErroEquipe(error, "agenda");
  }
}
