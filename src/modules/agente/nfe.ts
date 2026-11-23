import Fuse from "fuse.js";
import { gtinValido } from "@/lib/gtin";
import { prisma } from "@/lib/prisma";
import { cnpjSomenteDigitos } from "@/modules/cadastro/fornecedores";
import { normalizarTexto } from "@/modules/catalogo/listaProdutos";

export const MAXIMO_ARQUIVOS = 20;
export const TAMANHO_MAXIMO_XML = 2 * 1024 * 1024;
export const NOTA_MAXIMA_NOME = 0.25;
export const NOTA_SUGESTAO = 0.5;

export class NfeInvalidaError extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "NfeInvalidaError";
  }
}

export interface ComposicaoCustoNfe {
  produtos: number;
  frete: number;
  seguro: number;
  outras: number;
  desconto: number;
  ipi: number;
  icmsSt: number;
  total: number;
}

export interface ItemNfe {
  numero: number;
  codigo: string | null;
  descricao: string;
  ean: string | null;
  unidade: string | null;
  quantidade: number;
  multiplicador: number;
  custoUnitarioCentavos: number;
  valorTotalCentavos: number;
  composicao: ComposicaoCustoNfe;
}

export interface NotaFiscalCompra {
  chave: string | null;
  numero: string | null;
  emitente: { cnpj: string | null; nome: string };
  itens: ItemNfe[];
}

const ENTIDADES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodificar(texto: string): string {
  return texto
    .replace(/&#x([0-9a-f]+);/gi, (_, hex: string) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec: string) => String.fromCodePoint(Number(dec)))
    .replace(/&(amp|lt|gt|quot|apos);/g, (_, nome: string) => ENTIDADES[nome])
    .trim();
}

function bloco(xml: string, tag: string): string | null {
  const achado = new RegExp(`<(?:\\w+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`).exec(xml);
  return achado ? achado[1] : null;
}

function blocos(xml: string, tag: string): Array<{ atributos: string; conteudo: string }> {
  const padrao = new RegExp(`<(?:\\w+:)?${tag}(\\s[^>]*)?>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, "g");
  return [...xml.matchAll(padrao)].map((m) => ({ atributos: m[1] ?? "", conteudo: m[2] }));
}

function valor(xml: string | null, tag: string): string | null {
  if (!xml) return null;
  const conteudo = bloco(xml, tag);
  return conteudo === null ? null : decodificar(conteudo);
}

function numero(texto: string | null): number {
  const lido = Number((texto ?? "").replace(",", "."));
  return Number.isFinite(lido) ? lido : 0;
}

function eanValido(texto: string | null): string | null {
  const digitos = (texto ?? "").replace(/\D/g, "");
  return digitos && gtinValido(digitos) ? digitos : null;
}

const UNIDADES_DE_EMBALAGEM = /^(cx|cxa|caixa|pct|pc|pacote|fd|fardo|kit|emb|dp|display)/i;

export function multiplicadorDoItem(item: {
  unidade: string | null;
  quantidade: number;
  unidadeTributavel: string | null;
  quantidadeTributavel: number;
  descricao: string;
}): number {
  if (
    item.quantidadeTributavel > 0 &&
    item.quantidade > 0 &&
    item.unidadeTributavel &&
    item.unidade &&
    item.unidadeTributavel.toUpperCase() !== item.unidade.toUpperCase() &&
    item.quantidadeTributavel > item.quantidade
  ) {
    const razao = item.quantidadeTributavel / item.quantidade;
    if (Number.isInteger(Math.round(razao * 1000) / 1000) || Math.abs(razao - Math.round(razao)) < 0.01) return Math.max(1, Math.round(razao));
  }
  if (item.unidade && /^dz/i.test(item.unidade)) return 12;
  if (item.unidade && UNIDADES_DE_EMBALAGEM.test(item.unidade)) {
    const naDescricao = /(?:c\/|com\s|cx\s?c?\/?\s?|\bx\s?)(\d{1,4})\s?(?:un|und|unid|pcs|p[cç]s?)?\b/i.exec(item.descricao);
    if (naDescricao) return Math.max(1, Number(naDescricao[1]));
  }
  return 1;
}

export function lerNfe(xml: string): NotaFiscalCompra {
  if (/<!DOCTYPE|<!ENTITY|<!\[CDATA\[[\s\S]*<!ENTITY/i.test(xml)) {
    throw new NfeInvalidaError("Esse XML traz declarações que não aceitamos (DTD ou entidade). Envie o XML original da NF-e.");
  }
  const infNFe = blocos(xml, "infNFe")[0];
  if (!infNFe) throw new NfeInvalidaError("Esse arquivo não é o XML de uma NF-e.");
  const ide = bloco(infNFe.conteudo, "ide");
  if (valor(ide, "mod") !== "55") throw new NfeInvalidaError("Só aceito NF-e modelo 55 (nota de compra). NFC-e e outros modelos ficam de fora.");
  const emit = bloco(infNFe.conteudo, "emit");
  const nomeEmitente = valor(emit, "xNome");
  if (!nomeEmitente) throw new NfeInvalidaError("A nota não traz o nome do fornecedor.");
  const chave = /Id="NFe(\d{44})"/.exec(infNFe.atributos)?.[1] ?? null;
  const itens = blocos(infNFe.conteudo, "det").map(({ atributos, conteudo }, indice): ItemNfe => {
    const prod = bloco(conteudo, "prod") ?? "";
    const quantidade = numero(valor(prod, "qCom"));
    const quantidadeTributavel = numero(valor(prod, "qTrib"));
    const valorTotal = numero(valor(prod, "vProd"));
    const descricao = valor(prod, "xProd") ?? "";
    const unidade = valor(prod, "uCom");
    const multiplicador = multiplicadorDoItem({
      unidade,
      quantidade,
      unidadeTributavel: valor(prod, "uTrib"),
      quantidadeTributavel,
      descricao,
    });
    const imposto = bloco(conteudo, "imposto");
    const ipiTrib = bloco(bloco(imposto ?? "", "IPI") ?? "", "IPITrib");
    const icms = bloco(imposto ?? "", "ICMS");
    const centavos = (v: number) => Math.round(v * 100);
    const composicao: ComposicaoCustoNfe = {
      produtos: centavos(valorTotal),
      frete: centavos(numero(valor(prod, "vFrete"))),
      seguro: centavos(numero(valor(prod, "vSeg"))),
      outras: centavos(numero(valor(prod, "vOutro"))),
      desconto: centavos(numero(valor(prod, "vDesc"))),
      ipi: centavos(numero(valor(ipiTrib, "vIPI"))),
      icmsSt: centavos(numero(valor(icms, "vICMSST"))),
      total: 0,
    };
    composicao.total =
      composicao.produtos + composicao.frete + composicao.seguro + composicao.outras - composicao.desconto + composicao.ipi + composicao.icmsSt;
    const unidades = quantidade * multiplicador;
    const custoUnitario =
      unidades > 0 ? composicao.total / 100 / unidades : numero(valor(prod, "vUnCom")) / multiplicador;
    return {
      numero: Number(/nItem="(\d+)"/.exec(atributos)?.[1] ?? indice + 1),
      codigo: valor(prod, "cProd"),
      descricao,
      ean: eanValido(valor(prod, "cEAN")) ?? eanValido(valor(prod, "cEANTrib")),
      unidade,
      quantidade,
      multiplicador,
      custoUnitarioCentavos: Math.round(custoUnitario * 100),
      valorTotalCentavos: Math.round(valorTotal * 100),
      composicao,
    };
  });
  if (itens.length === 0) throw new NfeInvalidaError("A nota não tem itens.");
  return {
    chave,
    numero: valor(ide, "nNF"),
    emitente: { cnpj: cnpjSomenteDigitos(valor(emit, "CNPJ")), nome: nomeEmitente },
    itens,
  };
}

export function temCustosAlemDoProduto(composicao: ComposicaoCustoNfe): boolean {
  return composicao.total !== composicao.produtos;
}

export interface CasamentoItem {
  item: ItemNfe;
  produto: { id: string; nome: string; sku: string } | null;
  por: "EAN" | "CODIGO" | "NOME" | null;
  sugestoes: Array<{ produtoId: string; nome: string; sku: string }>;
}

export async function casarItens(
  contaId: string,
  nota: NotaFiscalCompra,
  fornecedorId: string | null
): Promise<CasamentoItem[]> {
  const produtos = await prisma.produto.findMany({
    where: { userId: contaId, ativo: true, isKit: false },
    select: { id: true, nome: true, sku: true, ean: true },
  });
  const porEan = new Map(produtos.filter((p) => p.ean != null).map((p) => [p.ean!.toString(), p]));
  const porCodigo = new Map<string, (typeof produtos)[number]>();
  if (fornecedorId) {
    const vinculos = await prisma.produtoFornecedor.findMany({
      where: { fornecedorId, codigoNoFornecedor: { not: null }, produto: { userId: contaId } },
      select: { codigoNoFornecedor: true, produtoId: true },
    });
    const porId = new Map(produtos.map((p) => [p.id, p]));
    for (const vinculo of vinculos) {
      const produto = porId.get(vinculo.produtoId);
      if (produto && vinculo.codigoNoFornecedor) porCodigo.set(vinculo.codigoNoFornecedor.trim().toUpperCase(), produto);
    }
  }
  const fuse = new Fuse(
    produtos.map((p) => ({ ...p, normal: normalizarTexto(p.nome) })),
    { keys: ["normal"], includeScore: true, threshold: 0.6, ignoreLocation: true }
  );
  const resumo = (p: (typeof produtos)[number]) => ({ id: p.id, nome: p.nome, sku: p.sku });

  return nota.itens.map((item) => {
    const doEan = item.ean ? porEan.get(String(BigInt(item.ean))) ?? porEan.get(item.ean) : undefined;
    if (doEan) return { item, produto: resumo(doEan), por: "EAN", sugestoes: [] };
    const doCodigo = item.codigo ? porCodigo.get(item.codigo.trim().toUpperCase()) : undefined;
    if (doCodigo) return { item, produto: resumo(doCodigo), por: "CODIGO", sugestoes: [] };
    const resultados = fuse.search(normalizarTexto(item.descricao)).slice(0, 3);
    const melhor = resultados[0];
    if (melhor && (melhor.score ?? 1) <= NOTA_MAXIMA_NOME) return { item, produto: resumo(melhor.item), por: "NOME", sugestoes: [] };
    return {
      item,
      produto: null,
      por: null,
      sugestoes: resultados
        .filter((r) => (r.score ?? 1) <= NOTA_SUGESTAO)
        .map((r) => ({ produtoId: r.item.id, nome: r.item.nome, sku: r.item.sku })),
    };
  });
}
