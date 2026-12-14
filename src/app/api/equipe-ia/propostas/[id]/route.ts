import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoDaLoja } from "@/modules/equipeIa/configuracao";
import { propostaPublica } from "@/modules/equipeIa/sala";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER");
    const { id } = await params;
    const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id, contaId: usuario.contaId } });
    if (!proposta) return NextResponse.json({ error: "Proposta não encontrada." }, { status: 404 });
    const config = await obterConfiguracaoDaLoja(usuario.contaId);
    return NextResponse.json({ proposta: propostaPublica(proposta, config.nomes as Record<string, unknown>, usuario.role, usuario.podeVerCusto) });
  } catch (error) {
    return respostaErroEquipe(error, "proposta");
  }
}
