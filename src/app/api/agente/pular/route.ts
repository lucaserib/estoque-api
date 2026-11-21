import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";
import { pular } from "@/modules/agente/sessao";

const esquema = z.object({ sessaoId: z.string().uuid(), perguntaChave: z.string().min(1).max(200) });

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    return NextResponse.json(await pular(contextoDoAgente(user), esquema.parse(await request.json())));
  } catch (error) {
    return respostaErroAgente(error, "pular");
  }
}
