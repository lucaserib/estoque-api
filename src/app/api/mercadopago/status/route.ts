import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/helpers/verifyUser";
import { prisma } from "@/lib/prisma";
import { permissaoErrorResponse, podeEditar } from "@/lib/permissoes";
import { isMercadoPagoConfigured } from "@/services/mercadoPagoService";
import { invalidarSituacaoConta, obterSituacaoConta } from "@/modules/conta/situacao";
import { conferirAssinaturaNoMercadoPago } from "@/modules/cobranca/conferirAssinatura";
import { obterOfertaComEquipeDaConta } from "@/modules/comercial/ofertaComEquipe";

export async function GET(request: NextRequest) {
  try {
    const user = await verifyUser(request);
    if (isMercadoPagoConfigured() && (await conferirAssinaturaNoMercadoPago(user.contaId)) !== "NADA_A_CONFERIR") invalidarSituacaoConta(user.contaId);
    const [situacao, assinatura, configuracao, oferta] = await Promise.all([
      obterSituacaoConta(user.contaId),
      prisma.subscription.findUnique({ where: { userId: user.contaId } }),
      prisma.configuracaoGeral.findUnique({ where: { userId: user.contaId }, select: { nomeLoja: true } }),
      obterOfertaComEquipeDaConta(user.contaId).catch(() => null),
    ]);

    return NextResponse.json({
      status: assinatura?.status ?? "TRIALING",
      plan: assinatura?.plan ?? null,
      trialEndsAt: assinatura?.trialEndsAt ?? null,
      currentPeriodEnd: assinatura?.currentPeriodEnd ?? null,
      primeiraCobrancaCentavos: assinatura?.primeiraCobrancaCentavos ?? null,
      active: situacao.podeUsar,
      paymentsConfigured: isMercadoPagoConfigured(),
      situacao,
      podeGerenciar: podeEditar(user.role, "INTEGRACOES_USUARIOS_ASSINATURA"),
      nomeLoja: configuracao?.nomeLoja ?? null,
      equipe: oferta && { incluida: oferta.incluida, passoSeguinte: oferta.passoSeguinte },
    });
  } catch (error) {
    const respostaAcesso = permissaoErrorResponse(error);
    if (respostaAcesso) return respostaAcesso;
    console.error("Erro ao buscar status da assinatura:", error);
    return NextResponse.json(
      { error: "Erro ao buscar status da assinatura" },
      { status: 500 }
    );
  }
}
