import { MomentoRetrato } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { VERSAO_RECALCULO_CICLO19 } from "./ciclo19";

export interface ContaRecalculada {
  contaId: string;
  email: string | null;
  nomeLoja: string | null;
  meses: number;
  terminou: boolean;
  lucroAntes: number;
  lucroDepois: number | null;
  porMes: Array<{ competencia: string; lucroAntes: number; lucroDepois: number | null; impostoAntes: number; impostoDepois: number | null; freteAntes: number; freteDepois: number | null }>;
}

export async function listarRecalculoCiclo19(): Promise<ContaRecalculada[]> {
  const linhas = await prisma.retratoFinanceiroMensal.findMany({
    where: { versao: VERSAO_RECALCULO_CICLO19 },
    orderBy: [{ userId: "asc" }, { competencia: "asc" }],
  });
  const ids = [...new Set(linhas.map((l) => l.userId))];
  const usuarios = await prisma.user.findMany({
    where: { id: { in: ids } },
    select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } },
  });
  const porId = new Map(usuarios.map((u) => [u.id, u]));
  return ids.map((contaId) => {
    const daConta = linhas.filter((l) => l.userId === contaId);
    const antes = daConta.filter((l) => l.momento === MomentoRetrato.ANTES);
    const depois = new Map(daConta.filter((l) => l.momento === MomentoRetrato.DEPOIS).map((l) => [l.competencia, l]));
    const terminou = depois.size > 0;
    return {
      contaId,
      email: porId.get(contaId)?.email ?? null,
      nomeLoja: porId.get(contaId)?.configuracaoGeral?.nomeLoja ?? null,
      meses: antes.length,
      terminou,
      lucroAntes: antes.reduce((s, l) => s + l.lucro, 0),
      lucroDepois: terminou ? [...depois.values()].reduce((s, l) => s + l.lucro, 0) : null,
      porMes: antes.map((a) => {
        const d = depois.get(a.competencia);
        return {
          competencia: a.competencia,
          lucroAntes: a.lucro,
          lucroDepois: d?.lucro ?? null,
          impostoAntes: a.imposto,
          impostoDepois: d?.imposto ?? null,
          freteAntes: a.frete,
          freteDepois: d?.frete ?? null,
        };
      }),
    };
  });
}
