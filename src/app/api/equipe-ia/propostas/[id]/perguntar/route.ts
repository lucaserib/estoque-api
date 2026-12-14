import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { explicarProposta } from "@/modules/equipeIa/explicar";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const maxDuration = 45;

const corpoSchema = z.object({ pergunta: z.string().trim().min(2, "Escreva a pergunta.").max(400) });

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    const limite = await limitarEquipe(usuario.id, "perguntar", 20, 600);
    if (limite) return limite;
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { id } = await params;
    const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id, contaId: usuario.contaId } });
    if (!proposta) return NextResponse.json({ error: "Proposta não encontrada." }, { status: 404 });
    return NextResponse.json(await explicarProposta(proposta, corpo.pergunta, { id: usuario.id, podeVerCusto: usuario.podeVerCusto }));
  } catch (error) {
    return respostaErroEquipe(error, "perguntar");
  }
}
