import { NextRequest, NextResponse } from "next/server";
import { verifyUserAtivo } from "@/helpers/verifyUserAtivo";
import { prisma } from "@/lib/prisma";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import { urlDoArmazenamentoDeImagens } from "@/lib/armazenamentoImagens";
import { respostaErroCadastro } from "@/modules/cadastro/contexto";
import { CAMPOS_CONFIGURACAO, aliquotaValida, nomeLojaValido, prazoPadraoValido } from "@/modules/cadastro/conta";
import { TemaPreferencia } from "@prisma/client";

const TEMAS_VALIDOS = Object.values(TemaPreferencia);

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);

    const config = await prisma.configuracaoGeral.findUnique({
      where: { userId: user.contaId },
    });

    return NextResponse.json({
      aliquotaImposto: config?.aliquotaImposto ?? 0,
      nomeLoja: config?.nomeLoja ?? null,
      logoUrl: config?.logoUrl ?? null,
      tema: config?.tema ?? "SISTEMA",
      avgDeliveryDaysPadrao: config?.avgDeliveryDaysPadrao ?? 7,
    });
  } catch (error) {
    const respostaAcesso = permissaoErrorResponse(error);
    if (respostaAcesso) return respostaAcesso;
    console.error("Erro ao buscar configurações gerais:", error);
    return NextResponse.json(
      { error: "Erro interno do servidor" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await verifyUserAtivo(request);
    const body = await request.json();
    const { aliquotaImposto, nomeLoja, logoUrl, tema, avgDeliveryDaysPadrao } = body;

    const dadosParaUpdate: {
      aliquotaImposto?: number;
      nomeLoja?: string | null;
      logoUrl?: string | null;
      tema?: TemaPreferencia;
      avgDeliveryDaysPadrao?: number;
    } = {};

    if (aliquotaImposto !== undefined) {
      exigirPermissao(user.role, "VER_CUSTO");
      dadosParaUpdate.aliquotaImposto = aliquotaValida(aliquotaImposto);
    }

    if (nomeLoja !== undefined || logoUrl !== undefined) {
      exigirPermissao(user.role, CAMPOS_CONFIGURACAO.nomeLoja);
    }

    if (nomeLoja !== undefined) {
      dadosParaUpdate.nomeLoja = nomeLojaValido(nomeLoja);
    }

    if (logoUrl !== undefined) {
      if (logoUrl !== null && (typeof logoUrl !== "string" || !urlDoArmazenamentoDeImagens(logoUrl))) {
        return NextResponse.json({ error: "logoUrl inválido" }, { status: 400 });
      }
      dadosParaUpdate.logoUrl = logoUrl;
    }

    if (tema !== undefined) {
      if (!TEMAS_VALIDOS.includes(tema)) {
        return NextResponse.json(
          { error: `tema deve ser um de: ${TEMAS_VALIDOS.join(", ")}` },
          { status: 400 }
        );
      }
      dadosParaUpdate.tema = tema;
    }

    if (avgDeliveryDaysPadrao !== undefined) {
      exigirPermissao(user.role, CAMPOS_CONFIGURACAO.avgDeliveryDaysPadrao);
      dadosParaUpdate.avgDeliveryDaysPadrao = prazoPadraoValido(avgDeliveryDaysPadrao);
    }

    const config = await prisma.configuracaoGeral.upsert({
      where: { userId: user.contaId },
      update: dadosParaUpdate,
      create: { userId: user.contaId, ...dadosParaUpdate },
    });

    return NextResponse.json({
      aliquotaImposto: config.aliquotaImposto,
      nomeLoja: config.nomeLoja,
      logoUrl: config.logoUrl,
      tema: config.tema,
      avgDeliveryDaysPadrao: config.avgDeliveryDaysPadrao,
    });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error) ?? respostaErroCadastro(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao atualizar configurações gerais:", error);
    return NextResponse.json(
      { error: "Erro interno do servidor" },
      { status: 500 }
    );
  }
}
