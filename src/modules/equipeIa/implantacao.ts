import type { PedidoImplantacao, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { urlDoApp } from "@/modules/email/config";

export const SITUACOES_IMPLANTACAO = ["NOVO", "AGUARDANDO_PAGAMENTO", "PAGO", "AGENDADO", "EM_ANDAMENTO", "CONCLUIDO", "CANCELADO", "ESTORNADO"] as const;

export const TAREFAS_DA_IMPLANTACAO = [
  "Primeira chamada: entender a loja e os limites",
  "Conferir custo, frete e margem mínima dos anúncios principais",
  "Ligar a Nina em Sugere e revisar as 10 primeiras respostas",
  "Escrever as regras e os modelos de texto da loja",
  "Segunda chamada: ajustar o nível e combinar o acompanhamento",
  "Acompanhamento de 14 dias",
];

export async function avisarAdminsDaImplantacao(pedido: Pick<PedidoImplantacao, "id" | "contato" | "melhorHorario">, pago: boolean): Promise<void> {
  for (const email of emailsAdminPlataforma()) {
    await enviarEmailSemFalhar({
      para: email,
      modelo: "aviso-plataforma",
      dados: {
        titulo: pago ? "Implantação da Equipe IA paga" : "Pedido de implantação da Equipe IA",
        texto: `${pago ? "Uma loja pagou a implantação assistida" : "Uma loja pediu a implantação assistida"}. Contato: ${pedido.contato}.${pedido.melhorHorario ? ` Melhor horário: ${pedido.melhorHorario}.` : ""}`,
        link: `${urlDoApp()}/admin/equipe-ia/implantacoes`,
        rotuloLink: "Ver no admin",
      },
      chaveIdempotencia: `implantacao:${pedido.id}:${pago ? "pago" : "pedido"}:${email}`,
      categoria: "TRANSACIONAL",
    });
  }
}

export async function pedirImplantacao(entrada: { contaId: string; autorId: string; contato: string; melhorHorario?: string | null; observacao?: string | null; situacao?: (typeof SITUACOES_IMPLANTACAO)[number]; valorCentavos?: number | null }): Promise<PedidoImplantacao> {
  const pedido = await prisma.pedidoImplantacao.create({
    data: {
      contaId: entrada.contaId,
      autorId: entrada.autorId,
      contato: entrada.contato,
      melhorHorario: entrada.melhorHorario ?? null,
      observacao: entrada.observacao ?? null,
      situacao: entrada.situacao ?? "NOVO",
      valorCentavos: entrada.valorCentavos ?? null,
      tarefas: TAREFAS_DA_IMPLANTACAO.map((texto) => ({ texto, feita: false })) as Prisma.InputJsonValue,
    },
  });
  if (pedido.situacao === "NOVO") await avisarAdminsDaImplantacao(pedido, false);
  return pedido;
}
