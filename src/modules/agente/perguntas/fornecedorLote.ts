import { z } from "zod";
import type { DadosFila, ProdutoFila } from "../dados";
import { relevanciaDoProduto } from "../dados";
import { acharFornecedor, lerIntencao, normalizar } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type PerguntaConfiguracao, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, idSchema, intencaoSemValor, nomeSchema } from "./comum";

const MINIMO_LOTE = 2;
const MAXIMO_LOTE = 25;

export interface GrupoLote {
  chave: string;
  marca: string;
  produtos: ProdutoFila[];
  sugerido: { id: string; nome: string };
}

export function gruposDeLote(dados: DadosFila): GrupoLote[] {
  const semFornecedor = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_FORNECEDOR") && p.marca?.trim());
  const porMarca = new Map<string, ProdutoFila[]>();
  for (const produto of semFornecedor) {
    const chave = normalizar(produto.marca!);
    porMarca.set(chave, [...(porMarca.get(chave) ?? []), produto]);
  }
  const grupos: GrupoLote[] = [];
  for (const [chave, produtos] of porMarca) {
    if (produtos.length < MINIMO_LOTE) continue;
    const contagem = new Map<string, { id: string; nome: string; vezes: number }>();
    for (const produto of dados.produtos) {
      if (!produto.marca || normalizar(produto.marca) !== chave) continue;
      const principal = produto.fornecedores.find((f) => f.principal);
      if (!principal) continue;
      const atual = contagem.get(principal.fornecedorId) ?? { id: principal.fornecedorId, nome: principal.nome, vezes: 0 };
      contagem.set(principal.fornecedorId, { ...atual, vezes: atual.vezes + 1 });
    }
    const [maisComum] = [...contagem.values()].sort((a, b) => b.vezes - a.vezes);
    const sugerido = maisComum ?? (dados.fornecedoresMaisUsados.length === 1 ? dados.fornecedoresMaisUsados[0] : null);
    if (!sugerido) continue;
    grupos.push({
      chave,
      marca: produtos[0].marca!.trim(),
      produtos: produtos.slice(0, MAXIMO_LOTE),
      sugerido: { id: sugerido.id, nome: sugerido.nome },
    });
  }
  return grupos;
}

export function produtosEmLote(dados: DadosFila): Set<string> {
  return new Set(gruposDeLote(dados).flatMap((g) => g.produtos.map((p) => p.id)));
}

function produtosDaPergunta(pergunta: PerguntaConfiguracao): Array<{ id: string; nome: string; sku: string }> {
  return (pergunta.apoio.produtos as Array<{ id: string; nome: string; sku: string }>) ?? [];
}

export const tipoFornecedorLote: TipoPergunta = {
  chave: "fornecedor-lote",
  titulo: "Fornecedor de vários produtos",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 8,
  textoPadrao: "Estes {n} produtos da marca {marca} são todos da {fornecedor}?",
  botoesPadrao: { todos: "Sim, todos", outro: "Não, é outro", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["n", "marca", "fornecedor"],
  gerar(dados) {
    return gruposDeLote(dados).map((grupo) => ({
      chave: `fornecedor-lote:${grupo.chave}`,
      tipo: "fornecedor-lote" as const,
      critica: true,
      relevancia: Math.max(...grupo.produtos.map((p) => relevanciaDoProduto(dados, p))),
      prioridade: 0,
      alvo: { produtoIds: grupo.produtos.map((p) => p.id), fornecedorId: grupo.sugerido.id },
      variaveis: { n: grupo.produtos.length, marca: grupo.marca, fornecedor: grupo.sugerido.nome },
      apoio: {
        produtos: grupo.produtos.map((p) => ({ id: p.id, nome: p.nome, sku: p.sku })),
        sugerido: grupo.sugerido,
      },
    }));
  },
  botoes(pergunta, rotulos) {
    const sugerido = pergunta.apoio.sugerido as { id: string };
    return [
      {
        id: "todos",
        rotulo: rotulos.todos ?? "Sim, todos",
        acao: "RESPONDER",
        campos: { fornecedorId: sugerido.id, produtoIds: produtosDaPergunta(pergunta).map((p) => p.id) },
      },
      { id: "outro", rotulo: rotulos.outro ?? "Não, é outro", acao: "FORMULARIO" },
      ...botoesFinais(rotulos, false),
    ];
  },
  campos(pergunta) {
    return [
      campo("fornecedorNome", "Fornecedor", "fornecedor"),
      {
        ...campo("produtoIds", "Produtos", "lista-produtos"),
        opcoes: produtosDaPergunta(pergunta).map((p) => ({ valor: p.id, rotulo: `${p.nome} (${p.sku})` })),
      },
    ];
  },
  esquema: z
    .object({
      fornecedorId: idSchema.nullable().optional(),
      fornecedorNome: nomeSchema.nullable().optional(),
      produtoIds: z.array(idSchema).min(1).max(MAXIMO_LOTE),
    })
    .refine((c) => Boolean(c.fornecedorId || c.fornecedorNome), { message: "Informe o fornecedor." }),
  interpretarPorRegra(texto, pergunta, apoio) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const todos = produtosDaPergunta(pergunta).map((p) => p.id);
    const resposta = lerIntencao(texto);
    if (resposta === "SIM") {
      return { campos: { fornecedorId: (pergunta.apoio.sugerido as { id: string }).id, produtoIds: todos }, confianca: "ALTA", intencao: "RESPOSTA", faltando: [] };
    }
    if (resposta === "NAO") return { campos: { produtoIds: todos }, confianca: "ALTA", intencao: "RESPOSTA", faltando: ["fornecedorNome"] };
    const fornecedor = acharFornecedor(texto, apoio.fornecedores, true);
    if (!fornecedor) return null;
    return {
      campos: { fornecedorId: fornecedor.valor.fornecedorId, fornecedorNome: fornecedor.valor.nome, produtoIds: todos },
      confianca: fornecedor.confianca,
      intencao: "RESPOSTA",
      faltando: [],
    };
  },
  paraOperacoes(campos) {
    return (campos.produtoIds as string[]).map((produtoId) => ({
      tipo: "VINCULO_FORNECEDOR" as const,
      produtoId,
      fornecedorId: (campos.fornecedorId as string | null) ?? null,
      fornecedorNome: (campos.fornecedorNome as string | null) ?? null,
      principal: true,
    }));
  },
};
