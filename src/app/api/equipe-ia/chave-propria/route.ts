import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { apagarChavePropria, ChavePropriaError, salvarChavePropria, situacaoDaChave } from "@/modules/ia/chavePropria";
import { AssinaturaEquipeError, assinarChavePropria } from "@/modules/equipeIa/assinatura";
import { limitarEquipe, respostaErroEquipe, usuarioDaEquipe } from "@/modules/equipeIa/http";

export const dynamic = "force-dynamic";

const corpoSchema = z.union([
  z.object({ chave: z.string().max(400), limiteMensalDolares: z.number().min(1).max(10_000).nullable() }),
  z.object({ acao: z.literal("assinar") }),
]);

function erro(error: unknown) {
  if (error instanceof ChavePropriaError || error instanceof AssinaturaEquipeError) return NextResponse.json({ error: error.message, codigo: error.codigo }, { status: error.status });
  return respostaErroEquipe(error, "chave-propria");
}

export async function GET(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    const [situacao, configuracao, assinatura] = await Promise.all([
      situacaoDaChave(usuario.contaId),
      obterConfiguracaoComercial(),
      prisma.assinaturaEquipeIa.findUnique({ where: { contaId: usuario.contaId }, select: { plano: true, status: true, periodoFim: true } }),
    ]);
    return NextResponse.json({
      ...situacao,
      oferta: { ativo: configuracao.equipeIa.chavePropria.ativo, precoCentavos: configuracao.equipeIa.chavePropria.precoCentavos, contasMl: configuracao.equipeIa.chavePropria.contasMl },
      assinada: assinatura?.plano === "chave-propria" ? { status: assinatura.status, periodoFim: assinatura.periodoFim?.toISOString() ?? null } : null,
    });
  } catch (error) {
    return erro(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    const limite = await limitarEquipe(usuario.id, "chave-propria", 10, 600);
    if (limite) return limite;
    const corpo = corpoSchema.parse(await request.json().catch(() => ({})));
    if ("acao" in corpo) {
      return NextResponse.json(await assinarChavePropria({ usuario: { id: usuario.id, contaId: usuario.contaId, email: usuario.email ?? "", emailVerificadoEm: usuario.emailVerificadoEm ?? null } }));
    }
    return NextResponse.json(await salvarChavePropria({ contaId: usuario.contaId, chave: corpo.chave, autorId: usuario.id, limiteMensalDolares: corpo.limiteMensalDolares }));
  } catch (error) {
    return erro(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const usuario = await usuarioDaEquipe(request, "INTEGRACOES_USUARIOS_ASSINATURA", "editar");
    await apagarChavePropria(usuario.contaId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return erro(error);
  }
}
