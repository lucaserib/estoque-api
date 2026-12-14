import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { aprovar } from "@/modules/equipeIa/decisoes";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const maxDuration = 60;

const corpoSchema = z.object({ ids: z.array(z.string().uuid()).min(1).max(20) });

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const limite = await limitarEquipe(usuario.id, "decidir", 120, 600);
    if (limite) return limite;
    const { ids } = corpoSchema.parse(await request.json().catch(() => ({})));
    const respostas = await prisma.propostaEquipeIa.findMany({
      where: { id: { in: ids }, contaId: usuario.contaId, status: "ABERTA", tipoAcao: { in: ["RESPONDER_PERGUNTA", "RESPONDER_MENSAGEM"] } },
      select: { id: true, depois: true },
    });
    const comTexto = respostas.filter((r) => {
      const texto = (r.depois as Record<string, unknown> | null)?.texto;
      return typeof texto === "string" && texto.trim().length > 0;
    });
    const resultados = [];
    for (const proposta of comTexto) {
      const resultado = await aprovar({ contaId: usuario.contaId, propostaId: proposta.id, autor: { id: usuario.id, role: usuario.role } });
      resultados.push({ id: proposta.id, status: resultado.status, mensagem: resultado.mensagem });
    }
    return NextResponse.json({ resultados, ignoradas: ids.length - comTexto.length });
  } catch (error) {
    return respostaErroEquipe(error, "aprovar-varios");
  }
}
