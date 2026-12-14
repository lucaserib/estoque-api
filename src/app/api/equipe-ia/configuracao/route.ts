import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { personalizacaoSchema, salvarPersonalizacao } from "@/modules/equipeIa/configuracao";
import { respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";
import { z } from "zod";

const corpoSchema = personalizacaoSchema.extend({ resumoPorEmail: z.boolean().optional(), avisoDitadoVisto: z.boolean().optional() });

export async function PATCH(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "EQUIPE_IA_VER", "editar");
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    const { resumoPorEmail, avisoDitadoVisto, ...personalizacao } = corpo;
    const soAviso = Object.keys(personalizacao).length === 0 && resumoPorEmail === undefined;
    if (!soAviso) {
      const { exigirPermissao } = await import("@/lib/permissoes");
      exigirPermissao(usuario.role, "EQUIPE_IA_CONFIGURAR");
      await salvarPersonalizacao(usuario.contaId, personalizacao);
    }
    if (resumoPorEmail !== undefined || avisoDitadoVisto) {
      await prisma.configuracaoEquipeIa.update({
        where: { contaId: usuario.contaId },
        data: { ...(resumoPorEmail !== undefined ? { resumoPorEmail } : {}), ...(avisoDitadoVisto ? { avisoDitadoVistoEm: new Date() } : {}) },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respostaErroEquipe(error, "configuracao");
  }
}
