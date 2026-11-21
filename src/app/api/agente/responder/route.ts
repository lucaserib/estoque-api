import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { contextoDoAgente, exigirAgenteLigado, limitarAgente, respostaErroAgente } from "@/modules/agente/http";
import { responder } from "@/modules/agente/sessao";

const esquema = z
  .object({
    sessaoId: z.string().uuid(),
    perguntaChave: z.string().min(1).max(200),
    botaoId: z.string().min(1).max(120).optional(),
    texto: z.string().trim().min(1).max(1000).optional(),
    campos: z.record(z.string(), z.unknown()).optional(),
    canal: z.enum(["BOTAO", "TEXTO", "AUDIO", "FORMULARIO"]),
  })
  .refine((c) => [c.botaoId, c.texto, c.campos].filter((v) => v !== undefined).length === 1, {
    message: "Envie um botão, um texto ou os campos do formulário.",
  });

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    await exigirAgenteLigado();
    const limite = await limitarAgente(user.id);
    if (limite) return limite;
    const corpo = esquema.parse(await request.json());
    const resposta = corpo.botaoId
      ? { tipo: "BOTAO" as const, botaoId: corpo.botaoId }
      : corpo.campos
        ? { tipo: "FORMULARIO" as const, campos: corpo.campos }
        : { tipo: "TEXTO" as const, texto: corpo.texto! };
    return NextResponse.json(
      await responder(contextoDoAgente(user), { sessaoId: corpo.sessaoId, perguntaChave: corpo.perguntaChave, resposta, canal: corpo.canal })
    );
  } catch (error) {
    return respostaErroAgente(error, "responder");
  }
}
