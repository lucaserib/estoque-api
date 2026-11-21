import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { chamadosDoUsuario, responderAjuda } from "@/modules/agente/ajuda";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";

const esquema = z.object({ pergunta: z.string().trim().min(2).max(600), sessaoId: z.string().uuid().nullable().optional() });

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    return NextResponse.json({ chamados: await chamadosDoUsuario(contextoDoAgente(user)) });
  } catch (error) {
    return respostaErroAgente(error, "listar chamados");
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    const corpo = esquema.parse(await request.json());
    return NextResponse.json(await responderAjuda(contextoDoAgente(user), { pergunta: corpo.pergunta, sessaoId: corpo.sessaoId ?? null }));
  } catch (error) {
    return respostaErroAgente(error, "ajuda");
  }
}
