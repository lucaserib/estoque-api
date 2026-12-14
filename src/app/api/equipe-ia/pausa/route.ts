import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoDaLoja } from "@/modules/equipeIa/configuracao";
import { registrarEvento } from "@/modules/equipeIa/eventos";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

const corpoSchema = z.object({ pausada: z.boolean() });

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_CONFIGURAR", "editar");
    const { pausada } = corpoSchema.parse(await request.json().catch(() => ({})));
    await obterConfiguracaoDaLoja(usuario.contaId);
    await prisma.configuracaoEquipeIa.update({ where: { contaId: usuario.contaId }, data: { pausada } });
    await registrarEvento({ contaId: usuario.contaId, agente: "kubo", tipo: "CONFIGURACAO", texto: pausada ? "pausou a equipe. As perguntas vão direto para você." : "retomou a equipe.", dados: { autorId: usuario.id } });
    return NextResponse.json({ ok: true, pausada });
  } catch (error) {
    return respostaErroEquipe(error, "pausa");
  }
}
