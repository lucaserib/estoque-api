import type { TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterDetalheVenda } from "@/modules/financeiro/relatorios/lucroPorVenda";
import { criarTarefa } from "@/modules/operacao/tarefas";
import { obterAcessoEquipe } from "../acesso";
import { obterClienteMl, TokenMlInvalidoError, type ClienteMl, type ReclamacaoNoMl } from "../clienteMl";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { criarProposta } from "../propostas";
import { pedirAoAgente } from "../quadro/pedidos";
import { diaEmSaoPaulo } from "../rotinas/agenda";
import { categoriaDoMotivo, HORAS_URGENTE, horasAtePrazo, padraoQueSeRepete, rascunhoDoCaio, rotuloDaAcao, rotuloDaCategoria, rotuloDaResolucao, VEZES_PADRAO } from "./analise";
import { registrarReclamacao, sincronizarReclamacoes } from "./entrada";

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function horarioDeBrasilia(iso: string): string {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

export async function avisarTokenInvalido(contaId: string, agora: Date = new Date()): Promise<void> {
  const dia = diaEmSaoPaulo(agora);
  const jaAvisou = await prisma.eventoEquipeIa.findFirst({ where: { contaId, agente: "caio", tipo: "FALHOU", texto: { contains: "Reconecte" }, createdAt: { gte: new Date(agora.getTime() - 12 * 3_600_000) } }, select: { id: true } });
  if (jaAvisou) return;
  await registrarEvento({ contaId, agente: "caio", tipo: "FALHOU", texto: "parou: o Mercado Livre recusou o acesso da conta. Reconecte o Mercado Livre em Integrações." });
  const pessoas = await prisma.user.findMany({ where: { OR: [{ id: contaId }, { contaId, role: "ADMIN" }] }, select: { id: true } });
  await prisma.notification.createMany({
    data: pessoas.map((p) => ({ userId: p.id, type: "EQUIPE_IA" as const, title: "Reconecte o Mercado Livre", body: `O Caio parou em ${dia}: o Mercado Livre recusou o acesso da conta.`, link: "/integracoes" })),
  });
}

async function tratarPadrao(contaId: string, reclamacao: { id: string; motivo: string | null }, dados: Record<string, unknown>, agora: Date): Promise<void> {
  const produtoId = typeof dados.produtoId === "string" ? dados.produtoId : null;
  if (!produtoId || !reclamacao.motivo) return;
  const recentes = await prisma.reclamacaoMl.findMany({ where: { contaId, motivo: reclamacao.motivo, createdAt: { gte: new Date(agora.getTime() - 31 * 86_400_000) } }, select: { motivo: true, dados: true, createdAt: true } });
  const vezes = padraoQueSeRepete(
    recentes.map((r) => ({ produtoId: typeof (r.dados as Record<string, unknown>)?.produtoId === "string" ? String((r.dados as Record<string, unknown>).produtoId) : null, motivoId: r.motivo, createdAt: r.createdAt })),
    produtoId,
    reclamacao.motivo,
    agora
  );
  if (vezes < VEZES_PADRAO) return;
  const nome = typeof dados.produtoNome === "string" ? dados.produtoNome : "o produto";
  const categoria = rotuloDaCategoria(categoriaDoMotivo(reclamacao.motivo));
  await criarTarefa(
    { contaId, userId: contaId, nome: "Caio (Equipe IA)", papel: "ADMIN", podeEditar: true, podeAdministrar: false },
    {
      titulo: `${vezes} reclamações de ${categoria} em ${nome}`,
      descricao: `O Caio viu o mesmo motivo se repetir em 30 dias. Confira o produto, o fornecedor e o anúncio.`,
      chaveOrigem: `equipe:caio:padrao:${produtoId.slice(0, 40)}:${reclamacao.motivo.slice(0, 20)}`,
      prioridade: "ALTA",
      vinculo: { tipo: "PRODUTO", id: produtoId, rotulo: nome.slice(0, 80), href: `/produtos?produto=${produtoId}` },
    },
    { origem: "EQUIPE_IA", agenteEquipe: "caio" }
  );
  await pedirAoAgente({ contaId, de: "caio", para: "beto", tipo: "FORNECEDOR_COM_PROBLEMA", dados: { produtoId, motivo: `${categoria} em ${nome}`.slice(0, 300), reclamacoes: vezes }, motivo: `${vezes} reclamações em 30 dias`, profundidade: 1, chave: `caio:fornecedor:${produtoId}:${reclamacao.motivo}` });
  const mlItemId = typeof dados.mlItemId === "string" ? dados.mlItemId : null;
  if (mlItemId) {
    await pedirAoAgente({ contaId, de: "caio", para: "lia", tipo: "FICHA_PRECISA_AVISO", dados: { mlItemId, aviso: `Compradores reclamam de ${categoria}. Deixe isso claro na descrição.`.slice(0, 300) }, motivo: `${vezes} reclamações em 30 dias`, profundidade: 1, chave: `caio:ficha:${mlItemId}:${reclamacao.motivo}` });
  }
}

async function custosDaVenda(contaId: string, vendaId: string | null): Promise<Array<{ rotulo: string; valor: string }>> {
  if (!vendaId) return [];
  const venda = await obterDetalheVenda(contaId, vendaId).catch(() => null);
  if (!venda) return [];
  const linhas = [{ rotulo: "Valor da venda", valor: reais(venda.calculo.faturamento) }];
  if (!venda.calculo.semCusto) linhas.push({ rotulo: "Custo do produto", valor: reais(venda.calculo.cmv) });
  linhas.push({ rotulo: "Margem desta venda", valor: reais(venda.calculo.margemContribuicao) });
  return linhas;
}

export async function processarDossie(trabalho: TrabalhoEquipeIa, agora: Date = new Date(), cliente: ClienteMl = obterClienteMl()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const linha = trabalho.referenciaId ? await prisma.reclamacaoMl.findFirst({ where: { id: trabalho.referenciaId, contaId: trabalho.contaId } }) : null;
  if (!linha) return { status: "CANCELADO", motivo: "A reclamação não está mais na loja." };

  let lida: ReclamacaoNoMl | null;
  try {
    lida = await cliente.lerReclamacao(linha.mercadoLivreAccountId, linha.claimId);
  } catch (erro) {
    if (erro instanceof TokenMlInvalidoError) {
      await avisarTokenInvalido(trabalho.contaId, agora);
      return { status: "CANCELADO", motivo: erro.message };
    }
    throw erro;
  }
  if (!lida || lida.status !== "opened") {
    if (lida) await registrarReclamacao(trabalho.contaId, linha.mercadoLivreAccountId, lida, agora);
    await registrarEvento({ contaId: trabalho.contaId, agente: "caio", tipo: "RESUMO", texto: `viu que a reclamação do pedido ${linha.pedidoId ?? linha.claimId} foi encerrada no Mercado Livre.`, trabalhoId: trabalho.id });
    return { status: "CONCLUIDO", creditosGastos: 0 };
  }
  await registrarReclamacao(trabalho.contaId, linha.mercadoLivreAccountId, lida, agora);
  const aberta = await prisma.propostaEquipeIa.findFirst({ where: { contaId: trabalho.contaId, referenciaTipo: "RECLAMACAO_ML", referenciaId: linha.id, status: "ABERTA" }, select: { id: true } });
  if (aberta) return { status: "CONCLUIDO", creditosGastos: 0 };

  const dados = ((await prisma.reclamacaoMl.findUnique({ where: { id: linha.id }, select: { dados: true } }))?.dados ?? {}) as Record<string, unknown>;
  const produtoNome = typeof dados.produtoNome === "string" ? dados.produtoNome : null;
  const categoria = categoriaDoMotivo(lida.motivoId);
  const texto = rascunhoDoCaio(categoria, produtoNome, lida.podeEnviarMensagem);
  const horas = horasAtePrazo(lida.prazoEm, agora);
  const urgente = horas !== null && horas <= HORAS_URGENTE;
  const ultimaDoComprador = [...lida.mensagens].reverse().find((m) => m.de === "COMPRADOR")?.texto ?? null;
  const quer = lida.resolucoes.map(rotuloDaResolucao);
  const memoria = [
    ...lida.acoes.map((a) => ({ rotulo: rotuloDaAcao(a.acao) + (a.obrigatoria ? " (obrigatório)" : ""), valor: a.prazoEm ? `até ${horarioDeBrasilia(a.prazoEm)}` : "sem prazo" })),
    ...(quer.length ? [{ rotulo: "O comprador quer", valor: quer.join(", ") }] : []),
    ...(await custosDaVenda(trabalho.contaId, typeof dados.vendaId === "string" ? dados.vendaId : null)),
  ];

  await criarProposta({
    trabalho,
    agente: "caio",
    tipoAcao: "RESPONDER_RECLAMACAO",
    titulo: `Reclamação do pedido ${lida.pedidoId ?? lida.id}: ${rotuloDaCategoria(categoria)}`,
    texto,
    contexto: { pergunta: ultimaDoComprador, anuncio: produtoNome, claimId: lida.id, prazoEm: lida.prazoEm, categoria, acoes: lida.acoes, resolucoes: lida.resolucoes },
    memoria,
    motivo: `Reclamação aberta por ${rotuloDaCategoria(categoria)}${quer.length ? `. O comprador quer ${quer.join(", ")}` : ""}${lida.prazoEm ? `. Prazo: ${horarioDeBrasilia(lida.prazoEm)}` : ""}.`,
    risco: "Mensagem na reclamação não tem desfazer. Reembolso, devolução e mediação o Caio não faz: abra a reclamação no Mercado Livre para decidir.",
    referenciaTipo: "RECLAMACAO_ML",
    referenciaId: linha.id,
    modelo: null,
    versaoPrompt: null,
    precisaPessoa: true,
    expiraEm: lida.prazoEm ? new Date(lida.prazoEm) : null,
    urgente: urgente ? { titulo: `reclamação vence em ${Math.max(0, Math.floor(horas ?? 0))} h` } : null,
  });
  await tratarPadrao(trabalho.contaId, { id: linha.id, motivo: lida.motivoId }, dados, agora);
  return { status: "ESPERANDO_PESSOA", creditosGastos: 0 };
}

export async function processarPrazos(trabalho: TrabalhoEquipeIa, agora: Date = new Date(), cliente: ClienteMl = obterClienteMl()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  try {
    const novas = await sincronizarReclamacoes(trabalho.contaId, cliente, agora);
    await registrarEvento({ contaId: trabalho.contaId, agente: "caio", tipo: "RESUMO", texto: novas === 0 ? "conferiu os prazos: nenhuma reclamação nova." : `conferiu os prazos e abriu ${novas} ${novas === 1 ? "dossiê" : "dossiês"}.`, trabalhoId: trabalho.id });
    return { status: "CONCLUIDO", creditosGastos: 0 };
  } catch (erro) {
    if (erro instanceof TokenMlInvalidoError) {
      await avisarTokenInvalido(trabalho.contaId, agora);
      return { status: "CANCELADO", motivo: erro.message };
    }
    throw erro;
  }
}
