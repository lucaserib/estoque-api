import { z } from "zod";
import { lerIntencao, lerPercentual, normalizar } from "../interpretacao/regras";
import { PAPEIS_CUSTO, PAPEIS_DONO, type PerguntaConfiguracao, type TipoPergunta } from "../tipos";
import type { OperacaoAgente } from "../operacoes";
import { ROTULOS_FINAIS, botaoDeValor, botoesFinais, intencaoSemValor, perguntaDaConta } from "./comum";

const MINIMO_SEM_FORNECEDOR = 3;
const MAXIMO_PRODUTOS_NO_APOIO = 400;
const TAMANHO_MINIMO_TERMO = 3;

interface FornecedorInformado {
  nome: string;
  marcas: string[];
  categorias: string[];
  termos: string[];
}

interface ProdutoDoApoio {
  id: string;
  nome: string;
  marca: string | null;
  categoria: string | null;
}

function palavras(texto: string): string[] {
  return normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= TAMANHO_MINIMO_TERMO);
}

function singular(palavra: string): string {
  if (palavra.endsWith("oes")) return `${palavra.slice(0, -3)}ao`;
  if (palavra.endsWith("es") && palavra.length > 4) return palavra.slice(0, -2);
  if (palavra.endsWith("s") && palavra.length > 3) return palavra.slice(0, -1);
  return palavra;
}

export function produtoCombina(produto: ProdutoDoApoio, fornecedor: FornecedorInformado): boolean {
  const doProduto = new Set([...palavras(produto.nome), ...palavras(produto.marca ?? ""), ...palavras(produto.categoria ?? "")].map(singular));
  const marcaDoProduto = produto.marca ? normalizar(produto.marca) : null;
  if (marcaDoProduto && fornecedor.marcas.some((m) => normalizar(m) === marcaDoProduto)) return true;
  const categoriaDoProduto = produto.categoria ? normalizar(produto.categoria) : null;
  if (categoriaDoProduto && fornecedor.categorias.some((c) => categoriaDoProduto.includes(normalizar(c)))) return true;
  return [...fornecedor.termos, ...fornecedor.categorias].some((termo) => {
    const chaves = palavras(termo).map(singular);
    return chaves.length > 0 && chaves.every((p) => doProduto.has(p));
  });
}

export function vinculosDaAbertura(
  fornecedores: FornecedorInformado[],
  produtos: ProdutoDoApoio[],
  conhecidos: Array<{ id: string; nome: string }>
): Array<{ produtoId: string; fornecedorId: string | null; fornecedorNome: string }> {
  const resultado: Array<{ produtoId: string; fornecedorId: string | null; fornecedorNome: string }> = [];
  for (const produto of produtos) {
    const fornecedor = fornecedores.find((f) => produtoCombina(produto, f));
    if (!fornecedor) continue;
    const conhecido = conhecidos.find((c) => normalizar(c.nome) === normalizar(fornecedor.nome));
    resultado.push({ produtoId: produto.id, fornecedorId: conhecido?.id ?? null, fornecedorNome: conhecido?.nome ?? fornecedor.nome });
  }
  return resultado;
}

const fornecedorInformadoSchema = z.object({
  nome: z.string().trim().min(2).max(120),
  marcas: z.array(z.string().max(80)).max(20),
  categorias: z.array(z.string().max(80)).max(20),
  termos: z.array(z.string().max(80)).max(20),
});

export const tipoAberturaFornecedores: TipoPergunta = {
  chave: "abertura-fornecedores",
  titulo: "Seus fornecedores",
  papeis: PAPEIS_CUSTO,
  pesoPadrao: 10,
  textoPadrao: "De quais fornecedores você compra e o que compra de cada um?",
  botoesPadrao: { ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["n"],
  gerar(dados) {
    const semFornecedor = dados.produtos.filter((p) => !p.isKit && p.fornecedores.length === 0);
    if (semFornecedor.length < MINIMO_SEM_FORNECEDOR) return [];
    const conhecidos = new Map<string, string>();
    for (const p of dados.produtos) for (const f of p.fornecedores) conhecidos.set(f.fornecedorId, f.nome);
    for (const f of dados.fornecedoresMaisUsados) conhecidos.set(f.id, f.nome);
    return [
      perguntaDaConta("abertura-fornecedores", {
        critica: true,
        relevancia: 1,
        variaveis: { n: semFornecedor.length },
        apoio: {
          produtos: semFornecedor.slice(0, MAXIMO_PRODUTOS_NO_APOIO).map((p) => ({ id: p.id, nome: p.nome, marca: p.marca, categoria: p.categoria })),
          fornecedoresDaLoja: [...conhecidos.entries()].map(([id, nome]) => ({ id, nome })),
          impacto: `São ${semFornecedor.length} produtos sem fornecedor. Com uma resposta eu ligo os que der.`,
        },
      }),
    ];
  },
  botoes(_pergunta, rotulos) {
    return botoesFinais(rotulos);
  },
  campos() {
    return [];
  },
  esquema: z.object({ fornecedores: z.array(fornecedorInformadoSchema).min(1).max(30) }),
  interpretarPorRegra(texto) {
    return intencaoSemValor(texto);
  },
  validar(campos, pergunta) {
    const fornecedores = (campos.fornecedores as FornecedorInformado[]) ?? [];
    const vinculos = vinculosDaAbertura(fornecedores, (pergunta.apoio.produtos as ProdutoDoApoio[]) ?? [], []);
    return {
      erros: vinculos.length === 0 ? ["Não achei produtos seus que combinem com o que você disse. Conte a marca ou o tipo de produto de cada fornecedor."] : [],
      avisos: [],
    };
  },
  paraOperacoes(campos, pergunta) {
    const fornecedores = (campos.fornecedores as FornecedorInformado[]) ?? [];
    return vinculosDaAbertura(
      fornecedores,
      (pergunta.apoio.produtos as ProdutoDoApoio[]) ?? [],
      (pergunta.apoio.fornecedoresDaLoja as Array<{ id: string; nome: string }>) ?? []
    ).map(
      (v): OperacaoAgente => ({
        tipo: "VINCULO_FORNECEDOR",
        produtoId: v.produtoId,
        fornecedorId: v.fornecedorId,
        fornecedorNome: v.fornecedorId ? null : v.fornecedorNome,
        principal: true,
      })
    );
  },
};

const NOTA_SCHEMA = z.object({ frete: z.boolean(), ipi: z.boolean(), st: z.boolean() });

function notaDoTexto(texto: string): { frete: boolean; ipi: boolean; st: boolean } | null {
  const base = normalizar(texto);
  const frete = /frete/.test(base);
  const ipi = /\bipi\b/.test(base);
  const st = /\bst\b|substituicao/.test(base);
  if (frete || ipi || st) return { frete, ipi, st };
  if (/so o produto|so produto|nada|nao vem|nenhum/.test(base)) return { frete: false, ipi: false, st: false };
  return null;
}

export const tipoAberturaNota: TipoPergunta = {
  chave: "abertura-nota",
  titulo: "Nota de compra",
  papeis: PAPEIS_CUSTO,
  pesoPadrao: 10,
  textoPadrao: "A nota de compra costuma vir com frete, IPI ou ST?",
  botoesPadrao: { frete: "Com frete", impostos: "Com IPI ou ST", tudo: "Frete e impostos", nada: "Só o produto", ...ROTULOS_FINAIS },
  variaveisDisponiveis: [],
  gerar(dados) {
    if (dados.memoriaLoja.notaCompra) return [];
    return [
      perguntaDaConta("abertura-nota", {
        critica: true,
        relevancia: 1,
        apoio: { impacto: "Com isso eu somo frete e imposto da nota no custo de cada produto." },
      }),
    ];
  },
  botoes(_pergunta, rotulos) {
    return [
      botaoDeValor("frete", rotulos.frete ?? "Com frete", { frete: true, ipi: false, st: false }),
      botaoDeValor("impostos", rotulos.impostos ?? "Com IPI ou ST", { frete: false, ipi: true, st: true }),
      botaoDeValor("tudo", rotulos.tudo ?? "Frete e impostos", { frete: true, ipi: true, st: true }),
      botaoDeValor("nada", rotulos.nada ?? "Só o produto", { frete: false, ipi: false, st: false }),
      ...botoesFinais(rotulos),
    ];
  },
  campos() {
    return [];
  },
  esquema: NOTA_SCHEMA,
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const nota = notaDoTexto(texto);
    return nota ? { campos: nota, confianca: "MEDIA", intencao: "RESPOSTA", faltando: [] } : null;
  },
  paraOperacoes(campos) {
    const nota = NOTA_SCHEMA.safeParse(campos);
    return nota.success ? [{ tipo: "PREFERENCIA_LOJA", chave: "notaCompra", valor: nota.data }] : [];
  },
};

export const tipoAberturaAliquota: TipoPergunta = {
  chave: "abertura-aliquota",
  titulo: "Alíquota do mês",
  papeis: PAPEIS_DONO,
  pesoPadrao: 10,
  textoPadrao: "Qual a alíquota que o contador passou para este mês?",
  botoesPadrao: { ...ROTULOS_FINAIS },
  variaveisDisponiveis: [],
  gerar(dados) {
    if (dados.configuracao.regimeTributario !== "SIMPLES" || dados.configuracao.aliquotaDoMes != null) return [];
    return [
      perguntaDaConta("abertura-aliquota", {
        critica: true,
        relevancia: 1,
        chave: `abertura-aliquota:${dados.configuracao.competencia}`,
        apoio: { competencia: dados.configuracao.competencia, impacto: "No Simples a alíquota muda todo mês; é ela que entra no imposto de cada venda." },
      }),
    ];
  },
  botoes(_pergunta, rotulos) {
    return botoesFinais(rotulos);
  },
  campos() {
    return [{ nome: "aliquota", rotulo: "Alíquota deste mês", tipo: "percentual", obrigatorio: true }];
  },
  esquema: z.object({ aliquota: z.number().min(0.0001).max(0.5) }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const percentual = lerPercentual(texto);
    if (percentual) return { campos: { aliquota: percentual.valor }, confianca: percentual.confianca, intencao: "RESPOSTA", faltando: [] };
    if (lerIntencao(texto) === "NAO") return { campos: {}, confianca: "ALTA", intencao: "NAO_SEI", faltando: [] };
    return null;
  },
  paraOperacoes(campos, pergunta: PerguntaConfiguracao) {
    const competencia = typeof pergunta.apoio.competencia === "string" ? pergunta.apoio.competencia : null;
    return competencia && typeof campos.aliquota === "number" ? [{ tipo: "ALIQUOTA_MES", competencia, aliquota: campos.aliquota }] : [];
  },
};
