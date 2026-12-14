import type { RecursoIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { debitarCreditos, estornarCreditos, saldoCreditos, SemCreditosIaError } from "@/modules/ia/creditos";
import { garantirCreditosIncluidos, type PlanoDaConta } from "./plano";
import type { TipoGasto } from "./oferta";

export type ResultadoCobranca = { ok: true; creditos: number; saldoApos: number } | { ok: false; motivo: "SEM_CREDITO"; saldo: number };

export function chaveDoTrabalho(trabalhoId: string): string {
  return `equipe:${trabalhoId}`;
}

export function faixaDeAviso(usados: number, total: number): 0 | 80 | 100 {
  if (total <= 0) return 0;
  const fracao = usados / total;
  if (fracao >= 1) return 100;
  if (fracao >= 0.8) return 80;
  return 0;
}

async function usadosNoCiclo(contaId: string, desde: Date): Promise<number> {
  const somas = await prisma.movimentoCreditoIa.groupBy({
    by: ["tipo"],
    where: { contaId, createdAt: { gte: desde }, tipo: { in: ["CONSUMO", "ESTORNO"] }, descricao: { startsWith: "Equipe IA" } },
    _sum: { quantidade: true },
  });
  return Math.max(0, -somas.reduce((total, s) => total + (s._sum.quantidade ?? 0), 0));
}

export async function avisarUsoDeCreditos(contaId: string, plano: PlanoDaConta, agora: Date = new Date()): Promise<0 | 80 | 100> {
  const [usados, saldo] = await Promise.all([usadosNoCiclo(contaId, plano.ciclo.inicio), saldoCreditos(contaId, agora)]);
  const faixa = faixaDeAviso(usados, usados + saldo);
  if (faixa === 0) return 0;
  const titulo = faixa === 100 ? "Os créditos da Equipe IA acabaram" : "A equipe já usou 80% dos créditos";
  const jaAvisado = await prisma.notification.findFirst({ where: { userId: contaId, type: "EQUIPE_IA", title: titulo, createdAt: { gte: plano.ciclo.inicio } }, select: { id: true } });
  if (jaAvisado) return faixa;
  await prisma.notification.create({
    data: {
      userId: contaId,
      type: "EQUIPE_IA",
      title: titulo,
      body:
        faixa === 100
          ? "As perguntas continuam chegando para você em Aprovações. Nada é cobrado a mais: compre um pacote ou troque de plano para a equipe voltar."
          : `Foram ${usados} de ${usados + saldo} créditos neste ciclo. Nada é cobrado a mais sem você pedir.`,
      link: "/equipe-ia/planos",
    },
  });
  return faixa;
}

export async function cobrarTrabalho(
  contaId: string,
  trabalhoId: string,
  tipo: TipoGasto,
  recurso: RecursoIa,
  plano: PlanoDaConta,
  autorId: string | null = null
): Promise<ResultadoCobranca> {
  if (plano.chavePropria) return { ok: true, creditos: 0, saldoApos: await saldoCreditos(contaId) };
  const creditos = plano.oferta.gastoPorTrabalho[tipo];
  await garantirCreditosIncluidos(contaId, plano).catch(() => false);
  try {
    const resultado = await debitarCreditos(contaId, creditos, recurso, chaveDoTrabalho(trabalhoId), {
      autorId,
      descricao: `Equipe IA: ${tipo}`,
    });
    if (resultado.debitado > 0 && !resultado.repetido) await avisarUsoDeCreditos(contaId, plano).catch(() => 0);
    return { ok: true, creditos, saldoApos: resultado.saldoApos };
  } catch (error) {
    if (error instanceof SemCreditosIaError) {
      await avisarUsoDeCreditos(contaId, plano).catch(() => 0);
      return { ok: false, motivo: "SEM_CREDITO", saldo: error.saldo };
    }
    throw error;
  }
}

export async function devolverTrabalho(trabalhoId: string): Promise<number> {
  return estornarCreditos(chaveDoTrabalho(trabalhoId), "Equipe IA: trabalho sem IA, crédito devolvido");
}
