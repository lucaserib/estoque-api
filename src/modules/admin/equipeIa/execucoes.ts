import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { execucaoPodeTentarDeNovo } from "@/modules/equipeIa/executor";

export const STATUS_DE_EXECUCAO = ["ENVIANDO", "CONFERIDA", "SEM_CONFERENCIA", "SIMULADA", "FALHOU", "SUBSTITUIDA", "DEVOLVIDA"] as const;

export interface FiltroExecucoes {
  status?: string | null;
  tipo?: "PERGUNTA" | "MENSAGEM" | null;
  comErro?: boolean;
  contaId?: string | null;
}

export async function listarExecucoes(filtro: FiltroExecucoes, agora: Date = new Date()) {
  const where: Prisma.ExecucaoMlWhereInput = {
    ...(filtro.status && (STATUS_DE_EXECUCAO as readonly string[]).includes(filtro.status) ? { status: filtro.status } : {}),
    ...(filtro.comErro ? { erro: { not: null } } : {}),
    ...(filtro.contaId ? { contaId: filtro.contaId } : {}),
    ...(filtro.tipo ? { corpo: { path: ["tipo"], equals: filtro.tipo } } : {}),
  };
  const [linhas, contagem] = await Promise.all([
    prisma.execucaoMl.findMany({ where, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.execucaoMl.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const donos = await prisma.user.findMany({
    where: { id: { in: [...new Set(linhas.map((l) => l.contaId))] } },
    select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } },
  });
  const propostas = await prisma.propostaEquipeIa.findMany({
    where: { id: { in: [...new Set(linhas.map((l) => l.propostaId))] } },
    select: { id: true, trabalhoId: true },
  });
  return {
    contagem: Object.fromEntries(contagem.map((c) => [c.status, c._count._all])),
    execucoes: linhas.map((linha) => {
      const dono = donos.find((d) => d.id === linha.contaId);
      const corpo = (linha.corpo ?? {}) as Record<string, unknown>;
      const resumo = (linha.respostaResumo ?? null) as Record<string, unknown> | null;
      return {
        id: linha.id,
        contaId: linha.contaId,
        trabalhoId: propostas.find((p) => p.id === linha.propostaId)?.trabalhoId ?? null,
        loja: dono?.configuracaoGeral?.nomeLoja ?? dono?.email ?? linha.contaId,
        tipo: String(corpo.tipo ?? ""),
        metodo: linha.metodo,
        recurso: linha.recurso,
        status: linha.status,
        httpStatus: linha.httpStatus,
        erro: linha.erro,
        tentativas: linha.tentativas,
        respostaResumida: typeof resumo?.resumo === "string" ? String(resumo.resumo).slice(0, 240) : null,
        tamanhoTexto: String(corpo.texto ?? "").length,
        criadoEm: linha.createdAt.toISOString(),
        conferidoEm: linha.conferidoEm?.toISOString() ?? null,
        podeTentarDeNovo: execucaoPodeTentarDeNovo(linha, agora),
      };
    }),
  };
}
