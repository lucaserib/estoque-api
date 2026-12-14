import { z } from "zod";
import type { TipoPoliticaLoja } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { indexarPoliticas } from "./conhecimento/busca";

export const TIPOS_DE_POLITICA = ["TROCA", "GARANTIA", "NOTA_FISCAL", "HORARIO", "ENVIO", "OUTRA"] as const satisfies readonly TipoPoliticaLoja[];

export const NOMES_DAS_POLITICAS: Record<TipoPoliticaLoja, string> = {
  TROCA: "Troca e devolução",
  GARANTIA: "Garantia",
  NOTA_FISCAL: "Nota fiscal",
  HORARIO: "Horário de atendimento",
  ENVIO: "Envio",
  OUTRA: "Outra regra da loja",
};

export const politicasSchema = z.object({
  politicas: z.array(z.object({ tipo: z.enum(TIPOS_DE_POLITICA), texto: z.string().trim().max(1000) })).max(TIPOS_DE_POLITICA.length),
});

export async function listarPoliticas(contaId: string): Promise<Array<{ tipo: TipoPoliticaLoja; texto: string }>> {
  const linhas = await prisma.politicaLoja.findMany({ where: { contaId }, orderBy: { tipo: "asc" } });
  return linhas.map((l) => ({ tipo: l.tipo, texto: l.texto }));
}

export async function salvarPoliticas(contaId: string, politicas: z.infer<typeof politicasSchema>["politicas"], autorId: string): Promise<void> {
  for (const politica of politicas) {
    if (!politica.texto) {
      await prisma.politicaLoja.deleteMany({ where: { contaId, tipo: politica.tipo } });
      continue;
    }
    await prisma.politicaLoja.upsert({
      where: { contaId_tipo: { contaId, tipo: politica.tipo } },
      create: { contaId, tipo: politica.tipo, texto: politica.texto, autorId },
      update: { texto: politica.texto, autorId },
    });
  }
  await indexarPoliticas(contaId);
}
