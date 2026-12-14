import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { AssinaturaEquipeError, assinarPlanoDaEquipe } from "@/modules/equipeIa/assinatura";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({ plano: z.string().trim().min(2).max(30) });

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    const limite = await limitarEquipe(usuario.id, "assinar", 10, 600);
    if (limite) return limite;
    const { plano } = corpoSchema.parse(await request.json().catch(() => ({})));
    const resultado = await assinarPlanoDaEquipe({
      usuario: { id: usuario.id, contaId: usuario.contaId, email: usuario.email ?? "", emailVerificadoEm: usuario.emailVerificadoEm ?? null },
      planoId: plano,
    });
    return NextResponse.json(resultado);
  } catch (error) {
    if (error instanceof AssinaturaEquipeError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
    return respostaErroEquipe(error, "assinar");
  }
}
