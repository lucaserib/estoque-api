import type { CompraPlanejada, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { SugestaoReposicao } from "@/services/reposicaoService";
import { diaComSemana, diaCurto, diaDe, somarDias, type Dia } from "./dominio/dias";
import { prioridadeDoLimite } from "./dominio/plano";
import { chaveDaCompra } from "./dominio/quadro";
import { comentarioDeMudancaDePrazo, emProdutos, linhaDoItem, motivoDaMudanca, type RetratoDoItem } from "./dominio/textos";
import { arquivarCartao, atualizarCartao, comentarDoBeto, criarCartao, moverCartaoPara, sincronizarChecklist } from "./quadro";

export const DIAS_PARA_TAMBEM_COMPRAR = 12;
const HREF_DOS_PEDIDOS = "/gestao-pedidos";
const HREF_DOS_FORNECEDORES = "/fornecedores";

interface ItemDaCompra {
  produtoId: string;
  nome: string;
  sku: string;
  quantidade: number;
  comprarAte: Dia;
  ruptura: Dia;
  vendaDia: number;
  estoque: number;
  itemChecklistId?: string | null;
}

interface NecessidadeDoFornecedor {
  fornecedorId: string;
  fornecedorNome: string;
  comprarAte: Dia;
  itens: ItemDaCompra[];
  tambemVale: ItemDaCompra[];
  prazoFornecedorDias: number;
}

export interface ResumoDasCompras {
  criadas: number;
  atualizadas: number;
  marcadas: number;
  recebidas: number;
  fechadas: number;
  comentarios: number;
}

function quantidadeParaComprar(s: SugestaoReposicao): number {
  const multiplo = Math.max(1, s.entradaDoPrazo?.multiploCaixa ?? 1);
  const pelaVenda = Math.ceil((s.vendaDiaGalpao ?? 0) * 30);
  if (s.quantidadeSugeridaCompraUnidades > 0) return s.quantidadeSugeridaCompraUnidades;
  const base = Math.max(s.prazo?.compra?.unidadesEmFalta ?? 0, pelaVenda, 1);
  return Math.ceil(base / multiplo) * multiplo;
}

function itemDe(s: SugestaoReposicao): ItemDaCompra | null {
  const compra = s.prazo?.compra;
  if (!compra) return null;
  return { produtoId: s.produtoId, nome: s.nome, sku: s.sku, quantidade: quantidadeParaComprar(s), comprarAte: compra.comprarAte, ruptura: compra.ruptura, vendaDia: s.demandaDiaria, estoque: s.estoqueDisponivel };
}

export function necessidadesDeCompra(sugestoes: SugestaoReposicao[]): NecessidadeDoFornecedor[] {
  const porFornecedor = new Map<string, SugestaoReposicao[]>();
  for (const s of sugestoes) {
    if (!s.fornecedorPrincipalId || !s.prazo?.compra) continue;
    porFornecedor.set(s.fornecedorPrincipalId, [...(porFornecedor.get(s.fornecedorPrincipalId) ?? []), s]);
  }
  const necessidades: NecessidadeDoFornecedor[] = [];
  for (const [fornecedorId, lista] of porFornecedor) {
    const ancoras = lista.filter((s) => s.prazo?.compra?.confianca === "FIRME" && s.prazo.compra.situacao !== "EM_DIA");
    if (ancoras.length === 0) continue;
    const itens = ancoras.map(itemDe).filter((i): i is ItemDaCompra => i !== null).sort((a, b) => a.comprarAte.localeCompare(b.comprarAte) || a.nome.localeCompare(b.nome));
    const comprarAte = itens[0].comprarAte;
    const naLista = new Set(itens.map((i) => i.produtoId));
    const ate = somarDias(comprarAte, DIAS_PARA_TAMBEM_COMPRAR);
    const tambemVale = lista
      .filter((s) => !naLista.has(s.produtoId))
      .map(itemDe)
      .filter((i): i is ItemDaCompra => i !== null && i.comprarAte <= ate)
      .sort((a, b) => a.comprarAte.localeCompare(b.comprarAte))
      .slice(0, 10);
    necessidades.push({
      fornecedorId,
      fornecedorNome: ancoras[0].fornecedorPrincipalNome ?? "Fornecedor",
      comprarAte,
      itens,
      tambemVale,
      prazoFornecedorDias: ancoras[0].entradaDoPrazo?.prazoFornecedorDias ?? ancoras[0].leadTimeDias,
    });
  }
  return necessidades.sort((a, b) => a.comprarAte.localeCompare(b.comprarAte));
}

function tituloDaCompra(necessidade: NecessidadeDoFornecedor): string {
  return `Comprar até ${diaCurto(necessidade.comprarAte)} de ${necessidade.fornecedorNome}: ${emProdutos(necessidade.itens.length)}`;
}

function descricaoDaCompra(necessidade: NecessidadeDoFornecedor): string {
  const primeira = necessidade.itens.map((i) => i.ruptura).reduce((a, b) => (a <= b ? a : b));
  const linhas = [
    `Comprar até ${diaComSemana(necessidade.comprarAte)} de ${necessidade.fornecedorNome}. O fornecedor leva ${necessidade.prazoFornecedorDias} dias para entregar.`,
    `Sem isso, falta estoque a partir de ${diaComSemana(primeira)}.`,
    "O rascunho do pedido fica nas Aprovações da Equipe IA. O Beto não fala com o fornecedor: quem manda o pedido é você.",
  ];
  if (necessidade.tambemVale.length > 0) {
    linhas.push("", "Também vale incluir no mesmo pedido:", ...necessidade.tambemVale.map((item) => `- ${linhaDoItem(item)}, limite ${diaComSemana(item.comprarAte)}`));
  }
  return linhas.join("\n");
}

function lerItens(valor: Prisma.JsonValue): ItemDaCompra[] {
  return Array.isArray(valor) ? (valor as unknown as ItemDaCompra[]).filter((item) => item && typeof item.produtoId === "string") : [];
}

async function maiorPedidoDoFornecedor(contaId: string, fornecedorId: string): Promise<number> {
  const maior = await prisma.pedidoCompra.aggregate({ where: { userId: contaId, fornecedorId }, _max: { id: true } });
  return maior._max.id ?? 0;
}

async function criarCompra(contaId: string, necessidade: NecessidadeDoFornecedor, agora: Date): Promise<void> {
  const compra = await prisma.compraPlanejada.create({
    data: {
      contaId,
      fornecedorId: necessidade.fornecedorId,
      comprarAte: necessidade.comprarAte,
      pedidoBaseId: await maiorPedidoDoFornecedor(contaId, necessidade.fornecedorId),
      itens: necessidade.itens as unknown as Prisma.InputJsonValue,
    },
    select: { id: true },
  });
  const cartao = await criarCartao(contaId, {
    chave: chaveDaCompra(compra.id),
    titulo: tituloDaCompra(necessidade),
    descricao: descricaoDaCompra(necessidade),
    prazo: necessidade.comprarAte,
    prioridade: prioridadeDoLimite(diaDe(agora), necessidade.comprarAte),
    checklist: necessidade.itens.map(linhaDoItem),
    vinculo: { tipo: "FORNECEDOR", id: necessidade.fornecedorId, rotulo: necessidade.fornecedorNome, href: HREF_DOS_FORNECEDORES },
  });
  const itens = necessidade.itens.map((item, indice) => ({ ...item, itemChecklistId: cartao.itens[indice]?.id ?? null }));
  await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { tarefaId: cartao.tarefaId, itens: itens as unknown as Prisma.InputJsonValue } });
}

async function atualizarCompra(compra: CompraPlanejada, necessidade: NecessidadeDoFornecedor, agora: Date): Promise<{ mudou: boolean; comentou: boolean }> {
  const antes = lerItens(compra.itens);
  const porProduto = new Map(antes.map((item) => [item.produtoId, item]));
  const noPlano = new Set(necessidade.itens.map((item) => item.produtoId));
  let itens = necessidade.itens.map((item) => ({ ...item, itemChecklistId: porProduto.get(item.produtoId)?.itemChecklistId ?? null }));
  let comentou = false;
  if (compra.tarefaId) {
    const checklist = await sincronizarChecklist(
      compra.tarefaId,
      itens.map((item) => ({ chave: item.produtoId, texto: linhaDoItem(item), itemChecklistId: item.itemChecklistId })),
      antes.filter((item) => !noPlano.has(item.produtoId)).flatMap((item) => (item.itemChecklistId ? [item.itemChecklistId] : []))
    );
    itens = itens.map((item) => ({ ...item, itemChecklistId: checklist.get(item.produtoId) ?? item.itemChecklistId }));
    await atualizarCartao(compra.tarefaId, {
      titulo: tituloDaCompra(necessidade),
      descricao: descricaoDaCompra(necessidade),
      prazo: necessidade.comprarAte,
      prioridade: prioridadeDoLimite(diaDe(agora), necessidade.comprarAte),
    });
    if (compra.comprarAte !== necessidade.comprarAte) {
      const guia = necessidade.itens[0];
      const anterior = porProduto.get(guia.produtoId);
      const retrato = (item: ItemDaCompra): RetratoDoItem => ({ vendaDia: item.vendaDia, saldoFull: item.estoque });
      const motivo = motivoDaMudanca(anterior ? retrato(anterior) : null, retrato(guia), false, necessidade.comprarAte < compra.comprarAte, "");
      comentou = await comentarDoBeto(compra.tarefaId, comentarioDeMudancaDePrazo(compra.comprarAte, necessidade.comprarAte, motivo), { agora, umPorDia: true });
    }
  }
  const mudou = compra.comprarAte !== necessidade.comprarAte || JSON.stringify(antes.map((i) => [i.produtoId, i.quantidade])) !== JSON.stringify(itens.map((i) => [i.produtoId, i.quantidade]));
  await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { comprarAte: necessidade.comprarAte, itens: itens as unknown as Prisma.InputJsonValue } });
  return { mudou, comentou };
}

async function pedidoDaCompra(contaId: string, compra: CompraPlanejada) {
  const produtoIds = lerItens(compra.itens).map((item) => item.produtoId);
  if (produtoIds.length === 0) return null;
  return prisma.pedidoCompra.findFirst({
    where: { userId: contaId, fornecedorId: compra.fornecedorId, id: { gt: compra.pedidoBaseId }, status: { in: ["pendente", "confirmado"] }, produtos: { some: { produtoId: { in: produtoIds } } } },
    orderBy: { id: "asc" },
    select: { id: true, status: true, dataPrevista: true, dataConclusao: true, fornecedor: { select: { nome: true } } },
  });
}

export async function sincronizarComprasPlanejadas(contaId: string, sugestoes: SugestaoReposicao[], agora: Date): Promise<ResumoDasCompras> {
  const resumo: ResumoDasCompras = { criadas: 0, atualizadas: 0, marcadas: 0, recebidas: 0, fechadas: 0, comentarios: 0 };
  const necessidades = necessidadesDeCompra(sugestoes);
  const abertas = await prisma.compraPlanejada.findMany({
    where: { contaId, situacao: { in: ["A_COMPRAR", "PEDIDO_FEITO"] } },
    include: { tarefa: { select: { arquivadaEm: true } } },
    orderBy: { createdAt: "asc" },
  });
  const comPlano = new Set(sugestoes.filter((s) => s.prazo?.compra).map((s) => s.produtoId));
  const tratados = new Set<string>();

  for (const compra of abertas) {
    if (!compra.tarefaId || !compra.tarefa || compra.tarefa.arquivadaEm) {
      await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { situacao: "CANCELADA", fechadaEm: agora } });
      resumo.fechadas++;
      continue;
    }
    tratados.add(compra.fornecedorId);
    const pedido = compra.pedidoCompraId
      ? await prisma.pedidoCompra.findFirst({ where: { id: compra.pedidoCompraId, userId: contaId }, select: { id: true, status: true, dataPrevista: true, dataConclusao: true, fornecedor: { select: { nome: true } } } })
      : await pedidoDaCompra(contaId, compra);

    if (pedido?.status === "confirmado") {
      await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { situacao: "RECEBIDA", pedidoCompraId: pedido.id, fechadaEm: agora } });
      await atualizarCartao(compra.tarefaId, { titulo: `Compra de ${pedido.fornecedor.nome} recebida: pedido #${pedido.id}` });
      await comentarDoBeto(compra.tarefaId, `Pedido #${pedido.id} recebido${pedido.dataConclusao ? ` em ${diaComSemana(diaDe(pedido.dataConclusao))}` : ""}. O estoque já entra na conta de amanhã.`, { agora });
      await moverCartaoPara(contaId, compra.tarefaId, "CHEGOU");
      resumo.recebidas++;
      continue;
    }
    if (pedido) {
      const previsto = pedido.dataPrevista ? diaDe(pedido.dataPrevista) : null;
      const titulo = `Compra de ${pedido.fornecedor.nome} a caminho: pedido #${pedido.id}${previsto ? `, chega até ${diaCurto(previsto)}` : ", sem data prevista"}`;
      await atualizarCartao(compra.tarefaId, { titulo, ...(previsto ? { prazo: previsto, prioridade: "MEDIA" as const } : {}) });
      if (compra.situacao === "A_COMPRAR") {
        await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { situacao: "PEDIDO_FEITO", pedidoCompraId: pedido.id } });
        await prisma.tarefa.update({
          where: { id: compra.tarefaId },
          data: { vinculoTipo: "PEDIDO_COMPRA", vinculoId: String(pedido.id), vinculoRotulo: `Pedido #${pedido.id} · ${pedido.fornecedor.nome}`.slice(0, 120), vinculoHref: HREF_DOS_PEDIDOS },
        });
        await comentarDoBeto(
          compra.tarefaId,
          `Pedido #${pedido.id} feito. ${previsto ? `Entrega prevista para ${diaComSemana(previsto, "longa")}.` : "O pedido está sem data prevista de entrega: preencha para eu acompanhar."}`,
          { agora }
        );
        await moverCartaoPara(contaId, compra.tarefaId, "MARCADO");
        resumo.marcadas++;
      }
      continue;
    }
    if (compra.situacao === "PEDIDO_FEITO") {
      await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { situacao: "A_COMPRAR", pedidoCompraId: null } });
      await moverCartaoPara(contaId, compra.tarefaId, "PARA_FAZER");
    }
    const necessidade = necessidades.find((n) => n.fornecedorId === compra.fornecedorId);
    if (necessidade) {
      const resultado = await atualizarCompra(compra, necessidade, agora);
      if (resultado.mudou) resumo.atualizadas++;
      if (resultado.comentou) resumo.comentarios++;
      continue;
    }
    if (lerItens(compra.itens).some((item) => comPlano.has(item.produtoId))) continue;
    await prisma.compraPlanejada.update({ where: { id: compra.id }, data: { situacao: "CANCELADA", fechadaEm: agora } });
    await comentarDoBeto(compra.tarefaId, "Fechei este cartão: os produtos dele não precisam mais de compra agora. O estoque chegou por outro caminho ou a venda parou.", { agora });
    await arquivarCartao(contaId, compra.tarefaId);
    resumo.fechadas++;
  }

  for (const necessidade of necessidades) {
    if (tratados.has(necessidade.fornecedorId)) continue;
    await criarCompra(contaId, necessidade, agora);
    resumo.criadas++;
  }
  return resumo;
}
