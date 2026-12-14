import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ErroAdmin } from "@/helpers/verifyAdminPlataforma";
import { SITUACOES_IMPLANTACAO } from "@/modules/equipeIa/implantacao";

const tarefaSchema = z.object({ texto: z.string().trim().min(1).max(200), feita: z.boolean() });

export const mudancaImplantacaoSchema = z.object({
  situacao: z.enum(SITUACOES_IMPLANTACAO).optional(),
  responsavel: z.string().trim().max(120).nullable().optional(),
  agendadoPara: z.string().datetime().nullable().optional(),
  tarefas: z.array(tarefaSchema).max(20).optional(),
});

export type MudancaImplantacao = z.infer<typeof mudancaImplantacaoSchema>;

function tarefasDe(valor: unknown): Array<{ texto: string; feita: boolean }> {
  const lido = z.array(tarefaSchema).safeParse(valor);
  return lido.success ? lido.data : [];
}

export async function listarImplantacoes() {
  const pedidos = await prisma.pedidoImplantacao.findMany({ orderBy: [{ createdAt: "desc" }], take: 200 });
  const donos = await prisma.user.findMany({
    where: { id: { in: [...new Set(pedidos.map((p) => p.contaId))] } },
    select: { id: true, email: true, configuracaoGeral: { select: { nomeLoja: true } } },
  });
  return pedidos.map((pedido) => {
    const dono = donos.find((d) => d.id === pedido.contaId);
    const tarefas = tarefasDe(pedido.tarefas);
    return {
      id: pedido.id,
      contaId: pedido.contaId,
      loja: dono?.configuracaoGeral?.nomeLoja ?? dono?.email ?? pedido.contaId,
      email: dono?.email ?? "",
      contato: pedido.contato,
      melhorHorario: pedido.melhorHorario,
      observacao: pedido.observacao,
      situacao: pedido.situacao,
      responsavel: pedido.responsavel,
      agendadoPara: pedido.agendadoPara?.toISOString() ?? null,
      tarefas,
      feitas: tarefas.filter((t) => t.feita).length,
      criadoEm: pedido.createdAt.toISOString(),
    };
  });
}

export async function atualizarImplantacao(id: string, mudanca: MudancaImplantacao) {
  const antes = await prisma.pedidoImplantacao.findUnique({ where: { id } });
  if (!antes) throw new ErroAdmin("Pedido de implantação não encontrado.", 404);
  const depois = await prisma.pedidoImplantacao.update({
    where: { id },
    data: {
      ...(mudanca.situacao ? { situacao: mudanca.situacao } : {}),
      ...(mudanca.responsavel !== undefined ? { responsavel: mudanca.responsavel || null } : {}),
      ...(mudanca.agendadoPara !== undefined ? { agendadoPara: mudanca.agendadoPara ? new Date(mudanca.agendadoPara) : null } : {}),
      ...(mudanca.tarefas ? { tarefas: mudanca.tarefas as Prisma.InputJsonValue } : {}),
    },
  });
  const resumo = (p: typeof antes) => ({ situacao: p.situacao, responsavel: p.responsavel, agendadoPara: p.agendadoPara, feitas: tarefasDe(p.tarefas).filter((t) => t.feita).length });
  return { resultado: { id }, auditoria: { acao: "EQUIPE_IA_IMPLANTACAO", alvoTipo: "PEDIDO_IMPLANTACAO", alvoId: id, antes: resumo(antes), depois: resumo(depois) } };
}
