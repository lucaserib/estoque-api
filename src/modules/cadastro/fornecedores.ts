import Fuse from "fuse.js";
import { exigirPermissao } from "@/lib/permissoes";
import { prisma, type ClienteTransacao } from "@/lib/prisma";
import { normalizarTexto } from "@/modules/catalogo/listaProdutos";
import {
  type ContextoCadastro,
  ErroCadastro,
  type OpcoesCadastro,
  type ResultadoCadastro,
  centavosValidos,
  diasValidos,
  executarCadastro,
} from "./contexto";

export const NOTA_MAXIMA_FORNECEDOR_PARECIDO = 0.3;

export interface DadosFornecedor {
  nome: string;
  cnpj?: string | null;
  inscricaoEstadual?: string | null;
  contato?: string | null;
  endereco?: string | null;
}

export interface FornecedorParecido {
  id: string;
  nome: string;
  cnpj: string | null;
  nota: number;
}

export function cnpjSomenteDigitos(cnpj: string | null | undefined): string | null {
  const digitos = (cnpj ?? "").replace(/\D/g, "");
  return digitos.length === 14 ? digitos : null;
}

export async function buscarFornecedoresParecidos(
  contaId: string,
  nome: string,
  limite = 3,
  db: ClienteTransacao = prisma
): Promise<FornecedorParecido[]> {
  const termo = normalizarTexto(nome);
  if (termo.length < 2) return [];
  const fornecedores = await db.fornecedor.findMany({
    where: { userId: contaId },
    select: { id: true, nome: true, cnpj: true },
  });
  const exato = fornecedores.find((f) => normalizarTexto(f.nome) === termo);
  if (exato) return [{ ...exato, nota: 0 }];
  const fuse = new Fuse(
    fornecedores.map((f) => ({ ...f, nomeNormalizado: normalizarTexto(f.nome) })),
    { keys: ["nomeNormalizado"], includeScore: true, threshold: 0.45, ignoreLocation: true }
  );
  return fuse
    .search(termo)
    .slice(0, limite)
    .map((r) => ({ id: r.item.id, nome: r.item.nome, cnpj: r.item.cnpj, nota: Number((r.score ?? 1).toFixed(3)) }));
}

export async function criarFornecedor(
  contexto: ContextoCadastro,
  dados: DadosFornecedor,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const nome = dados.nome?.trim();
  if (!nome) throw new ErroCadastro("Nome do fornecedor é obrigatório", 400, "Fornecedor");
  if (nome.length > 160) throw new ErroCadastro("Nome do fornecedor grande demais.", 400, "Fornecedor");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const criado = await db.fornecedor.create({
      data: {
        nome,
        cnpj: dados.cnpj ?? null,
        inscricaoEstadual: dados.inscricaoEstadual ?? null,
        contato: dados.contato ?? null,
        endereco: dados.endereco ?? null,
        userId: contexto.contaId,
      },
    });
    efeitos.pendencias = true;
    return { alvoId: criado.id, antes: {}, depois: { id: criado.id, nome: criado.nome, cnpj: criado.cnpj } };
  });
}

export async function buscarOuCriarFornecedor(
  contexto: ContextoCadastro,
  nome: string,
  cnpj?: string | null,
  opcoes?: OpcoesCadastro
): Promise<{ fornecedor: { id: string; nome: string }; criado: boolean }> {
  const db = opcoes?.db ?? prisma;
  const digitos = cnpjSomenteDigitos(cnpj);
  if (digitos) {
    const daConta = await db.fornecedor.findMany({
      where: { userId: contexto.contaId, cnpj: { not: null } },
      select: { id: true, nome: true, cnpj: true },
    });
    const porCnpj = daConta.find((f) => cnpjSomenteDigitos(f.cnpj) === digitos);
    if (porCnpj) return { fornecedor: { id: porCnpj.id, nome: porCnpj.nome }, criado: false };
  }
  const [melhor] = await buscarFornecedoresParecidos(contexto.contaId, nome, 1, db);
  if (melhor && melhor.nota <= NOTA_MAXIMA_FORNECEDOR_PARECIDO) {
    return { fornecedor: { id: melhor.id, nome: melhor.nome }, criado: false };
  }
  const criado = await criarFornecedor(contexto, { nome, cnpj: digitos ?? cnpj ?? null }, opcoes);
  return { fornecedor: { id: criado.alvoId, nome: String(criado.depois.nome) }, criado: true };
}

async function fornecedorDaConta(db: ClienteTransacao, contaId: string, fornecedorId: string) {
  const fornecedor = await db.fornecedor.findFirst({ where: { id: fornecedorId, userId: contaId }, select: { id: true, nome: true } });
  if (!fornecedor) throw new ErroCadastro("Fornecedor não encontrado ou não autorizado", 404);
  return fornecedor;
}

async function produtoDaConta(db: ClienteTransacao, contaId: string, produtoId: string) {
  const produto = await db.produto.findFirst({
    where: { id: produtoId, userId: contaId },
    select: { id: true, custoMedio: true, isKit: true },
  });
  if (!produto) throw new ErroCadastro("Produto não encontrado ou não autorizado", 404);
  return produto;
}

async function marcarPrincipal(db: ClienteTransacao, produtoId: string, vinculoId: number): Promise<void> {
  await db.produtoFornecedor.updateMany({ where: { produtoId, NOT: { id: vinculoId } }, data: { principal: false } });
  await db.produtoFornecedor.update({ where: { id: vinculoId }, data: { principal: true } });
}

export interface DadosVinculoFornecedor {
  fornecedorId: string;
  precoCentavos?: number | null;
  multiplicador?: number;
  prazoEntregaDias?: number | null;
  codigoNoFornecedor?: string | null;
  codigoNF?: string | null;
  quantidadeMinima?: number | null;
  principal?: boolean;
}

export interface InstantaneoVinculo {
  vinculoId: number | null;
  fornecedorId: string;
  preco: number | null;
  multiplicador: number | null;
  prazoEntregaDias: number | null;
  codigoNoFornecedor: string | null;
  principal: boolean;
  principalAnteriorId: number | null;
  [campo: string]: unknown;
}

function multiplicadorValido(valor: unknown): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor <= 0 || valor > 100000) {
    throw new ErroCadastro("A quantidade por caixa precisa ser maior que zero.", 400, "Multiplicador");
  }
  return valor;
}

export async function vincularFornecedor(
  contexto: ContextoCadastro,
  produtoId: string,
  dados: DadosVinculoFornecedor,
  opcoes?: OpcoesCadastro & { exigirNovo?: boolean }
): Promise<ResultadoCadastro<InstantaneoVinculo>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  if (dados.precoCentavos != null) exigirPermissao(contexto.papel, "VER_CUSTO");
  const preco = dados.precoCentavos == null ? null : centavosValidos(dados.precoCentavos, "Preço do fornecedor");
  const multiplicador = dados.multiplicador === undefined ? undefined : multiplicadorValido(dados.multiplicador);
  const prazo = dados.prazoEntregaDias == null ? dados.prazoEntregaDias : diasValidos(dados.prazoEntregaDias, "Prazo de entrega", 1, 365);
  const codigo = dados.codigoNoFornecedor?.trim() ? dados.codigoNoFornecedor.trim().slice(0, 80) : dados.codigoNoFornecedor === null ? null : undefined;

  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const produto = await produtoDaConta(db, contexto.contaId, produtoId);
    if (produto.isKit) throw new ErroCadastro("Kit não tem fornecedor próprio. Vincule o fornecedor aos componentes.");
    await fornecedorDaConta(db, contexto.contaId, dados.fornecedorId);
    const vinculos = await db.produtoFornecedor.findMany({ where: { produtoId } });
    const existente = vinculos.find((v) => v.fornecedorId === dados.fornecedorId) ?? null;
    if (existente && opcoes?.exigirNovo) throw new ErroCadastro("Produto já vinculado a este fornecedor", 400);
    const principalAnterior = vinculos.find((v) => v.principal) ?? null;

    const antes: InstantaneoVinculo = {
      vinculoId: existente?.id ?? null,
      fornecedorId: dados.fornecedorId,
      preco: existente?.preco ?? null,
      multiplicador: existente?.multiplicador ?? null,
      prazoEntregaDias: existente?.prazoEntregaDias ?? null,
      codigoNoFornecedor: existente?.codigoNoFornecedor ?? null,
      principal: existente?.principal ?? false,
      principalAnteriorId: principalAnterior?.id ?? null,
    };

    const deveSerPrincipal = dados.principal === true || vinculos.length === 0;
    const vinculo = existente
      ? await db.produtoFornecedor.update({
          where: { id: existente.id },
          data: {
            ...(preco !== null ? { preco, precoUnitario: preco } : {}),
            ...(multiplicador !== undefined ? { multiplicador } : {}),
            ...(prazo !== undefined ? { prazoEntregaDias: prazo } : {}),
            ...(codigo !== undefined ? { codigoNoFornecedor: codigo } : {}),
            ...(dados.codigoNF !== undefined ? { codigoNF: dados.codigoNF } : {}),
            ...(dados.quantidadeMinima !== undefined ? { quantidadeMinima: dados.quantidadeMinima } : {}),
          },
        })
      : await db.produtoFornecedor.create({
          data: {
            produtoId,
            fornecedorId: dados.fornecedorId,
            preco: preco ?? produto.custoMedio ?? 0,
            precoUnitario: preco ?? produto.custoMedio ?? null,
            multiplicador: multiplicador ?? 1,
            codigoNF: dados.codigoNF ?? null,
            prazoEntregaDias: prazo ?? null,
            quantidadeMinima: dados.quantidadeMinima ?? null,
            codigoNoFornecedor: codigo ?? null,
            principal: deveSerPrincipal,
          },
        });
    if (deveSerPrincipal) await marcarPrincipal(db, produtoId, vinculo.id);
    efeitos.pendencias = true;
    return {
      alvoId: produtoId,
      antes,
      depois: {
        vinculoId: vinculo.id,
        fornecedorId: vinculo.fornecedorId,
        preco: vinculo.preco,
        multiplicador: vinculo.multiplicador,
        prazoEntregaDias: vinculo.prazoEntregaDias,
        codigoNoFornecedor: vinculo.codigoNoFornecedor,
        principal: deveSerPrincipal || vinculo.principal,
        principalAnteriorId: principalAnterior?.id ?? null,
      },
    };
  });
}

export async function atualizarVinculoFornecedor(
  contexto: ContextoCadastro,
  vinculoId: number,
  dados: Omit<DadosVinculoFornecedor, "fornecedorId">,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoVinculo>> {
  const db = opcoes?.db ?? prisma;
  const vinculo = await db.produtoFornecedor.findUnique({
    where: { id: vinculoId },
    include: { produto: { select: { userId: true } }, fornecedor: { select: { userId: true } } },
  });
  if (!vinculo) throw new ErroCadastro("Vínculo não encontrado", 404);
  if (vinculo.produto.userId !== contexto.contaId || vinculo.fornecedor.userId !== contexto.contaId) {
    throw new ErroCadastro("Vínculo não encontrado", 404);
  }
  return vincularFornecedor(contexto, vinculo.produtoId, { ...dados, fornecedorId: vinculo.fornecedorId }, opcoes);
}

export async function desvincularFornecedor(
  contexto: ContextoCadastro,
  vinculoId: number,
  opcoes?: OpcoesCadastro & { principalParaRestaurar?: number | null }
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const vinculo = await db.produtoFornecedor.findUnique({
      where: { id: vinculoId },
      include: { produto: { select: { userId: true } }, fornecedor: { select: { userId: true } } },
    });
    if (!vinculo || vinculo.produto.userId !== contexto.contaId || vinculo.fornecedor.userId !== contexto.contaId) {
      throw new ErroCadastro("Vínculo não encontrado", 404);
    }
    await db.produtoFornecedor.delete({ where: { id: vinculoId } });
    const restaurar = opcoes?.principalParaRestaurar;
    if (restaurar) {
      const anterior = await db.produtoFornecedor.findFirst({ where: { id: restaurar, produtoId: vinculo.produtoId } });
      if (anterior) await marcarPrincipal(db, vinculo.produtoId, anterior.id);
    }
    efeitos.pendencias = true;
    return {
      alvoId: vinculo.produtoId,
      antes: { vinculoId, fornecedorId: vinculo.fornecedorId },
      depois: {},
    };
  });
}

export async function restaurarVinculoFornecedor(
  contexto: ContextoCadastro,
  produtoId: string,
  instantaneo: InstantaneoVinculo,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const vinculo = instantaneo.vinculoId
      ? await db.produtoFornecedor.findFirst({ where: { id: instantaneo.vinculoId, produtoId } })
      : null;
    if (!vinculo) throw new ErroCadastro("O vínculo com o fornecedor não existe mais.", 409);
    await db.produtoFornecedor.update({
      where: { id: vinculo.id },
      data: {
        preco: instantaneo.preco ?? vinculo.preco,
        precoUnitario: instantaneo.preco ?? vinculo.precoUnitario,
        multiplicador: instantaneo.multiplicador ?? vinculo.multiplicador,
        prazoEntregaDias: instantaneo.prazoEntregaDias,
        codigoNoFornecedor: instantaneo.codigoNoFornecedor,
        principal: instantaneo.principal,
      },
    });
    if (instantaneo.principalAnteriorId && instantaneo.principalAnteriorId !== vinculo.id) {
      const anterior = await db.produtoFornecedor.findFirst({ where: { id: instantaneo.principalAnteriorId, produtoId } });
      if (anterior) await marcarPrincipal(db, produtoId, anterior.id);
    }
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: {}, depois: { ...instantaneo } };
  });
}

export async function definirPrincipal(
  contexto: ContextoCadastro,
  produtoId: string,
  fornecedorId: string,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<{ principalFornecedorId: string | null }>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    await produtoDaConta(db, contexto.contaId, produtoId);
    const vinculos = await db.produtoFornecedor.findMany({ where: { produtoId }, select: { id: true, fornecedorId: true, principal: true } });
    const alvo = vinculos.find((v) => v.fornecedorId === fornecedorId);
    if (!alvo) throw new ErroCadastro("Esse fornecedor não está vinculado ao produto.", 404);
    const anterior = vinculos.find((v) => v.principal)?.fornecedorId ?? null;
    await marcarPrincipal(db, produtoId, alvo.id);
    efeitos.pendencias = true;
    return { alvoId: produtoId, antes: { principalFornecedorId: anterior }, depois: { principalFornecedorId: fornecedorId } };
  });
}

export interface InstantaneoPrazos {
  fornecedorId: string;
  vinculos: Array<{ id: number; prazoEntregaDias: number | null }>;
  [campo: string]: unknown;
}

export async function definirPrazo(
  contexto: ContextoCadastro,
  fornecedorId: string,
  dias: number,
  alcance: { produtoIds: string[] } | { todosSemPrazo: true },
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoPrazos>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  const prazo = diasValidos(dias, "Prazo de entrega", 1, 365);
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    await fornecedorDaConta(db, contexto.contaId, fornecedorId);
    const vinculos = await db.produtoFornecedor.findMany({
      where: {
        fornecedorId,
        produto: { userId: contexto.contaId },
        ...("produtoIds" in alcance ? { produtoId: { in: alcance.produtoIds } } : { prazoEntregaDias: null }),
      },
      select: { id: true, prazoEntregaDias: true },
    });
    if (vinculos.length === 0) throw new ErroCadastro("Nenhum produto desse fornecedor para atualizar.", 404);
    await db.produtoFornecedor.updateMany({ where: { id: { in: vinculos.map((v) => v.id) } }, data: { prazoEntregaDias: prazo } });
    efeitos.pendencias = true;
    return {
      alvoId: fornecedorId,
      antes: { fornecedorId, vinculos },
      depois: { fornecedorId, vinculos: vinculos.map((v) => ({ id: v.id, prazoEntregaDias: prazo })) },
    };
  });
}

export async function restaurarPrazos(
  contexto: ContextoCadastro,
  instantaneo: InstantaneoPrazos,
  opcoes?: OpcoesCadastro
): Promise<ResultadoCadastro<InstantaneoPrazos>> {
  exigirPermissao(contexto.papel, "EDITAR_PRODUTO");
  return executarCadastro(contexto, opcoes, async (db, efeitos) => {
    const ids = instantaneo.vinculos.map((v) => v.id);
    const atuais = await db.produtoFornecedor.findMany({
      where: { id: { in: ids }, fornecedorId: instantaneo.fornecedorId, produto: { userId: contexto.contaId } },
      select: { id: true, prazoEntregaDias: true },
    });
    for (const vinculo of instantaneo.vinculos) {
      if (!atuais.some((a) => a.id === vinculo.id)) continue;
      await db.produtoFornecedor.update({ where: { id: vinculo.id }, data: { prazoEntregaDias: vinculo.prazoEntregaDias } });
    }
    efeitos.pendencias = true;
    return { alvoId: instantaneo.fornecedorId, antes: { fornecedorId: instantaneo.fornecedorId, vinculos: atuais }, depois: instantaneo };
  });
}
