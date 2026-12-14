import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar, SemPermissaoError } from "@/lib/permissoes";
import { criarRascunhosDePedido } from "@/modules/compras/rascunhoPedido";
import { AGENTES, ehAgente } from "./agentes";
import { registrarEvento } from "./eventos";
import { registrarDecisaoDoAgente } from "./propostas";
import { registrarPasso } from "./rastro";
import { atualizarResumoDoDia } from "./resumoDiario";

export const ACOES_LOCAIS = ["RASCUNHO_PEDIDO_COMPRA", "SUGESTAO_PRECO", "SUGESTAO_ADS"] as const;
const SO_ANOTAR = new Set(["SUGESTAO_PRECO", "SUGESTAO_ADS"]);

export function ehAcaoLocal(tipoAcao: string): boolean {
  return (ACOES_LOCAIS as readonly string[]).includes(tipoAcao);
}

export interface ResultadoAcaoLocal {
  status: "EXECUTADA" | "FEITO" | "REPETIDA" | "RECUSADA";
  mensagem: string;
}

interface ItemDoRascunho {
  produtoId: string;
  caixas: number;
}

async function criarRascunhoDoBeto(contaId: string, depois: Record<string, unknown>): Promise<{ pedidoId: number; fornecedorNome: string } | null> {
  const fornecedorId = typeof depois.fornecedorId === "string" ? depois.fornecedorId : null;
  const itens = (Array.isArray(depois.itens) ? depois.itens : []) as ItemDoRascunho[];
  if (!fornecedorId || itens.length === 0) return null;
  const fornecedor = await prisma.fornecedor.findFirst({ where: { id: fornecedorId, userId: contaId }, select: { id: true, nome: true } });
  if (!fornecedor) return null;
  const produtos = await prisma.produto.findMany({ where: { userId: contaId, id: { in: itens.map((i) => String(i.produtoId)) } }, select: { id: true, custoMedio: true } });
  const custo = new Map(produtos.map((p) => [p.id, p.custoMedio]));
  const validos = itens.filter((i) => custo.has(String(i.produtoId)));
  if (validos.length === 0) return null;
  const [rascunho] = await criarRascunhosDePedido(
    contaId,
    validos.map((i) => ({ produtoId: String(i.produtoId), fornecedorId: fornecedor.id, fornecedorNome: fornecedor.nome, caixas: Math.max(1, Math.floor(Number(i.caixas) || 1)), custoMedio: custo.get(String(i.produtoId)) ?? null })),
    "Rascunho do Beto (Equipe IA), aprovado na Sala de comando. Nada foi enviado ao fornecedor."
  );
  return rascunho ? { pedidoId: rascunho.id, fornecedorNome: fornecedor.nome } : null;
}

export async function executarAcaoLocal(contaId: string, propostaId: string, autor: { id: string; role: UserRole }, agora: Date = new Date()): Promise<ResultadoAcaoLocal> {
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: propostaId, contaId } });
  if (!proposta || !ehAgente(proposta.agente) || !ehAcaoLocal(proposta.tipoAcao)) return { status: "RECUSADA", mensagem: "Proposta não encontrada." };
  if (!podeEditar(autor.role, AGENTES[proposta.agente].permissaoAprovar)) throw new SemPermissaoError(AGENTES[proposta.agente].permissaoAprovar);
  const { count } = await prisma.propostaEquipeIa.updateMany({ where: { id: propostaId, contaId, status: "ABERTA" }, data: { status: "APROVADA", decididaPorId: autor.id, decididaEm: agora } });
  if (count === 0) return { status: "REPETIDA", mensagem: "Esta proposta já foi decidida." };
  const depois = (proposta.depois ?? {}) as Record<string, unknown>;
  const inicio = Date.now();
  if (SO_ANOTAR.has(proposta.tipoAcao)) {
    await prisma.trabalhoEquipeIa.updateMany({ where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } }, data: { status: "CONCLUIDO", concluidoEm: agora } });
    const onde = proposta.tipoAcao === "SUGESTAO_ADS" ? "no Mercado Ads" : "no Mercado Livre";
    await registrarEvento({ contaId, agente: proposta.agente, tipo: "EXECUTADO", texto: `anotou que você vai fazer ${onde}: ${proposta.titulo}`, trabalhoId: proposta.trabalhoId, propostaId });
    await registrarDecisaoDoAgente(contaId, proposta.agente, { aprovada: true, mudou: false, correcaoDeFato: false }, agora);
    await atualizarResumoDoDia(contaId).catch(() => undefined);
    return { status: "FEITO", mensagem: `Anotado. Faça a mudança ${onde}; nada foi alterado pela equipe.` };
  }
  const rascunho = await criarRascunhoDoBeto(contaId, depois);
  if (!rascunho) {
    await prisma.propostaEquipeIa.update({ where: { id: propostaId }, data: { status: "FALHOU", erro: "Fornecedor ou produtos não existem mais na loja." } });
    return { status: "RECUSADA", mensagem: "O fornecedor ou os produtos não existem mais na loja. Nada foi criado." };
  }
  await prisma.propostaEquipeIa.update({
    where: { id: propostaId },
    data: { status: "EXECUTADA", executadaEm: agora, depois: { ...depois, pedidoCompraId: rascunho.pedidoId } as Prisma.InputJsonValue },
  });
  await prisma.trabalhoEquipeIa.updateMany({ where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } }, data: { status: "CONCLUIDO", concluidoEm: agora } });
  await registrarPasso({ trabalhoId: proposta.trabalhoId, contaId, tipo: "EXECUCAO", inicio: new Date(inicio), duracaoMs: Date.now() - inicio, ok: true, resumo: `rascunho de pedido de compra #${rascunho.pedidoId}, nada enviado ao fornecedor` });
  await registrarEvento({
    contaId,
    agente: proposta.agente,
    tipo: "EXECUTADO",
    texto: `criou o rascunho do pedido de compra #${rascunho.pedidoId} para ${rascunho.fornecedorNome}. Nada foi enviado ao fornecedor.`,
    trabalhoId: proposta.trabalhoId,
    propostaId,
  });
  await registrarDecisaoDoAgente(contaId, proposta.agente, { aprovada: true, mudou: false, correcaoDeFato: false }, agora);
  await atualizarResumoDoDia(contaId).catch(() => undefined);
  return { status: "EXECUTADA", mensagem: `Rascunho do pedido #${rascunho.pedidoId} criado em Pedidos de compra. Nada foi enviado ao fornecedor.` };
}
