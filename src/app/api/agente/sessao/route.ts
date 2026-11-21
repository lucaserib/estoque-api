import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";
import { abrirSessao } from "@/modules/agente/sessao";

const esquema = z.object({
  origem: z.enum(["AUTOMATICA", "BOLHA", "BOTAO_TELA"]).default("BOLHA"),
  perguntaChave: z.string().min(1).max(200).nullable().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    const corpo = esquema.parse(await request.json().catch(() => ({})));
    return NextResponse.json(await abrirSessao(contextoDoAgente(user), corpo.origem, { perguntaChave: corpo.perguntaChave ?? null }));
  } catch (error) {
    return respostaErroAgente(error, "abrir sessão");
  }
}
