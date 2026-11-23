import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { exigirPermissao } from "@/lib/permissoes";
import { prisma } from "@/lib/prisma";
import { buscarFornecedoresParecidos, cnpjSomenteDigitos, NOTA_MAXIMA_FORNECEDOR_PARECIDO } from "@/modules/cadastro/fornecedores";
import { formatarReais } from "./formato";
import { montarFila } from "./fila";
import {
  type CasamentoItem,
  type ItemNfe,
  MAXIMO_ARQUIVOS,
  NfeInvalidaError,
  type NotaFiscalCompra,
  TAMANHO_MAXIMO_XML,
  casarItens,
  lerNfe,
  temCustosAlemDoProduto,
} from "./nfe";
import { type ItemPlano, type OperacaoAgente, planejarOperacao } from "./operacoes";
import {
  ErroAgente,
  type RespostaAgente,
  abrirSessao,
  cartaoDeItens,
  chavesJaFeitas,
  registrar,
  respostaBase,
  sessaoDoUsuario,
} from "./sessao";
import type { ContextoAgente } from "./tipos";

const MAXIMO_LINHAS_DE_COMPOSICAO = 8;

export function textoDaComposicao(item: ItemNfe): string {
  const c = item.composicao;
  const unidades = item.quantidade * item.multiplicador;
  const partes = [`${formatarReais(c.produtos)} de produto`];
  if (c.frete) partes.push(`${formatarReais(c.frete)} de frete`);
  if (c.seguro) partes.push(`${formatarReais(c.seguro)} de seguro`);
  if (c.outras) partes.push(`${formatarReais(c.outras)} de outras despesas`);
  if (c.ipi) partes.push(`${formatarReais(c.ipi)} de IPI`);
  if (c.icmsSt) partes.push(`${formatarReais(c.icmsSt)} de ICMS ST`);
  const desconto = c.desconto ? `, menos ${formatarReais(c.desconto)} de desconto` : "";
  return `${item.descricao}: ${partes.join(" + ")}${desconto}, em ${unidades} ${unidades === 1 ? "unidade" : "unidades"}: ${formatarReais(
    item.custoUnitarioCentavos
  )} cada.`;
}

export interface ArquivoXml {
  nome: string;
  conteudo: string;
  tamanho: number;
}

async function fornecedorDaNota(contaId: string, nota: NotaFiscalCompra): Promise<{ id: string; nome: string } | null> {
  if (nota.emitente.cnpj) {
    const comCnpj = await prisma.fornecedor.findMany({ where: { userId: contaId, cnpj: { not: null } }, select: { id: true, nome: true, cnpj: true } });
    const achado = comCnpj.find((f) => cnpjSomenteDigitos(f.cnpj) === nota.emitente.cnpj);
    if (achado) return { id: achado.id, nome: achado.nome };
  }
  const [parecido] = await buscarFornecedoresParecidos(contaId, nota.emitente.nome, 1);
  return parecido && parecido.nota <= NOTA_MAXIMA_FORNECEDOR_PARECIDO ? { id: parecido.id, nome: parecido.nome } : null;
}

function operacoesDaNota(nota: NotaFiscalCompra, fornecedor: { id: string; nome: string } | null, casamentos: CasamentoItem[]) {
  const porProduto = new Map<string, OperacaoAgente[]>();
  for (const casamento of casamentos) {
    if (!casamento.produto) continue;
    const { item, produto } = casamento;
    const operacoes: OperacaoAgente[] = [
      { tipo: "CUSTO", produtoId: produto.id, custoMedio: item.custoUnitarioCentavos },
      {
        tipo: "VINCULO_FORNECEDOR",
        produtoId: produto.id,
        fornecedorId: fornecedor?.id ?? null,
        fornecedorNome: fornecedor ? null : nota.emitente.nome,
        fornecedorCnpj: fornecedor ? null : nota.emitente.cnpj,
        precoCentavos: item.custoUnitarioCentavos,
        multiplicador: item.multiplicador,
        codigoNoFornecedor: item.codigo,
      },
    ];
    if (item.ean) operacoes.push({ tipo: "EAN", produtoId: produto.id, ean: item.ean, seVazio: true });
    porProduto.set(produto.id, operacoes);
  }
  const semPar = casamentos.filter((c) => !c.produto);
  const pendencias: OperacaoAgente[] =
    semPar.length > 0
      ? [
          {
            tipo: "PENDENCIAS_NFE",
            fornecedorId: fornecedor?.id ?? null,
            fornecedorNome: fornecedor?.nome ?? nota.emitente.nome,
            fornecedorCnpj: nota.emitente.cnpj,
            chaveNfe: nota.chave,
            numeroNfe: nota.numero,
            itens: semPar.map(({ item }) => ({
              descricao: item.descricao,
              codigo: item.codigo,
              ean: item.ean,
              unidade: item.unidade,
              quantidade: item.quantidade,
              multiplicador: item.multiplicador,
              custoUnitarioCentavos: item.custoUnitarioCentavos,
            })),
          },
        ]
      : [];
  return { porProduto, pendencias };
}

async function avisosDosCustos(contaId: string, casamentos: CasamentoItem[]): Promise<string[]> {
  const ids = casamentos.flatMap((c) => (c.produto ? [c.produto.id] : []));
  if (ids.length === 0) return [];
  const produtos = await prisma.produto.findMany({ where: { id: { in: ids }, userId: contaId }, select: { id: true, nome: true, precoVenda: true, custoMedio: true } });
  const avisos: string[] = [];
  for (const casamento of casamentos) {
    const produto = produtos.find((p) => p.id === casamento.produto?.id);
    if (!produto) continue;
    const custo = casamento.item.custoUnitarioCentavos;
    if (produto.precoVenda && custo > produto.precoVenda) {
      avisos.push(`${produto.nome}: o custo da nota (${formatarReais(custo)}) é maior que o preço de venda (${formatarReais(produto.precoVenda)}).`);
    } else if (produto.custoMedio && (custo > produto.custoMedio * 10 || custo * 10 < produto.custoMedio)) {
      avisos.push(`${produto.nome}: o custo da nota (${formatarReais(custo)}) é muito diferente do custo de hoje (${formatarReais(produto.custoMedio)}).`);
    }
  }
  return avisos.slice(0, 6);
}

export async function processarNotasDeCompra(
  contexto: ContextoAgente,
  entrada: { sessaoId: string | null; arquivos: ArquivoXml[] }
): Promise<RespostaAgente> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  exigirPermissao(contexto.papel, "VER_CUSTO");
  if (entrada.arquivos.length === 0) throw new ErroAgente("Envie pelo menos um XML de NF-e.", 400, "NFE");
  if (entrada.arquivos.length > MAXIMO_ARQUIVOS) throw new ErroAgente(`Envie até ${MAXIMO_ARQUIVOS} notas por vez.`, 400, "NFE");
  if (entrada.arquivos.some((a) => a.tamanho > TAMANHO_MAXIMO_XML)) throw new ErroAgente("Cada XML pode ter até 2 MB.", 400, "NFE");

  const sessaoId = entrada.sessaoId ?? (await abrirSessao(contexto, "BOTAO_TELA")).sessaoId;
  const sessao = await sessaoDoUsuario(contexto, sessaoId);
  const resposta = respostaBase(sessao.id);

  const recusadas: string[] = [];
  const planos: ItemPlano[] = [];
  let totalItens = 0;
  let casados = 0;
  const avisos: string[] = [];
  const chaves: string[] = [];
  const composicoes: string[] = [];

  for (const arquivo of entrada.arquivos) {
    let nota: NotaFiscalCompra;
    try {
      nota = lerNfe(arquivo.conteudo);
    } catch (error) {
      recusadas.push(`${arquivo.nome}: ${error instanceof NfeInvalidaError ? error.message : "não consegui ler o arquivo."}`);
      continue;
    }
    chaves.push(nota.chave ?? arquivo.nome);
    const fornecedor = await fornecedorDaNota(contexto.contaId, nota);
    const casamentos = await casarItens(contexto.contaId, nota, fornecedor?.id ?? null);
    totalItens += casamentos.length;
    casados += casamentos.filter((c) => c.produto).length;
    for (const { item } of casamentos) if (temCustosAlemDoProduto(item.composicao)) composicoes.push(textoDaComposicao(item));
    avisos.push(...(await avisosDosCustos(contexto.contaId, casamentos)));
    const { porProduto, pendencias } = operacoesDaNota(nota, fornecedor, casamentos);
    for (const operacao of [...[...porProduto.values()].flat(), ...pendencias]) {
      const plano = await planejarOperacao(contexto.contaId, operacao);
      if (!plano.semMudanca) planos.push(plano);
    }
  }

  const resumo =
    totalItens === 0
      ? "Não consegui ler nenhuma nota."
      : `Achei ${totalItens} ${totalItens === 1 ? "item" : "itens"}. ${casados} ${casados === 1 ? "casou" : "casaram"} com seus produtos.${
          totalItens > casados ? ` Os outros ${totalItens - casados} eu pergunto depois, um por um.` : ""
        }`;
  const linhasDeComposicao =
    composicoes.length > 0
      ? [
          "O custo de cada unidade leva o que a nota cobrou além do produto:",
          ...composicoes.slice(0, MAXIMO_LINHAS_DE_COMPOSICAO),
          ...(composicoes.length > MAXIMO_LINHAS_DE_COMPOSICAO ? [`E mais ${composicoes.length - MAXIMO_LINHAS_DE_COMPOSICAO} itens do mesmo jeito.`] : []),
        ]
      : [];
  const falas = [resumo, ...linhasDeComposicao, ...recusadas.map((r) => `Não usei ${r}`)].join("\n");
  resposta.mensagens.push(
    await registrar(sessao.id, { autor: "CLIENTE", tipo: "TEXTO", conteudo: `Enviei ${entrada.arquivos.length} ${entrada.arquivos.length === 1 ? "nota" : "notas"} de compra.`, canal: "FORMULARIO" })
  );
  resposta.mensagens.push(await registrar(sessao.id, { autor: "AGENTE", tipo: "TEXTO", conteudo: falas }));

  const fila = await montarFila(contexto, new Date(), { jaFeitas: await chavesJaFeitas(sessao.id) });
  const numeros = { percentual: fila.percentual, pendentes: fila.total, criticas: fila.criticas };
  if (planos.length === 0) return { ...resposta, ...numeros };

  const propostaId = randomUUID();
  const perguntaChave = `nfe:${chaves[0] ?? propostaId}`;
  const criadas: Array<{ alteracaoId: string; plano: ItemPlano }> = [];
  for (const plano of planos) {
    const criada = await prisma.alteracaoAgente.create({
      data: {
        sessaoId: sessao.id,
        contaId: contexto.contaId,
        userId: contexto.userId,
        propostaId,
        perguntaChave,
        tipoPergunta: "nfe",
        operacao: plano.operacao as unknown as Prisma.InputJsonValue,
        campos: { notas: chaves } as Prisma.InputJsonValue,
        alvoTipo: plano.alvoTipo,
        alvoId: plano.alvoId,
        antes: plano.antes as Prisma.InputJsonValue,
        depois: plano.depois as Prisma.InputJsonValue,
        substitui: false,
        avisos: avisos as Prisma.InputJsonValue,
        interpretadoPor: "REGRA",
        confianca: 1,
      },
    });
    criadas.push({ alteracaoId: criada.id, plano });
  }
  const agrupados = new Map<string, { alteracaoId: string; plano: ItemPlano }>();
  for (const item of criadas) {
    const chave = `${item.plano.alvoTipo}:${item.plano.alvoId ?? item.alteracaoId}`;
    const existente = agrupados.get(chave);
    if (existente) {
      existente.plano = { ...existente.plano, linhas: [...existente.plano.linhas, ...item.plano.linhas] };
    } else {
      agrupados.set(chave, { alteracaoId: item.alteracaoId, plano: { ...item.plano } });
    }
  }
  const cartao = cartaoDeItens(propostaId, perguntaChave, [...agrupados.values()], { avisos, divergencias: [], interpretadoPor: "REGRA" });
  resposta.mensagens.push(await registrar(sessao.id, { autor: "AGENTE", tipo: "CONFIRMACAO", conteudo: "Vou salvar:", dados: cartao, perguntaChave }));
  return { ...resposta, ...numeros, cartao };
}
