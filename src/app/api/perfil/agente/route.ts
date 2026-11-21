import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUser } from "@/helpers/verifyUser";
import { contextoDoAgente, respostaErroAgente } from "@/modules/agente/http";
import { lerPreferenciasAgente, salvarPreferenciasAgente } from "@/modules/agente/preferencias";

const esquema = z.object({ abrirSozinho: z.boolean() });

export async function GET(request: NextRequest) {
  try {
    const contexto = contextoDoAgente(await verifyUser(request));
    return NextResponse.json(await lerPreferenciasAgente(contexto.userId));
  } catch (error) {
    return respostaErroAgente(error, "ler preferências");
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const contexto = contextoDoAgente(await verifyUser(request));
    return NextResponse.json(await salvarPreferenciasAgente(contexto.userId, esquema.parse(await request.json())));
  } catch (error) {
    return respostaErroAgente(error, "salvar preferências");
  }
}
