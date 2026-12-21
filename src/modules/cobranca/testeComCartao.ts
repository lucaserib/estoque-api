import type { Subscription } from "@prisma/client";
import { fimDoPeriodo } from "./periodo";

const DIA_MS = 24 * 60 * 60 * 1000;
export const DIAS_DE_AVISO_ANTES_DA_PRIMEIRA_COBRANCA = 2;

type AssinaturaDoTeste = Pick<Subscription, "status" | "testeComCartao" | "billingCyclesCompleted" | "trialEndsAt" | "currentPeriodStart" | "currentPeriodEnd">;

export function testeComCartaoLigado(): boolean {
  return process.env.TESTE_COM_CARTAO?.trim() === "1";
}

export function cartaoPendente(assinatura: Pick<Subscription, "status" | "testeComCartao">, ligado: boolean): boolean {
  return ligado && assinatura.testeComCartao && assinatura.status === "TRIALING";
}

export function primeiraCobrancaPendente(
  assinatura: Pick<Subscription, "status" | "billingCyclesCompleted" | "currentPeriodStart">,
  agora: Date
): Date | null {
  if (assinatura.status !== "ACTIVE" || assinatura.billingCyclesCompleted > 0 || !assinatura.currentPeriodStart) return null;
  return assinatura.currentPeriodStart.getTime() > agora.getTime() ? assinatura.currentPeriodStart : null;
}

export function periodoAoAutorizar(inicioCobranca: Date | null, agora: Date, plano: "MONTHLY" | "ANNUAL" | null): { inicio: Date; fim: Date } {
  if (inicioCobranca && inicioCobranca.getTime() > agora.getTime()) return { inicio: inicioCobranca, fim: inicioCobranca };
  return { inicio: agora, fim: fimDoPeriodo(agora, plano) };
}

export function entraNoAvisoDaPrimeiraCobranca(assinatura: AssinaturaDoTeste, agora: Date): boolean {
  const data = primeiraCobrancaPendente(assinatura, agora);
  return Boolean(data && data.getTime() - agora.getTime() <= DIAS_DE_AVISO_ANTES_DA_PRIMEIRA_COBRANCA * DIA_MS);
}

export function fimDoAcessoAoCancelar(assinatura: AssinaturaDoTeste, agora: Date): Date | null {
  const primeira = primeiraCobrancaPendente(assinatura, agora);
  if (primeira) return primeira;
  if (assinatura.status === "TRIALING") return assinatura.trialEndsAt;
  return assinatura.currentPeriodEnd;
}
