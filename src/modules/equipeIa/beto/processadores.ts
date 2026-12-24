import type { TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { criarTarefa } from "@/modules/operacao/tarefas";
import { rodarRotinaDeReposicao } from "@/modules/reposicao/rotina";
import { calcularReposicaoConta, type SugestaoReposicao } from "@/services/reposicaoService";
import { obterAcessoEquipe } from "../acesso";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { criarProposta } from "../propostas";
import { pedirAoAgente } from "../quadro/pedidos";
import { publicarSinal } from "../quadro/sinais";
import { diaEmSaoPaulo } from "../rotinas/agenda";
import { analisarEstoque, type CompraPorFornecedor } from "./analise";

const MAX_ANUNCIOS_POR_RUPTURA = 10;

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function dias(valor: number | null): string {
  if (valor === null) return "sem previsão";
  const n = Math.max(0, Math.floor(valor));
  return n === 0 ? "hoje" : n === 1 ? "em 1 dia" : `em ${n} dias`;
}

function contextoDaConta(contaId: string) {
  return { contaId, userId: contaId, nome: "Beto (Equipe IA)", papel: "ADMIN" as const, podeEditar: true, podeAdministrar: false };
}

async function proporCompra(trabalho: TrabalhoEquipeIa, compra: CompraPorFornecedor, porProduto: Map<string, SugestaoReposicao>): Promise<boolean> {
  const aberta = await prisma.propostaEquipeIa.findFirst({
    where: { contaId: trabalho.contaId, agente: "beto", tipoAcao: "RASCUNHO_PEDIDO_COMPRA", referenciaId: compra.fornecedorId, status: "ABERTA" },
    select: { id: true },
  });
  if (aberta) return false;
  const primeiro = compra.itens[0];
  const prazo = porProduto.get(primeiro.produtoId)?.leadTimeDias ?? null;
  const resumoItens = compra.itens.map((i) => `${i.nome}: ${i.caixas} ${i.caixas === 1 ? "caixa" : "caixas"} (${i.unidades} un.)`);
  await criarProposta({
    trabalho,
    agente: "beto",
    tipoAcao: "RASCUNHO_PEDIDO_COMPRA",
    titulo: `Comprar ${compra.itens.length === 1 ? primeiro.nome : `${compra.itens.length} produtos`} de ${compra.fornecedorNome}`,
    texto: `Rascunho de pedido de compra para ${compra.fornecedorNome}: ${resumoItens.join("; ")}.`,
    contexto: {
      fornecedorId: compra.fornecedorId,
      fornecedorNome: compra.fornecedorNome,
      itens: compra.itens.map((i) => ({ produtoId: i.produtoId, nome: i.nome, sku: i.sku, caixas: i.caixas, unidades: i.unidades })),
    },
    memoria: [
      ...compra.itens.map((i) => ({ rotulo: `${i.nome} (${i.sku})`, valor: `${i.caixas} cx, acaba ${dias(i.coberturaDias)}` })),
      ...(compra.totalCentavos !== null ? [{ rotulo: "Custo estimado do pedido", valor: reais(compra.totalCentavos) }] : []),
    ],
    motivo: `${primeiro.nome} acaba ${dias(primeiro.coberturaDias)}${prazo ? ` e o fornecedor leva ${prazo} dias para entregar` : ""}.`,
    risco: "Nada é enviado ao fornecedor. O rascunho fica em Pedidos de compra para você conferir e mandar.",
    referenciaTipo: "FORNECEDOR",
    referenciaId: compra.fornecedorId,
    modelo: null,
    versaoPrompt: null,
    precisaPessoa: true,
  });
  return true;
}

async function avisarRupturas(contaId: string, rupturas: ReturnType<typeof analisarEstoque>["rupturas"], dia: string): Promise<void> {
  if (rupturas.length === 0) return;
  const anuncios = await prisma.produtoMercadoLivre.findMany({
    where: { produtoId: { in: rupturas.map((r) => r.produtoId) }, mercadoLivreAccount: { userId: contaId }, mlStatus: "active" },
    select: { mlItemId: true, produtoId: true },
    take: MAX_ANUNCIOS_POR_RUPTURA * 3,
  });
  for (const ruptura of rupturas) {
    const doProduto = anuncios.filter((a) => a.produtoId === ruptura.produtoId).slice(0, MAX_ANUNCIOS_POR_RUPTURA);
    await publicarSinal(contaId, {
      tipo: "COBERTURA_CURTA",
      origem: "beto",
      chave: `cobertura:${ruptura.produtoId}`,
      dados: { produtoId: ruptura.produtoId, coberturaDias: ruptura.coberturaDias, mlItemIds: doProduto.map((a) => a.mlItemId) },
    });
    for (const anuncio of doProduto) {
      const diasAteRuptura = Math.max(0, Math.floor(ruptura.coberturaDias));
      await pedirAoAgente({
        contaId,
        de: "beto",
        para: "teo",
        tipo: "PAUSAR_ADS_POR_RUPTURA",
        dados: { mlItemId: anuncio.mlItemId, diasAteRuptura },
        motivo: `${ruptura.nome} acaba ${dias(ruptura.coberturaDias)}`,
        profundidade: 1,
        chave: `beto:ads:${anuncio.mlItemId}:${dia}`,
      });
      await pedirAoAgente({
        contaId,
        de: "beto",
        para: "duda",
        tipo: "NAO_BAIXAR_PRECO",
        dados: { mlItemId: anuncio.mlItemId, coberturaDias: Math.round(ruptura.coberturaDias * 10) / 10 },
        motivo: `${ruptura.nome} tem estoque para ${dias(ruptura.coberturaDias).replace("em ", "")}`,
        profundidade: 1,
        chave: `beto:preco:${anuncio.mlItemId}:${dia}`,
      });
    }
  }
}

async function tarefaComLista(contaId: string, chave: string, titulo: string, descricao: string, itens: string[]): Promise<void> {
  if (itens.length === 0) return;
  await criarTarefa(contextoDaConta(contaId), { titulo, descricao, chaveOrigem: chave, checklist: itens.slice(0, 30), prioridade: "ALTA" }, { origem: "EQUIPE_IA", agenteEquipe: "beto" });
}

export async function processarEstoque(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const { sugestoes } = await calcularReposicaoConta(trabalho.contaId, agora);
  const analise = analisarEstoque(sugestoes);
  const porProduto = new Map(sugestoes.map((s) => [s.produtoId, s]));
  const dia = diaEmSaoPaulo(agora);

  let propostas = 0;
  for (const compra of analise.compras) if (await proporCompra(trabalho, compra, porProduto)) propostas++;
  await avisarRupturas(trabalho.contaId, analise.rupturas, dia);
  const rotina = await rodarRotinaDeReposicao(trabalho.contaId, agora, sugestoes);
  await tarefaComLista(
    trabalho.contaId,
    `equipe:beto:sem-fornecedor:${dia}`,
    `Definir o fornecedor principal de ${analise.semFornecedor.length} ${analise.semFornecedor.length === 1 ? "produto" : "produtos"}`,
    "Precisam de compra, mas sem fornecedor principal o Beto não monta o rascunho.",
    analise.semFornecedor.map((s) => s.nome)
  );
  const atrasados = await prisma.pedidoCompra.findMany({
    where: { userId: trabalho.contaId, status: "pendente", dataPrevista: { lt: agora } },
    select: { id: true, dataPrevista: true, fornecedor: { select: { nome: true } } },
    take: 20,
  });
  for (const pedido of atrasados) {
    await tarefaComLista(trabalho.contaId, `equipe:beto:atrasado:${pedido.id}`, `Cobrar ${pedido.fornecedor.nome}: pedido #${pedido.id} atrasado`, "A data prevista de entrega já passou.", [`Pedido #${pedido.id}`]);
  }

  await registrarEvento({
    contaId: trabalho.contaId,
    agente: "beto",
    tipo: "RESUMO",
    texto: `conferiu o estoque: ${analise.compras.length} ${analise.compras.length === 1 ? "compra para aprovar" : "compras para aprovar"}, ${rotina.enviosParaAgendar} ${rotina.enviosParaAgendar === 1 ? "envio ao Full para agendar" : "envios ao Full para agendar"}, ${rotina.prazosAteAmanha} ${rotina.prazosAteAmanha === 1 ? "prazo vence" : "prazos vencem"} até amanhã e ${analise.rupturas.length} perto de acabar.`,
    trabalhoId: trabalho.id,
    dados: { prazosAteAmanha: rotina.prazosAteAmanha, prazosNaSemana: rotina.prazosNaSemana, enviosParaAgendar: rotina.enviosParaAgendar },
  });
  return propostas > 0 ? { status: "ESPERANDO_PESSOA", creditosGastos: 0 } : { status: "CONCLUIDO", creditosGastos: 0 };
}

export async function processarPedidoDoFornecedor(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  let pedido: { dados?: { produtoId?: unknown; motivo?: unknown; reclamacoes?: unknown } } = {};
  try {
    pedido = JSON.parse(trabalho.instrucao ?? "{}");
  } catch {
    return { status: "CANCELADO", motivo: "Pedido sem dados." };
  }
  const produtoId = typeof pedido.dados?.produtoId === "string" ? pedido.dados.produtoId : null;
  if (!produtoId) return { status: "CANCELADO", motivo: "Pedido sem produto." };
  const produto = await prisma.produto.findFirst({
    where: { id: produtoId, userId: trabalho.contaId },
    select: { nome: true, sku: true, fornecedores: { where: { principal: true }, select: { fornecedor: { select: { nome: true } } }, take: 1 } },
  });
  if (!produto) return { status: "CANCELADO", motivo: "O produto não está na loja." };
  const motivo = String(pedido.dados?.motivo ?? "o mesmo motivo").slice(0, 200);
  const reclamacoes = Number(pedido.dados?.reclamacoes ?? 0);
  const fornecedor = produto.fornecedores[0]?.fornecedor.nome ?? null;
  await criarTarefa(
    contextoDaConta(trabalho.contaId),
    {
      titulo: `Conferir o fornecedor de ${produto.nome}`.slice(0, 200),
      descricao: `${reclamacoes || "Várias"} reclamações em 30 dias pelo mesmo motivo: ${motivo}. ${fornecedor ? `Fornecedor principal: ${fornecedor}.` : "O produto não tem fornecedor principal cadastrado."} O Beto não fala com o fornecedor: confira o lote e decida se troca ou reclama.`,
      chaveOrigem: `equipe:beto:fornecedor:${trabalho.referenciaId ?? produtoId}:${diaEmSaoPaulo(agora)}`,
      prioridade: "ALTA",
      vinculo: { tipo: "PRODUTO", id: produtoId, rotulo: produto.sku ?? produto.nome, href: `/produtos?produto=${produtoId}` },
    },
    { origem: "EQUIPE_IA", agenteEquipe: "beto" }
  );
  await registrarEvento({ contaId: trabalho.contaId, agente: "beto", tipo: "RESUMO", texto: `abriu uma tarefa para conferir o fornecedor de ${produto.nome}.`, trabalhoId: trabalho.id });
  return { status: "CONCLUIDO", creditosGastos: 0 };
}
