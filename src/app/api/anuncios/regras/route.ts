import { NextRequest, NextResponse } from "next/server";
import type { Prisma } from "@prisma/client";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { prisma } from "@/lib/prisma";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import { lerRegrasAnuncios } from "@/modules/anuncios/recomendacoes";

export async function PUT(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    exigirPermissao(user.role, "FINANCEIRO_EDITAR");
    const regras = lerRegrasAnuncios(await request.json().catch(() => ({})));
    await prisma.configuracaoGeral.upsert({
      where: { userId: user.contaId },
      create: { userId: user.contaId, regrasAnuncios: regras as unknown as Prisma.InputJsonValue },
      update: { regrasAnuncios: regras as unknown as Prisma.InputJsonValue },
    });
    return NextResponse.json({ regras });
  } catch (error) {
    const resposta = permissaoErrorResponse(error);
    if (resposta) return resposta;
    console.error("Erro ao salvar as regras dos anúncios:", error);
    return NextResponse.json({ error: "Erro ao salvar as regras dos anúncios" }, { status: 500 });
  }
}
