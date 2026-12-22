import { NextRequest, NextResponse } from "next/server";
import { verifyUser } from "@/helpers/verifyUser";
import { prisma } from "@/lib/prisma";
import { MercadoPagoService } from "@/services/mercadoPagoService";
import { exigirPermissao, permissaoErrorResponse } from "@/lib/permissoes";
import { aoCancelar } from "@/modules/cobranca/webhookMercadoPago";
import { invalidarSituacaoConta } from "@/modules/conta/situacao";
import { fimDoAcessoAoCancelar, primeiraCobrancaPendente } from "@/modules/cobranca/testeComCartao";
import { conferirAssinaturaNoMercadoPago } from "@/modules/cobranca/conferirAssinatura";

export async function POST(request: NextRequest) {
  try {
    const user = await verifyUser(request);
    exigirPermissao(user.role, "INTEGRACOES_USUARIOS_ASSINATURA");

    await conferirAssinaturaNoMercadoPago(user.contaId);
    const subscription = await prisma.subscription.findUnique({
      where: { userId: user.contaId },
    });

    if (!subscription?.mpPreapprovalId || subscription.status === "TRIALING") {
      return NextResponse.json(
        { error: "Nenhuma assinatura ativa encontrada" },
        { status: 404 }
      );
    }

    await MercadoPagoService.cancelPreapproval(subscription.mpPreapprovalId);

    const agora = new Date();
    const semCobranca = primeiraCobrancaPendente(subscription, agora) !== null;
    const usaAte = fimDoAcessoAoCancelar(subscription, agora);
    await prisma.subscription.update({
      where: { id: subscription.id },
      data: { status: "CANCELED", currentPeriodEnd: usaAte },
    });
    invalidarSituacaoConta(user.contaId);
    await aoCancelar({ ...subscription, currentPeriodEnd: usaAte });

    return NextResponse.json({ success: true, usaAte, semCobranca });
  } catch (error) {
    const permissaoResponse = permissaoErrorResponse(error);
    if (permissaoResponse) return permissaoResponse;

    console.error("Erro ao cancelar assinatura:", error);
    return NextResponse.json(
      { error: "Erro ao cancelar assinatura" },
      { status: 500 }
    );
  }
}
