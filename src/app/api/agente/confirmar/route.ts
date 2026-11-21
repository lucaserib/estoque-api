import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";
import { confirmar } from "@/modules/agente/sessao";

const esquema = z.object({
  sessaoId: z.string().uuid(),
  propostaId: z.string().uuid(),
  substituir: z.array(z.string().uuid()).max(100).optional(),
  confirmoAvisos: z.boolean().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    return NextResponse.json(await confirmar(contextoDoAgente(user), esquema.parse(await request.json())));
  } catch (error) {
    return respostaErroAgente(error, "confirmar");
  }
}
