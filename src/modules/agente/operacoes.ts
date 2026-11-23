import type { Prisma, RegimeTributario } from "@prisma/client";
import { exigirPermissao } from "@/lib/permissoes";
import { invalidarCacheFinanceiro } from "@/modules/financeiro/relatorios/cache";
import type { NotaDeCompraDaLoja } from "./memoriaLoja";
import { prisma, type ClienteTransacao } from "@/lib/prisma";
import type { ContextoCadastro, EfeitosCadastro, Instantaneo } from "@/modules/cadastro/contexto";
import { ErroCadastro } from "@/modules/cadastro/contexto";
import {
  criarDespesaFixa,
  categoriaDaDespesa,
  definirImpostos,
  definirMetaMensal,
  definirPrazoPadrao,
  encerrarDespesaFixa,
  restaurarConfiguracao,
} from "@/modules/cadastro/conta";
import {
  buscarOuCriarFornecedor,
  definirPrazo,
  definirPrincipal,
  desvincularFornecedor,
  restaurarPrazos,
  restaurarVinculoFornecedor,
  vincularFornecedor,
  type InstantaneoPrazos,
  type InstantaneoVinculo,
} from "@/modules/cadastro/fornecedores";
import {
  criarProdutoSimples,
  definirCustoManual,
  definirEan,
  definirPrecoVenda,
  eanParaTexto,
  excluirProdutoCriadoSemUso,
  restaurarCusto,
  type InstantaneoCusto,
} from "@/modules/cadastro/produtos";
import { definirVinculoAnuncio } from "@/modules/catalogo/vinculos";
import { cortar, formatarDias, formatarPercentual, formatarReais, formatarTexto } from "./formato";

export type OperacaoAgente =
  | { tipo: "CUSTO"; produtoId: string; custoMedio: number }
  | { tipo: "PRECO"; produtoId: string; precoVenda: number }
  | { tipo: "EAN"; produtoId: string; ean: string; seVazio?: boolean }
  | {
      tipo: "VINCULO_FORNECEDOR";
      produtoId: string;
      fornecedorId?: string | null;
      fornecedorNome?: string | null;
      fornecedorCnpj?: string | null;
      precoCentavos?: number | null;
      multiplicador?: number;
      prazoEntregaDias?: number | null;
      codigoNoFornecedor?: string | null;
      principal?: boolean;
    }
  | { tipo: "PRINCIPAL"; produtoId: string; fornecedorId: string }
  | { tipo: "PRAZO_FORNECEDOR"; fornecedorId: string; dias: number; produtoIds?: string[] }
  | {
      tipo: "CONFIGURACAO";
      campos: {
        aliquotaImposto?: number;
        regimeTributario?: RegimeTributario;
        avgDeliveryDaysPadrao?: number;
        metaFaturamentoMensal?: number | null;
      };
    }
  | { tipo: "DESPESA_FIXA"; descricao: string; valorCentavos: number; diaVencimento?: number }
  | { tipo: "VINCULO_ANUNCIO"; anuncioId: string; produtoId: string; unidades: number }
  | {
      tipo: "PRODUTO_NOVO";
      nome: string;
      sku: string;
      anuncioId?: string | null;
      custoCentavos?: number | null;
      itemNfeId?: string | null;
      fornecedorId?: string | null;
      codigoNoFornecedor?: string | null;
      multiplicador?: number;
      ean?: string | null;
    }
  | { tipo: "ITEM_NFE_RESOLVIDO"; itemNfeId: string; produtoId: string }
  | {
      tipo: "PENDENCIAS_NFE";
      fornecedorId?: string | null;
      fornecedorNome: string;
      fornecedorCnpj?: string | null;
      chaveNfe?: string | null;
      numeroNfe?: string | null;
      itens: Array<{
        descricao: string;
        codigo: string | null;
        ean: string | null;
        unidade: string | null;
        quantidade: number;
        multiplicador: number;
        custoUnitarioCentavos: number;
      }>;
    }
  | { tipo: "ALIQUOTA_MES"; competencia: string; aliquota: number }
  | { tipo: "PREFERENCIA_LOJA"; chave: "notaCompra"; valor: NotaDeCompraDaLoja }
  | { tipo: "CONFIRMACAO"; descricao: string };

export type TipoOperacao = OperacaoAgente["tipo"];
export type AlvoTipo = "PRODUTO" | "FORNECEDOR" | "CONTA" | "ANUNCIO" | "RECORRENCIA" | "ITEM_NFE" | "NENHUM";

export interface LinhaPlano {
  rotulo: string;
  antes: string;
  depois: string;
  substitui: boolean;
}

export interface ItemPlano {
  operacao: OperacaoAgente;
  alvoTipo: AlvoTipo;
  alvoId: string | null;
  titulo: string;
  antes: Instantaneo;
  depois: Instantaneo;
  linhas: LinhaPlano[];
  substitui: boolean;
  semMudanca: boolean;
}

const ROTULO_CONFIGURACAO: Record<string, string> = {
  aliquotaImposto: "Alíquota de imposto",
  regimeTributario: "Regime tributário",
  avgDeliveryDaysPadrao: "Prazo padrão de reposição",
  metaFaturamentoMensal: "Meta de faturamento por mês",
};

const NOME_REGIME: Record<string, string> = { SIMPLES: "Simples Nacional", PRESUMIDO: "Lucro Presumido", REAL: "Lucro Real" };

function formatarCampoConfiguracao(campo: string, valor: unknown, vazio: boolean): string {
  if (vazio || valor === null || valor === undefined) return "vazio";
  if (campo === "aliquotaImposto") return formatarPercentual(valor as number);
  if (campo === "avgDeliveryDaysPadrao") return formatarDias(valor as number);
  if (campo === "metaFaturamentoMensal") return formatarReais(valor as number);
  if (campo === "regimeTributario") return NOME_REGIME[String(valor)] ?? String(valor);
  return String(valor);
}

async function produtoDaConta(db: ClienteTransacao, contaId: string, produtoId: string) {
  const produto = await db.produto.findFirst({
    where: { id: produtoId, userId: contaId },
    select: { id: true, nome: true, sku: true, custoMedio: true, custoOrigem: true, custoAtualizadoEm: true, precoVenda: true, precoOrigem: true, ean: true },
  });
  if (!produto) throw new ErroCadastro("Produto não encontrado.", 404);
  return produto;
}

async function fornecedorDaConta(db: ClienteTransacao, contaId: string, fornecedorId: string) {
  const fornecedor = await db.fornecedor.findFirst({ where: { id: fornecedorId, userId: contaId }, select: { id: true, nome: true } });
  if (!fornecedor) throw new ErroCadastro("Fornecedor não encontrado.", 404);
  return fornecedor;
}

async function anuncioDaConta(db: ClienteTransacao, contaId: string, anuncioId: string) {
  const anuncio = await db.produtoMercadoLivre.findFirst({
    where: { id: anuncioId, mercadoLivreAccount: { userId: contaId } },
    select: { id: true, mlTitle: true, mlItemId: true, produtoId: true },
  });
  if (!anuncio) throw new ErroCadastro("Anúncio não encontrado.", 404);
  return anuncio;
}

const VAZIO_CONFIGURACAO: Record<string, (valor: unknown) => boolean> = {
  aliquotaImposto: (v) => v === null || v === undefined || v === 0,
  regimeTributario: (v) => v === null || v === undefined,
  avgDeliveryDaysPadrao: (v) => v === null || v === undefined,
  metaFaturamentoMensal: (v) => v === null || v === undefined,
};

export async function planejarOperacao(contaId: string, operacao: OperacaoAgente, db: ClienteTransacao = prisma): Promise<ItemPlano> {
  switch (operacao.tipo) {
    case "CUSTO": {
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const substitui = produto.custoMedio != null && produto.custoMedio !== operacao.custoMedio;
      return {
        operacao,
        alvoTipo: "PRODUTO",
        alvoId: produto.id,
        titulo: produto.nome,
        antes: { custoMedio: produto.custoMedio, custoOrigem: produto.custoOrigem, custoAtualizadoEm: produto.custoAtualizadoEm?.toISOString() ?? null },
        depois: { custoMedio: operacao.custoMedio, custoOrigem: "MANUAL" },
        linhas: [{ rotulo: "Custo por unidade", antes: formatarReais(produto.custoMedio), depois: formatarReais(operacao.custoMedio), substitui }],
        substitui,
        semMudanca: produto.custoMedio === operacao.custoMedio,
      };
    }
    case "PRECO": {
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const substitui = produto.precoVenda != null && produto.precoVenda !== operacao.precoVenda;
      return {
        operacao,
        alvoTipo: "PRODUTO",
        alvoId: produto.id,
        titulo: produto.nome,
        antes: { precoVenda: produto.precoVenda, precoOrigem: produto.precoOrigem },
        depois: { precoVenda: operacao.precoVenda, precoOrigem: "MANUAL" },
        linhas: [{ rotulo: "Preço de venda", antes: formatarReais(produto.precoVenda), depois: formatarReais(operacao.precoVenda), substitui }],
        substitui,
        semMudanca: produto.precoVenda === operacao.precoVenda,
      };
    }
    case "EAN": {
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const atual = eanParaTexto(produto.ean);
      const manter = Boolean(operacao.seVazio && atual);
      const substitui = !manter && atual !== null && atual !== operacao.ean;
      return {
        operacao,
        alvoTipo: "PRODUTO",
        alvoId: produto.id,
        titulo: produto.nome,
        antes: { ean: atual },
        depois: { ean: manter ? atual : operacao.ean },
        linhas: manter ? [] : [{ rotulo: "Código de barras", antes: formatarTexto(atual), depois: operacao.ean, substitui }],
        substitui,
        semMudanca: manter || atual === operacao.ean,
      };
    }
    case "VINCULO_FORNECEDOR": {
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const fornecedor = operacao.fornecedorId ? await fornecedorDaConta(db, contaId, operacao.fornecedorId) : null;
      const vinculo = fornecedor
        ? await db.produtoFornecedor.findFirst({ where: { produtoId: produto.id, fornecedorId: fornecedor.id } })
        : null;
      const nomeFornecedor = fornecedor?.nome ?? operacao.fornecedorNome ?? "";
      const linhas: LinhaPlano[] = [
        {
          rotulo: "Fornecedor",
          antes: vinculo ? nomeFornecedor : "vazio",
          depois: fornecedor ? `${nomeFornecedor} (já cadastrado)` : `${nomeFornecedor} (novo)`,
          substitui: false,
        },
      ];
      let substitui = false;
      if (operacao.precoCentavos != null) {
        const troca = vinculo != null && vinculo.preco > 0 && vinculo.preco !== operacao.precoCentavos;
        substitui ||= troca;
        linhas.push({ rotulo: "Preço no fornecedor", antes: formatarReais(vinculo?.preco ?? null), depois: formatarReais(operacao.precoCentavos), substitui: troca });
      }
      if (operacao.multiplicador && operacao.multiplicador > 1) {
        linhas.push({ rotulo: "Unidades por caixa", antes: vinculo ? String(vinculo.multiplicador) : "vazio", depois: String(operacao.multiplicador), substitui: false });
      }
      if (operacao.prazoEntregaDias != null) {
        const troca = vinculo?.prazoEntregaDias != null && vinculo.prazoEntregaDias !== operacao.prazoEntregaDias;
        substitui ||= troca;
        linhas.push({ rotulo: "Prazo de entrega", antes: formatarDias(vinculo?.prazoEntregaDias ?? null), depois: formatarDias(operacao.prazoEntregaDias), substitui: troca });
      }
      if (operacao.principal && !vinculo?.principal) {
        linhas.push({ rotulo: "Fornecedor principal", antes: "não", depois: "sim", substitui: false });
      }
      return {
        operacao,
        alvoTipo: "PRODUTO",
        alvoId: produto.id,
        titulo: produto.nome,
        antes: vinculo
          ? { vinculoId: vinculo.id, fornecedorId: vinculo.fornecedorId, preco: vinculo.preco, prazoEntregaDias: vinculo.prazoEntregaDias, principal: vinculo.principal }
          : { vinculoId: null },
        depois: { fornecedorId: fornecedor?.id ?? null, fornecedorNome: nomeFornecedor, preco: operacao.precoCentavos ?? null, prazoEntregaDias: operacao.prazoEntregaDias ?? null },
        linhas,
        substitui,
        semMudanca: false,
      };
    }
    case "PRINCIPAL": {
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const vinculos = await db.produtoFornecedor.findMany({
        where: { produtoId: produto.id },
        select: { fornecedorId: true, principal: true, fornecedor: { select: { nome: true } } },
      });
      const atual = vinculos.find((v) => v.principal);
      const novo = vinculos.find((v) => v.fornecedorId === operacao.fornecedorId);
      if (!novo) throw new ErroCadastro("Esse fornecedor não está vinculado ao produto.", 404);
      return {
        operacao,
        alvoTipo: "PRODUTO",
        alvoId: produto.id,
        titulo: produto.nome,
        antes: { principalFornecedorId: atual?.fornecedorId ?? null },
        depois: { principalFornecedorId: operacao.fornecedorId },
        linhas: [{ rotulo: "Fornecedor principal", antes: atual?.fornecedor.nome ?? "vazio", depois: novo.fornecedor.nome, substitui: Boolean(atual && atual.fornecedorId !== operacao.fornecedorId) }],
        substitui: Boolean(atual && atual.fornecedorId !== operacao.fornecedorId),
        semMudanca: atual?.fornecedorId === operacao.fornecedorId,
      };
    }
    case "PRAZO_FORNECEDOR": {
      const fornecedor = await fornecedorDaConta(db, contaId, operacao.fornecedorId);
      const semPrazo = await db.produtoFornecedor.count({
        where: { fornecedorId: fornecedor.id, produto: { userId: contaId }, prazoEntregaDias: null, ...(operacao.produtoIds ? { produtoId: { in: operacao.produtoIds } } : {}) },
      });
      return {
        operacao,
        alvoTipo: "FORNECEDOR",
        alvoId: fornecedor.id,
        titulo: fornecedor.nome,
        antes: { semPrazo },
        depois: { prazoEntregaDias: operacao.dias },
        linhas: [{ rotulo: `Prazo de entrega (${semPrazo} ${semPrazo === 1 ? "produto" : "produtos"})`, antes: "vazio", depois: formatarDias(operacao.dias), substitui: false }],
        substitui: false,
        semMudanca: semPrazo === 0,
      };
    }
    case "CONFIGURACAO": {
      const atual = await db.configuracaoGeral.findUnique({ where: { userId: contaId } });
      const antes: Instantaneo = {};
      const linhas: LinhaPlano[] = [];
      let substitui = false;
      let semMudanca = true;
      for (const [campo, valor] of Object.entries(operacao.campos)) {
        const valorAtual = atual ? (atual as Record<string, unknown>)[campo] ?? null : null;
        antes[campo] = valorAtual;
        const vazio = !atual || VAZIO_CONFIGURACAO[campo]?.(valorAtual);
        const troca = !vazio && valorAtual !== valor;
        if (valorAtual !== valor) semMudanca = false;
        substitui ||= troca && campo !== "regimeTributario";
        linhas.push({
          rotulo: ROTULO_CONFIGURACAO[campo] ?? campo,
          antes: formatarCampoConfiguracao(campo, valorAtual, Boolean(vazio)),
          depois: formatarCampoConfiguracao(campo, valor, false),
          substitui: troca && campo !== "regimeTributario",
        });
      }
      return { operacao, alvoTipo: "CONTA", alvoId: contaId, titulo: "Configuração da loja", antes, depois: { ...operacao.campos }, linhas, substitui, semMudanca };
    }
    case "DESPESA_FIXA": {
      const categoria = categoriaDaDespesa(operacao.descricao);
      return {
        operacao,
        alvoTipo: "RECORRENCIA",
        alvoId: null,
        titulo: "Despesas fixas",
        antes: {},
        depois: { descricao: operacao.descricao, valor: operacao.valorCentavos, categoria },
        linhas: [{ rotulo: `${operacao.descricao} (${categoria})`, antes: "vazio", depois: `${formatarReais(operacao.valorCentavos)} por mês`, substitui: false }],
        substitui: false,
        semMudanca: false,
      };
    }
    case "VINCULO_ANUNCIO": {
      const anuncio = await anuncioDaConta(db, contaId, operacao.anuncioId);
      const produto = await produtoDaConta(db, contaId, operacao.produtoId);
      const atual = anuncio.produtoId ? await db.produto.findUnique({ where: { id: anuncio.produtoId }, select: { nome: true } }) : null;
      const depois = operacao.unidades > 1 ? `${produto.nome} (kit com ${operacao.unidades})` : produto.nome;
      return {
        operacao,
        alvoTipo: "ANUNCIO",
        alvoId: anuncio.id,
        titulo: cortar(anuncio.mlTitle, 80),
        antes: { produtoId: anuncio.produtoId },
        depois: { produtoId: operacao.produtoId, unidades: operacao.unidades },
        linhas: [{ rotulo: "Produto do anúncio", antes: atual?.nome ?? "vazio", depois, substitui: Boolean(anuncio.produtoId) }],
        substitui: Boolean(anuncio.produtoId),
        semMudanca: anuncio.produtoId === operacao.produtoId && operacao.unidades === 1,
      };
    }
    case "PRODUTO_NOVO": {
      const linhas: LinhaPlano[] = [
        { rotulo: "Produto novo", antes: "vazio", depois: `${cortar(operacao.nome, 60)} (SKU ${operacao.sku})`, substitui: false },
      ];
      if (operacao.custoCentavos != null) linhas.push({ rotulo: "Custo por unidade", antes: "vazio", depois: formatarReais(operacao.custoCentavos), substitui: false });
      if (operacao.anuncioId) {
        const anuncio = await anuncioDaConta(db, contaId, operacao.anuncioId);
        linhas.push({ rotulo: "Vínculo com o anúncio", antes: "vazio", depois: cortar(anuncio.mlTitle, 60), substitui: false });
      }
      return { operacao, alvoTipo: "PRODUTO", alvoId: null, titulo: "Cadastro de produto", antes: {}, depois: { nome: operacao.nome, sku: operacao.sku }, linhas, substitui: false, semMudanca: false };
    }
    case "ITEM_NFE_RESOLVIDO":
      return { operacao, alvoTipo: "ITEM_NFE", alvoId: operacao.itemNfeId, titulo: "Nota de compra", antes: {}, depois: { produtoId: operacao.produtoId }, linhas: [], substitui: false, semMudanca: false };
    case "PENDENCIAS_NFE":
      return {
        operacao,
        alvoTipo: "ITEM_NFE",
        alvoId: null,
        titulo: `Itens da nota ${operacao.numeroNfe ?? ""} sem produto`.replace(/\s+/g, " ").trim(),
        antes: {},
        depois: { itens: operacao.itens.length },
        linhas: [
          {
            rotulo: "Itens para eu perguntar depois",
            antes: "vazio",
            depois: `${operacao.itens.length} ${operacao.itens.length === 1 ? "item" : "itens"} da ${operacao.fornecedorNome}`,
            substitui: false,
          },
        ],
        substitui: false,
        semMudanca: operacao.itens.length === 0,
      };
    case "ALIQUOTA_MES": {
      const atual = await db.aliquotaMensal.findUnique({
        where: { userId_competencia: { userId: contaId, competencia: operacao.competencia } },
        select: { aliquota: true, origem: true },
      });
      const formatar = (v: number | null) => (v == null ? "vazio" : `${(v * 100).toFixed(2).replace(".", ",")}%`);
      return {
        operacao,
        alvoTipo: "CONTA",
        alvoId: contaId,
        titulo: `Alíquota de ${operacao.competencia.split("-").reverse().join("/")}`,
        antes: { aliquota: atual?.aliquota ?? null, origem: atual?.origem ?? null },
        depois: { aliquota: operacao.aliquota, origem: "CONTADOR" },
        linhas: [{ rotulo: "Alíquota do contador", antes: formatar(atual?.aliquota ?? null), depois: formatar(operacao.aliquota), substitui: atual != null }],
        substitui: atual != null && atual.aliquota !== operacao.aliquota,
        semMudanca: atual?.aliquota === operacao.aliquota,
      };
    }
    case "PREFERENCIA_LOJA": {
      const atual = await db.preferenciaLoja.findUnique({ where: { contaId_chave: { contaId, chave: operacao.chave } }, select: { valor: true } });
      const descrever = (v: NotaDeCompraDaLoja | null) =>
        !v ? "não informado" : [v.frete && "frete", v.ipi && "IPI", v.st && "ST"].filter(Boolean).join(", ") || "só o produto";
      return {
        operacao,
        alvoTipo: "CONTA",
        alvoId: contaId,
        titulo: "Nota de compra",
        antes: { valor: (atual?.valor as unknown as NotaDeCompraDaLoja | null) ?? null },
        depois: { valor: operacao.valor as unknown as Instantaneo[string] },
        linhas: [
          {
            rotulo: "O que a nota costuma trazer",
            antes: descrever((atual?.valor as unknown as NotaDeCompraDaLoja | null) ?? null),
            depois: descrever(operacao.valor),
            substitui: false,
          },
        ],
        substitui: false,
        semMudanca: iguais(atual?.valor ?? null, operacao.valor),
      };
    }
    case "CONFIRMACAO":
      return { operacao, alvoTipo: "NENHUM", alvoId: null, titulo: operacao.descricao, antes: {}, depois: {}, linhas: [], substitui: false, semMudanca: true };
  }
}

export interface ResultadoAplicacao {
  alvoId: string | null;
  antes: Instantaneo;
  depois: Instantaneo;
  posCommit?: () => Promise<void>;
}

export async function aplicarOperacao(
  contexto: ContextoCadastro,
  operacao: OperacaoAgente,
  opcoes: { db: ClienteTransacao; efeitos: EfeitosCadastro }
): Promise<ResultadoAplicacao> {
  switch (operacao.tipo) {
    case "CUSTO":
      return definirCustoManual(contexto, operacao.produtoId, operacao.custoMedio, opcoes);
    case "PRECO":
      return definirPrecoVenda(contexto, operacao.produtoId, operacao.precoVenda, opcoes);
    case "EAN": {
      if (operacao.seVazio) {
        const produto = await produtoDaConta(opcoes.db, contexto.contaId, operacao.produtoId);
        if (produto.ean != null) return { alvoId: produto.id, antes: { ean: eanParaTexto(produto.ean) }, depois: { ean: eanParaTexto(produto.ean) } };
      }
      return definirEan(contexto, operacao.produtoId, operacao.ean, opcoes);
    }
    case "VINCULO_FORNECEDOR": {
      let fornecedorId = operacao.fornecedorId ?? null;
      let fornecedorCriado = false;
      if (!fornecedorId) {
        if (!operacao.fornecedorNome) throw new ErroCadastro("Informe o fornecedor.");
        const encontrado = await buscarOuCriarFornecedor(contexto, operacao.fornecedorNome, operacao.fornecedorCnpj, opcoes);
        fornecedorId = encontrado.fornecedor.id;
        fornecedorCriado = encontrado.criado;
      }
      const resultado = await vincularFornecedor(
        contexto,
        operacao.produtoId,
        {
          fornecedorId,
          precoCentavos: operacao.precoCentavos ?? null,
          multiplicador: operacao.multiplicador,
          prazoEntregaDias: operacao.prazoEntregaDias ?? undefined,
          codigoNoFornecedor: operacao.codigoNoFornecedor ?? undefined,
          principal: operacao.principal,
        },
        opcoes
      );
      return { ...resultado, depois: { ...resultado.depois, fornecedorCriado } };
    }
    case "PRINCIPAL":
      return definirPrincipal(contexto, operacao.produtoId, operacao.fornecedorId, opcoes);
    case "PRAZO_FORNECEDOR":
      return definirPrazo(
        contexto,
        operacao.fornecedorId,
        operacao.dias,
        operacao.produtoIds ? { produtoIds: operacao.produtoIds } : { todosSemPrazo: true },
        opcoes
      );
    case "CONFIGURACAO": {
      const campos = operacao.campos;
      const antes: Instantaneo = {};
      const depois: Instantaneo = {};
      const juntar = (r: { antes: Instantaneo; depois: Instantaneo }) => {
        Object.assign(antes, r.antes);
        Object.assign(depois, r.depois);
      };
      if (campos.aliquotaImposto !== undefined) juntar(await definirImpostos(contexto, { aliquota: campos.aliquotaImposto, regime: campos.regimeTributario }, opcoes));
      if (campos.avgDeliveryDaysPadrao !== undefined) juntar(await definirPrazoPadrao(contexto, campos.avgDeliveryDaysPadrao, opcoes));
      if (campos.metaFaturamentoMensal !== undefined) juntar(await definirMetaMensal(contexto, campos.metaFaturamentoMensal, opcoes));
      return { alvoId: contexto.contaId, antes, depois };
    }
    case "DESPESA_FIXA":
      return criarDespesaFixa(contexto, { descricao: operacao.descricao, valorCentavos: operacao.valorCentavos, diaVencimento: operacao.diaVencimento }, opcoes);
    case "VINCULO_ANUNCIO": {
      exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
      const anuncio = await anuncioDaConta(opcoes.db, contexto.contaId, operacao.anuncioId);
      await produtoDaConta(opcoes.db, contexto.contaId, operacao.produtoId);
      opcoes.efeitos.pendencias = true;
      return {
        alvoId: anuncio.id,
        antes: { produtoId: anuncio.produtoId },
        depois: { produtoId: operacao.produtoId, unidades: operacao.unidades },
        posCommit: async () => {
          const resultado = await definirVinculoAnuncio({
            contaId: contexto.contaId,
            anuncioId: anuncio.id,
            produtoId: operacao.produtoId,
            unidadesPorVenda: operacao.unidades,
          });
          await prisma.alteracaoAgente.updateMany({
            where: { contaId: contexto.contaId, alvoTipo: "ANUNCIO", alvoId: anuncio.id, status: "APLICADA", desfeitaEm: null },
            data: { depois: { produtoId: resultado.produtoVinculadoId, unidades: operacao.unidades } },
          });
        },
      };
    }
    case "PRODUTO_NOVO": {
      const criado = await criarProdutoSimples(
        contexto,
        { nome: operacao.nome, sku: operacao.sku, custoCentavos: operacao.custoCentavos ?? null, ean: operacao.ean ?? null },
        opcoes
      );
      if (operacao.fornecedorId) {
        await vincularFornecedor(
          contexto,
          criado.alvoId,
          {
            fornecedorId: operacao.fornecedorId,
            precoCentavos: operacao.custoCentavos ?? null,
            multiplicador: operacao.multiplicador ?? 1,
            codigoNoFornecedor: operacao.codigoNoFornecedor ?? undefined,
            principal: true,
          },
          opcoes
        );
      }
      if (operacao.itemNfeId) {
        await opcoes.db.itemNfePendente.updateMany({
          where: { id: operacao.itemNfeId, contaId: contexto.contaId, resolvidoEm: null },
          data: { resolvidoEm: new Date(), produtoId: criado.alvoId },
        });
      }
      const anuncioId = operacao.anuncioId;
      return {
        alvoId: criado.alvoId,
        antes: { anuncioId: anuncioId ?? null },
        depois: { ...criado.depois, anuncioId: anuncioId ?? null },
        posCommit: anuncioId
          ? async () => {
              await definirVinculoAnuncio({ contaId: contexto.contaId, anuncioId, produtoId: criado.alvoId });
            }
          : undefined,
      };
    }
    case "ITEM_NFE_RESOLVIDO": {
      await opcoes.db.itemNfePendente.updateMany({
        where: { id: operacao.itemNfeId, contaId: contexto.contaId, resolvidoEm: null },
        data: { resolvidoEm: new Date(), produtoId: operacao.produtoId },
      });
      return { alvoId: operacao.itemNfeId, antes: { resolvidoEm: null }, depois: { produtoId: operacao.produtoId } };
    }
    case "PENDENCIAS_NFE": {
      let fornecedorId = operacao.fornecedorId ?? null;
      if (!fornecedorId) {
        const encontrado = await buscarOuCriarFornecedor(contexto, operacao.fornecedorNome, operacao.fornecedorCnpj, opcoes);
        fornecedorId = encontrado.fornecedor.id;
      }
      const ids: string[] = [];
      for (const item of operacao.itens) {
        const criado = await opcoes.db.itemNfePendente.create({
          data: {
            contaId: contexto.contaId,
            fornecedorId,
            chaveNfe: operacao.chaveNfe ?? null,
            numeroNfe: operacao.numeroNfe ?? null,
            descricao: item.descricao.slice(0, 300),
            codigoNoFornecedor: item.codigo,
            ean: item.ean,
            unidade: item.unidade,
            quantidade: item.quantidade,
            multiplicador: item.multiplicador,
            custoUnitarioCentavos: item.custoUnitarioCentavos,
            criadoPor: contexto.userId,
          },
          select: { id: true },
        });
        ids.push(criado.id);
      }
      opcoes.efeitos.pendencias = true;
      return { alvoId: fornecedorId, antes: {}, depois: { itens: ids, fornecedorId } };
    }
    case "ALIQUOTA_MES": {
      exigirPermissao(contexto.papel, "FINANCEIRO_EDITAR");
      const anterior = await opcoes.db.aliquotaMensal.findUnique({
        where: { userId_competencia: { userId: contexto.contaId, competencia: operacao.competencia } },
      });
      await opcoes.db.aliquotaMensal.upsert({
        where: { userId_competencia: { userId: contexto.contaId, competencia: operacao.competencia } },
        create: { userId: contexto.contaId, competencia: operacao.competencia, aliquota: operacao.aliquota, origem: "CONTADOR", observacao: "Informada ao Kubo" },
        update: { aliquota: operacao.aliquota, origem: "CONTADOR" },
      });
      return {
        alvoId: contexto.contaId,
        antes: { aliquota: anterior?.aliquota ?? null, origem: anterior?.origem ?? null },
        depois: { aliquota: operacao.aliquota, origem: "CONTADOR" },
        posCommit: () => invalidarCacheFinanceiro(contexto.contaId),
      };
    }
    case "PREFERENCIA_LOJA": {
      const anterior = await opcoes.db.preferenciaLoja.findUnique({ where: { contaId_chave: { contaId: contexto.contaId, chave: operacao.chave } } });
      await opcoes.db.preferenciaLoja.upsert({
        where: { contaId_chave: { contaId: contexto.contaId, chave: operacao.chave } },
        create: { contaId: contexto.contaId, chave: operacao.chave, valor: operacao.valor as unknown as Prisma.InputJsonValue },
        update: { valor: operacao.valor as unknown as Prisma.InputJsonValue },
      });
      return {
        alvoId: contexto.contaId,
        antes: { valor: (anterior?.valor as unknown as Instantaneo[string]) ?? null },
        depois: { valor: operacao.valor as unknown as Instantaneo[string] },
      };
    }
    case "CONFIRMACAO":
      return { alvoId: null, antes: {}, depois: {} };
  }
}

export interface AlteracaoParaDesfazer {
  operacao: OperacaoAgente;
  alvoId: string | null;
  antes: Instantaneo;
  depois: Instantaneo;
}

function iguais(a: unknown, b: unknown): boolean {
  return JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
}

export async function mudouDepois(contaId: string, alteracao: AlteracaoParaDesfazer, db: ClienteTransacao = prisma): Promise<boolean> {
  const { operacao, depois } = alteracao;
  switch (operacao.tipo) {
    case "CUSTO": {
      const produto = await db.produto.findFirst({ where: { id: operacao.produtoId, userId: contaId }, select: { custoMedio: true } });
      return !produto || produto.custoMedio !== depois.custoMedio;
    }
    case "PRECO": {
      const produto = await db.produto.findFirst({ where: { id: operacao.produtoId, userId: contaId }, select: { precoVenda: true } });
      return !produto || produto.precoVenda !== depois.precoVenda;
    }
    case "EAN": {
      const produto = await db.produto.findFirst({ where: { id: operacao.produtoId, userId: contaId }, select: { ean: true } });
      return !produto || eanParaTexto(produto.ean) !== depois.ean;
    }
    case "VINCULO_FORNECEDOR": {
      const vinculo = depois.vinculoId ? await db.produtoFornecedor.findUnique({ where: { id: Number(depois.vinculoId) } }) : null;
      return !vinculo || vinculo.preco !== depois.preco || vinculo.prazoEntregaDias !== depois.prazoEntregaDias;
    }
    case "PRINCIPAL": {
      const principal = await db.produtoFornecedor.findFirst({ where: { produtoId: operacao.produtoId, principal: true }, select: { fornecedorId: true } });
      return principal?.fornecedorId !== depois.principalFornecedorId;
    }
    case "PRAZO_FORNECEDOR": {
      const esperado = (depois as InstantaneoPrazos).vinculos ?? [];
      const atuais = await db.produtoFornecedor.findMany({ where: { id: { in: esperado.map((v) => v.id) } }, select: { id: true, prazoEntregaDias: true } });
      return esperado.some((v) => atuais.find((a) => a.id === v.id)?.prazoEntregaDias !== v.prazoEntregaDias);
    }
    case "CONFIGURACAO": {
      const atual = await db.configuracaoGeral.findUnique({ where: { userId: contaId } });
      return Object.entries(depois).some(([campo, valor]) => !iguais(atual ? (atual as Record<string, unknown>)[campo] : null, valor));
    }
    case "DESPESA_FIXA": {
      const recorrencia = await db.recorrenciaFinanceira.findFirst({ where: { id: alteracao.alvoId ?? "", userId: contaId }, select: { id: true } });
      return !recorrencia;
    }
    case "VINCULO_ANUNCIO": {
      const anuncio = await db.produtoMercadoLivre.findFirst({ where: { id: operacao.anuncioId, mercadoLivreAccount: { userId: contaId } }, select: { produtoId: true } });
      return !anuncio || anuncio.produtoId !== depois.produtoId;
    }
    case "PRODUTO_NOVO": {
      const produto = await db.produto.findFirst({ where: { id: alteracao.alvoId ?? "", userId: contaId }, select: { id: true } });
      return !produto;
    }
    case "ALIQUOTA_MES": {
      const atual = await db.aliquotaMensal.findUnique({
        where: { userId_competencia: { userId: contaId, competencia: operacao.competencia } },
        select: { aliquota: true },
      });
      return !atual || atual.aliquota !== depois.aliquota;
    }
    case "PREFERENCIA_LOJA": {
      const atual = await db.preferenciaLoja.findUnique({ where: { contaId_chave: { contaId, chave: operacao.chave } }, select: { valor: true } });
      return !iguais(atual?.valor ?? null, depois.valor);
    }
    default:
      return false;
  }
}

export async function desfazerOperacao(
  contexto: ContextoCadastro,
  alteracao: AlteracaoParaDesfazer,
  opcoes: { db: ClienteTransacao; efeitos: EfeitosCadastro }
): Promise<{ posCommit?: () => Promise<void> }> {
  const { operacao, antes, depois } = alteracao;
  switch (operacao.tipo) {
    case "CUSTO":
      await restaurarCusto(contexto, operacao.produtoId, antes as InstantaneoCusto, opcoes);
      return {};
    case "PRECO":
      await definirPrecoVenda(contexto, operacao.produtoId, (antes.precoVenda as number | null) ?? null, {
        ...opcoes,
        origemPreco: (antes.precoOrigem as "BLING" | "MANUAL" | "ML" | null) ?? null,
      });
      return {};
    case "EAN":
      if (antes.ean !== depois.ean) await definirEan(contexto, operacao.produtoId, (antes.ean as string | null) ?? null, opcoes);
      return {};
    case "VINCULO_FORNECEDOR": {
      const vinculoAntes = antes as InstantaneoVinculo;
      if (!vinculoAntes.vinculoId) {
        await desvincularFornecedor(contexto, Number(depois.vinculoId), { ...opcoes, principalParaRestaurar: vinculoAntes.principalAnteriorId });
      } else {
        await restaurarVinculoFornecedor(contexto, operacao.produtoId, vinculoAntes, opcoes);
      }
      return {};
    }
    case "PRINCIPAL":
      if (antes.principalFornecedorId) await definirPrincipal(contexto, operacao.produtoId, String(antes.principalFornecedorId), opcoes);
      return {};
    case "PRAZO_FORNECEDOR":
      await restaurarPrazos(contexto, antes as InstantaneoPrazos, opcoes);
      return {};
    case "CONFIGURACAO":
      await restaurarConfiguracao(contexto, antes, opcoes);
      return {};
    case "DESPESA_FIXA":
      if (alteracao.alvoId) await encerrarDespesaFixa(contexto, alteracao.alvoId, opcoes);
      return {};
    case "VINCULO_ANUNCIO":
      exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
      opcoes.efeitos.pendencias = true;
      return {
        posCommit: async () => {
          await definirVinculoAnuncio({ contaId: contexto.contaId, anuncioId: operacao.anuncioId, produtoId: (antes.produtoId as string | null) ?? null });
        },
      };
    case "PRODUTO_NOVO":
      exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
      if (operacao.itemNfeId) {
        await opcoes.db.itemNfePendente.updateMany({
          where: { id: operacao.itemNfeId, contaId: contexto.contaId },
          data: { resolvidoEm: null, produtoId: null },
        });
      }
      return {
        posCommit: async () => {
          if (operacao.anuncioId) await definirVinculoAnuncio({ contaId: contexto.contaId, anuncioId: operacao.anuncioId, produtoId: null });
          if (alteracao.alvoId) await excluirProdutoCriadoSemUso(contexto, alteracao.alvoId);
        },
      };
    case "ITEM_NFE_RESOLVIDO":
      await opcoes.db.itemNfePendente.updateMany({ where: { id: operacao.itemNfeId, contaId: contexto.contaId }, data: { resolvidoEm: null, produtoId: null } });
      return {};
    case "PENDENCIAS_NFE": {
      const ids = Array.isArray(depois.itens) ? (depois.itens as string[]) : [];
      await opcoes.db.itemNfePendente.deleteMany({ where: { id: { in: ids }, contaId: contexto.contaId, resolvidoEm: null } });
      opcoes.efeitos.pendencias = true;
      return {};
    }
    case "ALIQUOTA_MES": {
      const anterior = antes as { aliquota?: number | null; origem?: "CONTADOR" | "CALCULADA" | null };
      const chave = { userId_competencia: { userId: contexto.contaId, competencia: operacao.competencia } };
      if (anterior.aliquota == null) await opcoes.db.aliquotaMensal.deleteMany({ where: { userId: contexto.contaId, competencia: operacao.competencia } });
      else await opcoes.db.aliquotaMensal.update({ where: chave, data: { aliquota: anterior.aliquota, origem: anterior.origem ?? "CONTADOR" } });
      return { posCommit: () => invalidarCacheFinanceiro(contexto.contaId) };
    }
    case "PREFERENCIA_LOJA": {
      const anterior = (antes as { valor?: unknown }).valor;
      if (anterior == null) await opcoes.db.preferenciaLoja.deleteMany({ where: { contaId: contexto.contaId, chave: operacao.chave } });
      else
        await opcoes.db.preferenciaLoja.update({
          where: { contaId_chave: { contaId: contexto.contaId, chave: operacao.chave } },
          data: { valor: anterior as Prisma.InputJsonValue },
        });
      return {};
    }
    case "CONFIRMACAO":
      return {};
  }
}
