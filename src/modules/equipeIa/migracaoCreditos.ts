import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CREDITOS_POR_PERGUNTA } from "@/modules/ia/limiares";

export { CREDITOS_POR_PERGUNTA };

export function chaveDaMigracao(loteId: string): string {
  return `migracao-creditos:${loteId}`;
}

export async function migrarPerguntasParaCreditos(criadosAte: Date, agora: Date = new Date(), opcoes: { contas?: string[] } = {}): Promise<{ lotes: number; contas: number }> {
  const lotes = await prisma.loteCreditoIa.findMany({
    where: { validoAte: { gt: agora }, quantidadeRestante: { gt: 0 }, createdAt: { lt: criadosAte }, ...(opcoes.contas ? { contaId: { in: opcoes.contas } } : {}) },
    select: { id: true, contaId: true },
  });
  const migrados = new Set(
    (await prisma.movimentoCreditoIa.findMany({ where: { chaveIdempotencia: { in: lotes.map((l) => chaveDaMigracao(l.id)) } }, select: { loteId: true } })).map((m) => m.loteId)
  );
  const pendentes = lotes.filter((l) => !migrados.has(l.id));
  const contas = new Set<string>();
  let feitos = 0;
  for (const contaId of new Set(pendentes.map((l) => l.contaId))) {
    try {
      const quantos = await prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "lotes_credito_ia" WHERE "contaId" = ${contaId} FOR UPDATE`;
        const doLote = await tx.loteCreditoIa.findMany({ where: { contaId, validoAte: { gt: agora }, quantidadeRestante: { gt: 0 }, createdAt: { lt: criadosAte } } });
        const jaFeitos = new Set(
          (await tx.movimentoCreditoIa.findMany({ where: { chaveIdempotencia: { in: doLote.map((l) => chaveDaMigracao(l.id)) } }, select: { loteId: true } })).map((m) => m.loteId)
        );
        const aMigrar = doLote.filter((l) => !jaFeitos.has(l.id));
        if (aMigrar.length === 0) return 0;
        const saldoDepois = doLote.reduce((total, l) => total + l.quantidadeRestante * (jaFeitos.has(l.id) ? 1 : CREDITOS_POR_PERGUNTA), 0);
        for (const lote of aMigrar) {
          await tx.movimentoCreditoIa.create({
            data: {
              contaId,
              loteId: lote.id,
              tipo: "AJUSTE",
              quantidade: lote.quantidadeRestante * (CREDITOS_POR_PERGUNTA - 1),
              saldoApos: saldoDepois,
              descricao: "Perguntas viraram créditos: 1 pergunta = 5 créditos",
              chaveIdempotencia: chaveDaMigracao(lote.id),
            },
          });
          await tx.loteCreditoIa.update({
            where: { id: lote.id },
            data: { quantidadeRestante: lote.quantidadeRestante * CREDITOS_POR_PERGUNTA, quantidadeInicial: lote.quantidadeInicial * CREDITOS_POR_PERGUNTA },
          });
        }
        return aMigrar.length;
      });
      if (quantos > 0) contas.add(contaId);
      feitos += quantos;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
    }
  }
  return { lotes: feitos, contas: contas.size };
}
