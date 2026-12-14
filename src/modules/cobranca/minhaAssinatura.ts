import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { NOME_DA_LINHA, linhaDoPagamento } from "@/modules/comercial/linhas";
import { notasDaConta } from "./notaServico";

const SITUACAO_DO_PAGAMENTO: Record<string, string> = {
  approved: "Aprovado",
  pending: "Pendente",
  in_process: "Em análise",
  in_mediation: "Em disputa",
  rejected: "Recusado",
  cancelled: "Cancelado",
  refunded: "Estornado",
  charged_back: "Contestado",
};

const FORMA_DE_PAGAMENTO: Record<string, string> = {
  credit_card: "Cartão de crédito",
  debit_card: "Cartão de débito",
  pix: "Pix",
  bank_transfer: "Pix",
  account_money: "Saldo do Mercado Pago",
  ticket: "Boleto",
};

export interface PagamentoDaConta {
  id: string;
  em: string;
  linha: string;
  valorCentavos: number;
  situacao: string;
  forma: string | null;
  notaUrl: string | null;
}

export interface LinhasDaConta {
  equipe: { planoNome: string; precoCentavos: number; situacao: string; proximaCobranca: string | null; proximoPlanoNome: string | null; canceladaEm: string | null } | null;
  implantacao: { situacao: string; valorCentavos: number | null; pagoEm: string | null; pedidoEm: string } | null;
  pagamentos: PagamentoDaConta[];
  formaDePagamento: string | null;
}

export function formaDoPagamento(metodo: string | null | undefined): string | null {
  if (!metodo) return null;
  return FORMA_DE_PAGAMENTO[metodo] ?? null;
}

export async function linhasDaConta(contaId: string, agora: Date = new Date()): Promise<LinhasDaConta> {
  const [configuracao, equipe, implantacao, pagamentos, notas] = await Promise.all([
    obterConfiguracaoComercial(),
    prisma.assinaturaEquipeIa.findUnique({ where: { contaId } }),
    prisma.pedidoImplantacao.findFirst({ where: { contaId }, orderBy: { createdAt: "desc" } }),
    prisma.pagamentoPlataforma.findMany({ where: { contaId }, orderBy: [{ aprovadoEm: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }], take: 24 }),
    notasDaConta(contaId),
  ]);
  const nomeDoPlano = (id: string | null) => (id ? configuracao.equipeIa.planos.find((p) => p.id === id)?.nome ?? id : null);
  const equipeVisivel = equipe && equipe.status !== "PENDENTE" && (equipe.status !== "CANCELADA" || (equipe.periodoFim && equipe.periodoFim > agora));
  const lista = pagamentos.map((p) => ({
    id: p.mpPaymentId,
    em: (p.aprovadoEm ?? p.createdAt).toISOString(),
    linha: NOME_DA_LINHA[linhaDoPagamento(p)],
    valorCentavos: p.valorCentavos,
    situacao: SITUACAO_DO_PAGAMENTO[p.status] ?? p.status,
    forma: formaDoPagamento(p.metodo),
    notaUrl: notas.get(p.mpPaymentId) ?? null,
  }));
  return {
    equipe: equipeVisivel
      ? {
          planoNome: nomeDoPlano(equipe.plano) ?? equipe.plano,
          precoCentavos: equipe.precoContratadoCentavos,
          situacao: equipe.status,
          proximaCobranca: equipe.status === "ATIVA" ? equipe.periodoFim?.toISOString() ?? null : null,
          proximoPlanoNome: nomeDoPlano(equipe.planoProximoCiclo),
          canceladaEm: equipe.canceladaEm?.toISOString() ?? null,
        }
      : null,
    implantacao: implantacao ? { situacao: implantacao.situacao, valorCentavos: implantacao.valorCentavos, pagoEm: implantacao.pagoEm?.toISOString() ?? null, pedidoEm: implantacao.createdAt.toISOString() } : null,
    pagamentos: lista,
    formaDePagamento: lista.find((p) => p.situacao === "Aprovado" && p.forma)?.forma ?? null,
  };
}
