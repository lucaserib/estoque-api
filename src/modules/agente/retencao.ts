import { prisma } from "@/lib/prisma";
import { retencaoDias } from "@/modules/ia/config";

const DIA_MS = 24 * 60 * 60 * 1000;

export async function limparDadosDoAgente(agora: Date = new Date()): Promise<{ mensagens: number; textos: number; duvidas: number }> {
  const limite = new Date(agora.getTime() - retencaoDias() * DIA_MS);
  const [mensagens, textos, duvidas] = await Promise.all([
    prisma.mensagemAgente.deleteMany({ where: { createdAt: { lt: limite } } }),
    prisma.alteracaoAgente.updateMany({ where: { createdAt: { lt: limite }, textoCliente: { not: null } }, data: { textoCliente: null } }),
    prisma.duvidaAjuda.deleteMany({ where: { createdAt: { lt: limite }, status: { not: "PENDENTE" } } }),
  ]);
  return { mensagens: mensagens.count, textos: textos.count, duvidas: duvidas.count };
}
