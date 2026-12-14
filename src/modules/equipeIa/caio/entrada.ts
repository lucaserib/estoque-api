import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { removerDadosPessoais } from "@/modules/ia/seguranca";
import { obterClienteMl, type ClienteMl, type ReclamacaoNoMl } from "../clienteMl";
import { agentesDaLoja } from "../configuracao";
import { enfileirar } from "../fila";

const RETENCAO_TEXTO_MS = 90 * 24 * 60 * 60 * 1000;

export function idDaReclamacao(resource: string): string | null {
  const casamento = resource.match(/claims\/(\d+)/) ?? resource.match(/^(\d+)$/);
  return casamento ? casamento[1] : null;
}

export async function produtoDoPedido(contaId: string, pedidoId: string | null): Promise<{ produtoId: string | null; produtoNome: string | null; vendaId: string | null; mlItemId: string | null }> {
  if (!pedidoId) return { produtoId: null, produtoNome: null, vendaId: null, mlItemId: null };
  const venda = await prisma.vendaCanal.findFirst({
    where: { userId: contaId, pedidoExternoId: pedidoId },
    select: { id: true, itens: { select: { produtoId: true, titulo: true, anuncioExternoId: true }, take: 1 } },
  });
  const item = venda?.itens[0];
  return { produtoId: item?.produtoId ?? null, produtoNome: item?.titulo ?? null, vendaId: venda?.id ?? null, mlItemId: item?.anuncioExternoId ?? null };
}

export async function registrarReclamacao(contaId: string, contaMlId: string, lida: ReclamacaoNoMl, agora: Date = new Date()): Promise<{ id: string; mudou: boolean }> {
  const chave = { mercadoLivreAccountId_claimId: { mercadoLivreAccountId: contaMlId, claimId: lida.id } };
  const existente = await prisma.reclamacaoMl.findUnique({ where: chave });
  const produto = await produtoDoPedido(contaId, lida.pedidoId);
  const dadosAntigos = (existente?.dados ?? {}) as Record<string, unknown>;
  const manter = (novo: string | null, chave: string) => novo ?? (typeof dadosAntigos[chave] === "string" ? (dadosAntigos[chave] as string) : null);
  const dados = {
    ...dadosAntigos,
    lida: removerDadosPessoais(lida),
    produtoId: manter(produto.produtoId, "produtoId"),
    produtoNome: manter(produto.produtoNome, "produtoNome"),
    vendaId: manter(produto.vendaId, "vendaId"),
    mlItemId: manter(produto.mlItemId, "mlItemId"),
  } as unknown as Prisma.InputJsonValue;
  const prazoEm = lida.prazoEm ? new Date(lida.prazoEm) : null;
  const linha = await prisma.reclamacaoMl.upsert({
    where: chave,
    create: { contaId, mercadoLivreAccountId: contaMlId, claimId: lida.id, pedidoId: lida.pedidoId, status: lida.status, motivo: lida.motivoId, prazoEm, dados, textoApagarEm: new Date(agora.getTime() + RETENCAO_TEXTO_MS) },
    update: { status: lida.status, motivo: lida.motivoId, prazoEm, dados },
  });
  const mudou = !existente || existente.status !== lida.status || existente.prazoEm?.getTime() !== prazoEm?.getTime();
  return { id: linha.id, mudou };
}

async function caioLigado(contaId: string): Promise<boolean> {
  return (await agentesDaLoja(contaId)).some((a) => a.agente === "caio" && a.ligado);
}

export async function enfileirarDossie(contaId: string, reclamacaoId: string, lida: ReclamacaoNoMl): Promise<void> {
  await enfileirar({
    contaId,
    agente: "caio",
    tipo: "dossie_reclamacao",
    origem: "AVISO_ML",
    chave: `reclamacao:${lida.id}:${lida.prazoEm ?? "sem-prazo"}:${lida.mensagens.length}`,
    titulo: `Reclamação do pedido ${lida.pedidoId ?? lida.id}`,
    referenciaTipo: "RECLAMACAO_ML",
    referenciaId: reclamacaoId,
    faixa: "URGENTE",
    prioridade: 9,
    prazoEm: lida.prazoEm ? new Date(lida.prazoEm) : null,
    textoEvento: `recebeu a reclamação do pedido ${lida.pedidoId ?? lida.id}.`,
  });
}

export async function receberAvisoDeReclamacao(contaMlId: string, resource: string, cliente: ClienteMl = obterClienteMl()): Promise<boolean> {
  const claimId = idDaReclamacao(resource);
  if (!claimId) return false;
  const conta = await prisma.mercadoLivreAccount.findUnique({ where: { id: contaMlId }, select: { userId: true } });
  if (!conta) return false;
  if (!(await caioLigado(conta.userId))) return false;
  const lida = await cliente.lerReclamacao(contaMlId, claimId);
  if (!lida) return false;
  const { id } = await registrarReclamacao(conta.userId, contaMlId, lida);
  if (lida.status !== "opened") return false;
  await enfileirarDossie(conta.userId, id, lida);
  return true;
}

export async function sincronizarReclamacoes(contaId: string, cliente: ClienteMl = obterClienteMl(), agora: Date = new Date()): Promise<number> {
  const contas = await prisma.mercadoLivreAccount.findMany({ where: { userId: contaId, isActive: true }, select: { id: true, mlUserId: true } });
  let enfileiradas = 0;
  for (const conta of contas) {
    const abertas = await cliente.listarReclamacoesAbertas(conta.id, conta.mlUserId);
    for (const resumo of abertas) {
      const lida = (await cliente.lerReclamacao(conta.id, resumo.id)) ?? resumo;
      const { id } = await registrarReclamacao(contaId, conta.id, lida, agora);
      const aberta = await prisma.propostaEquipeIa.findFirst({ where: { contaId, referenciaTipo: "RECLAMACAO_ML", referenciaId: id, status: "ABERTA" }, select: { id: true } });
      if (aberta || lida.status !== "opened") continue;
      await enfileirarDossie(contaId, id, lida);
      enfileiradas++;
    }
  }
  return enfileiradas;
}
