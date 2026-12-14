import { NextRequest, NextResponse } from "next/server";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { apagarRotinaDaLoja, RotinaDaLojaError } from "@/modules/equipeIa/rotinas/daLoja";

export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    await apagarRotinaDaLoja(usuario.contaId, (await params).id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof RotinaDaLojaError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    return respostaErroEquipe(error, "rotinas");
  }
}
