import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { podeVer } from "@/lib/permissoes";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { respostaErroEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const usuario = await verifyUserAtivo(request);
    if (!podeVer(usuario.role, "EQUIPE_IA_VER")) return NextResponse.json({ disponivel: false, esperando: 0 });
    const acesso = await obterAcessoEquipe(usuario.contaId);
    const esperando = acesso.disponivel ? await prisma.propostaEquipeIa.count({ where: { contaId: usuario.contaId, status: "ABERTA" } }) : 0;
    return NextResponse.json({ disponivel: acesso.disponivel, esperando });
  } catch (error) {
    return respostaErroEquipe(error, "acesso");
  }
}
