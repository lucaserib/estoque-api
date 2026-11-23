import type { CustoOrigem, PrecoOrigem, Prisma } from "@prisma/client";
import { exigirPermissao } from "@/lib/permissoes";
import { gtinValido, somenteDigitos } from "@/lib/gtin";
import { normalizeSku } from "@/lib/sku";
import type { ClienteTransacao } from "@/lib/prisma";
import {
  type ContextoCadastro,
  ErroCadastro,
  type OpcoesCadastro,
  type ResultadoCadastro,
  centavosValidos,
  executarCadastro,
} from "./contexto";

export interface InstantaneoCusto {
  custoMedio: number | null;
  custoOrigem: CustoOrigem | null;
  custoAtualizadoEm: string | null;
  [campo: string]: unknown;
}

export interface InstantaneoPreco {
  precoVenda: number | null;
  precoOrigem: PrecoOrigem | null;
  [campo: string]: unknown;
}

export interface InstantaneoEan {
  ean: string | null;
  [campo: string]: unknown;
}

export interface InstantaneoCustosExtras {
  custoFreteManual?: number | null;
  custoEmbalagem?: number | null;
  [campo: string]: unknown;
}

export interface InstantaneoEstoqueSeguranca {
  safetyStock: number | null;
  [campo: string]: unknown;
}

export interface DadosCustoManual {
  custoMedio: number;
  custoOrigem: CustoOrigem;
  custoAtualizadoEm: Date;
}

export function dadosDeCustoManual(centavos: number, origem: "MANUAL" | "PLANILHA" = "MANUAL", agora = new Date()): DadosCustoManual {
  return { custoMedio: centavosValidos(centavos, "Custo"), custoOrigem: origem, custoAtualizadoEm: agora };
}

async function produtoDaConta<S extends Prisma.ProdutoSelect>(
  db: ClienteTransacao,
  contaId: string,
  produtoId: string,
  select: S
): Promise<Prisma.ProdutoGetPayload<{ select: S }>> {
  const produto = await db.produto.findFirst({ where: { id: produtoId, userId: contaId }, select });
  if (!produto) throw new ErroCadastro("Produto não encontrado.", 404);
  return produto as Prisma.ProdutoGetPayload<{ select: S }>;
}

function instantaneoCusto(produto: { custoMedio: number | null; custoOrigem: CustoOrigem | null; custoAtualizadoEm: Date | null }): InstantaneoCusto {
  return {
    custoMedio: produto.custoMedio,
    custoOrigem: produto.custoOrigem,
    custoAtualizadoEm: produto.custoAtualizadoEm ? produto.custoAtualizadoEm.toISOString() : null,
  };
}

export function eanParaTexto(ean: bigint | null | undefined): string | null {
  return ean == null ? null : ean.toString();
}

export async function definirCustoManual(
  contexto: ContextoCadastro,
  produtoId: string,
  centavos: number,
  opcoes?: OpcoesCadastro & { origemCusto?: "MANUAL" | "PLANILHA" }
): Promise<ResultadoCadastro<InstantaneoCusto>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  exigirPermissao(contexto.papel, "VER_CUSTO");
  const dados = dadosDeCustoManual(centavos, opcoes?.origemCusto ?? "MANUAL");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, {
      id: true,
      isKit: true,
      custoMedio: true,
      custoOrigem: true,
      custoAtualizadoEm: true,
    });
    if (produto.isKit) throw new ErroCadastro("O custo do kit vem da soma dos componentes. Defina o custo de cada componente.");
    const atualizado = await db.produto.update({
      where: { id: produtoId },
      data: dados,
      select: { custoMedio: true, custoOrigem: true, custoAtualizadoEm: true },
    });
    efeitos.produtosComCusto.add(produtoId);
    return { alvoId: produtoId, antes: instantaneoCusto(produto), depois: instantaneoCusto(atualizado) };
  });
}

export async function restaurarCusto(
  contexto: ContextoCadastro,
  produtoId: string,
  instantaneo: InstantaneoCusto,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoCusto>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  exigirPermissao(contexto.papel, "VER_CUSTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, {
      custoMedio: true,
      custoOrigem: true,
      custoAtualizadoEm: true,
    });
    const atualizado = await db.produto.update({
      where: { id: produtoId },
      data: {
        custoMedio: instantaneo.custoMedio,
        custoOrigem: instantaneo.custoOrigem,
        custoAtualizadoEm: instantaneo.custoAtualizadoEm ? new Date(instantaneo.custoAtualizadoEm) : null,
      },
      select: { custoMedio: true, custoOrigem: true, custoAtualizadoEm: true },
    });
    efeitos.produtosComCusto.add(produtoId);
    return { alvoId: produtoId, antes: instantaneoCusto(produto), depois: instantaneoCusto(atualizado) };
  });
}

export async function definirPrecoVenda(
  contexto: ContextoCadastro,
  produtoId: string,
  centavos: number | null,
  opcoes?: OpcoesCadastro & { origemPreco?: PrecoOrigem | null }
): Promise<ResultadoCadastro<InstantaneoPreco>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const preco = centavos === null ? null : centavosValidos(centavos, "Preço de venda");
  if (preco === 0) throw new ErroCadastro("O preço de venda precisa ser maior que zero.", 400, "Preço de venda");
  const origem = opcoes && "origemPreco" in opcoes ? opcoes.origemPreco ?? null : preco === null ? null : "MANUAL";
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, { precoVenda: true, precoOrigem: true });
    const atualizado = await db.produto.update({
      where: { id: produtoId },
      data: { precoVenda: preco, precoOrigem: origem },
      select: { precoVenda: true, precoOrigem: true },
    });
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { ...produto }, depois: { ...atualizado } };
  });
}

export function eanValidoOuErro(valor: string): bigint {
  const digitos = somenteDigitos(valor);
  if (!gtinValido(digitos)) {
    throw new ErroCadastro("Esse código de barras não é válido. Confira os números (8, 12, 13 ou 14 dígitos).", 400, "EAN");
  }
  return BigInt(digitos);
}

export async function definirEan(
  contexto: ContextoCadastro,
  produtoId: string,
  valor: string | null,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoEan>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const ean = valor === null ? null : eanValidoOuErro(valor);
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, { ean: true });
    if (ean !== null) {
      const outro = await db.produto.findFirst({
        where: { userId: contexto.contaId, ean, NOT: { id: produtoId } },
        select: { nome: true, sku: true },
      });
      if (outro) throw new ErroCadastro(`Esse código de barras já está no produto ${outro.nome} (${outro.sku}).`, 409, "EAN");
    }
    const atualizado = await db.produto.update({ where: { id: produtoId }, data: { ean }, select: { ean: true } });
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { ean: eanParaTexto(produto.ean) }, depois: { ean: eanParaTexto(atualizado.ean) } };
  });
}

export async function definirCustosFreteEmbalagem(
  contexto: ContextoCadastro,
  produtoId: string,
  valores: { custoFreteManual?: number | null; custoEmbalagem?: number | null },
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoCustosExtras>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const dados: { custoFreteManual?: number | null; custoEmbalagem?: number | null } = {};
  if (valores.custoFreteManual !== undefined) {
    dados.custoFreteManual = valores.custoFreteManual === null ? null : centavosValidos(valores.custoFreteManual, "custoFreteManual");
  }
  if (valores.custoEmbalagem !== undefined) {
    dados.custoEmbalagem = valores.custoEmbalagem === null ? null : centavosValidos(valores.custoEmbalagem, "custoEmbalagem");
  }
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, { custoFreteManual: true, custoEmbalagem: true });
    const atualizado = await db.produto.update({
      where: { id: produtoId },
      data: dados,
      select: { id: true, custoFreteManual: true, custoEmbalagem: true },
    });
    efeitos.financeiro = true;
    const campos = Object.keys(dados) as Array<keyof typeof dados>;
    return {
      alvoId: produtoId,
      antes: Object.fromEntries(campos.map((c) => [c, produto[c]])),
      depois: Object.fromEntries(campos.map((c) => [c, atualizado[c]])),
    };
  });
}

export async function definirCustoEmbalagem(
  contexto: ContextoCadastro,
  produtoId: string,
  centavos: number | null,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoCustosExtras>> {
  return definirCustosFreteEmbalagem(contexto, produtoId, { custoEmbalagem: centavos }, opcoes);
}

export interface DadosProdutoSimples {
  nome: string;
  sku: string;
  custoCentavos?: number | null;
  precoCentavos?: number | null;
  ean?: string | null;
  detalhes?: {
    descricao?: string | null;
    marca?: string | null;
    categoria?: string | null;
    pesoGramas?: number | null;
    alturaCm?: number | null;
    larguraCm?: number | null;
    comprimentoCm?: number | null;
  };
}

export async function criarProdutoSimples(
  contexto: ContextoCadastro,
  dados: DadosProdutoSimples,
  opcoes?: OpcoesCadastro & { eanSemValidar?: bigint | null }
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const nome = dados.nome?.trim();
  const sku = dados.sku ? normalizeSku(dados.sku) : "";
  if (!nome || !sku) throw new ErroCadastro("Nome e SKU são obrigatórios");
  if (nome.length > 200 || sku.length > 80) throw new ErroCadastro("Nome ou SKU grande demais.");
  if (dados.custoCentavos != null) exigirPermissao(contexto.papel, "VER_CUSTO");
  const custo = dados.custoCentavos != null ? dadosDeCustoManual(dados.custoCentavos) : null;
  const preco = dados.precoCentavos != null ? centavosValidos(dados.precoCentavos, "Preço de venda") : null;
  const ean = opcoes && "eanSemValidar" in opcoes ? opcoes.eanSemValidar ?? null : dados.ean ? eanValidoOuErro(dados.ean) : null;

  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const existente = await db.produto.findFirst({ where: { sku, userId: contexto.contaId }, select: { id: true } });
    if (existente) throw new ErroCadastro(`Já existe um produto com o SKU "${sku}"`, 409, "SKU");
    const criado = await db.produto.create({
      data: {
        userId: contexto.contaId,
        nome,
        sku,
        ean,
        isKit: false,
        descricao: dados.detalhes?.descricao || null,
        marca: dados.detalhes?.marca || null,
        categoria: dados.detalhes?.categoria || null,
        pesoGramas: dados.detalhes?.pesoGramas ?? null,
        alturaCm: dados.detalhes?.alturaCm ?? null,
        larguraCm: dados.detalhes?.larguraCm ?? null,
        comprimentoCm: dados.detalhes?.comprimentoCm ?? null,
        ...(custo ?? {}),
        ...(preco !== null ? { precoVenda: preco, precoOrigem: "MANUAL" as const } : {}),
      },
    });
    efeitos.pendencias = true;
    if (custo) efeitos.produtosComCusto.add(criado.id);
    return {
      alvoId: criado.id,
      antes: {},
      depois: { id: criado.id, nome: criado.nome, sku: criado.sku, custoMedio: criado.custoMedio, precoVenda: criado.precoVenda },
    };
  });
}

export async function excluirProdutoCriadoSemUso(
  contexto: ContextoCadastro,
  produtoId: string,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, {
      id: true,
      nome: true,
      sku: true,
      _count: {
        select: {
          estoques: true,
          pedidos: true,
          saidas: true,
          ProdutoMercadoLivre: true,
          vendaCanalItens: true,
          kitsComponentes: true,
          componentes: true,
          movimentacoesEstoque: true,
        },
      },
    });
    const emUso = Object.values(produto._count).some((quantidade) => quantidade > 0);
    if (emUso) throw new ErroCadastro("O produto já está em uso (estoque, venda, anúncio ou pedido). Desative em Produtos.", 409);
    await db.produtoFornecedor.deleteMany({ where: { produtoId } });
    await db.stockReplenishmentConfig.deleteMany({ where: { produtoId, userId: contexto.contaId } });
    await db.produto.delete({ where: { id: produtoId } });
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { id: produto.id, nome: produto.nome, sku: produto.sku }, depois: {} };
  });
}

export async function definirEstoqueSeguranca(
  contexto: ContextoCadastro,
  produtoId: string,
  unidades: number | null,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoEstoqueSeguranca>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  if (unidades !== null && (!Number.isInteger(unidades) || unidades < 0 || unidades > 100000)) {
    throw new ErroCadastro("Estoque de segurança precisa ser um número inteiro entre 0 e 100.000.", 400, "Estoque de segurança");
  }
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    await produtoDaConta(db, contexto.contaId, produtoId, { id: true });
    const atual = await db.stockReplenishmentConfig.findUnique({
      where: { userId_produtoId: { userId: contexto.contaId, produtoId } },
      select: { safetyStock: true },
    });
    if (unidades === null) {
      await db.stockReplenishmentConfig.deleteMany({ where: { userId: contexto.contaId, produtoId } });
    } else {
      await db.stockReplenishmentConfig.upsert({
        where: { userId_produtoId: { userId: contexto.contaId, produtoId } },
        update: { safetyStock: unidades },
        create: { userId: contexto.contaId, produtoId, safetyStock: unidades },
      });
    }
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { safetyStock: atual?.safetyStock ?? null }, depois: { safetyStock: unidades } };
  });
}

export async function definirForaDeLinha(
  contexto: ContextoCadastro,
  produtoId: string,
  foraDeLinha: boolean,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<{ foraDeLinha: boolean; foraDeLinhaEm: Date | null }>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId, { foraDeLinha: true, foraDeLinhaEm: true });
    const atualizado = await db.produto.update({
      where: { id: produtoId },
      data: { foraDeLinha, foraDeLinhaEm: foraDeLinha ? new Date() : null },
      select: { foraDeLinha: true, foraDeLinhaEm: true },
    });
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { ...produto }, depois: { ...atualizado } };
  });
}
