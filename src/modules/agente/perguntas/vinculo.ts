import Fuse from "fuse.js";
import { z } from "zod";
import { podeEditar } from "@/lib/permissoes";
import type { AnuncioSemProduto, DadosFila } from "../dados";
import { lerIntencao, normalizar, numerosDoTexto } from "../interpretacao/regras";
import { cortar } from "../formato";
import { PAPEIS_PRODUTO, type BotaoResposta, type PerguntaConfiguracao, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, idSchema, intencaoSemValor, nomeSchema } from "./comum";

type Sugestao = AnuncioSemProduto["sugestoes"][number];

export function relevanciaDoAnuncio(dados: DadosFila, anuncio: AnuncioSemProduto): number {
  const maior = Math.max(1, ...dados.anunciosSemProduto.map((a) => a.vendas90d));
  return Math.max(0.05, anuncio.vendas90d / maior);
}

export function perguntaDeAnuncio(
  tipo: "vinculo" | "produto-faltando",
  dados: DadosFila,
  anuncio: AnuncioSemProduto
): PerguntaConfiguracao {
  return {
    chave: `${tipo}:${anuncio.anuncioId}`,
    tipo,
    critica: anuncio.vendas90d > 0,
    relevancia: relevanciaDoAnuncio(dados, anuncio),
    prioridade: 0,
    alvo: { anuncioId: anuncio.anuncioId },
    variaveis: { titulo: cortar(anuncio.titulo, 80), sku: anuncio.sku ?? anuncio.mlItemId, n: anuncio.vendas90d },
    apoio: {
      anuncio: { id: anuncio.anuncioId, titulo: anuncio.titulo, sku: anuncio.sku ?? anuncio.mlItemId, mlItemId: anuncio.mlItemId },
      sugestoes: anuncio.sugestoes.slice(0, 3),
    },
  };
}

export const tipoVinculo: TipoPergunta = {
  chave: "vinculo",
  titulo: "Vínculo de anúncio",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 8,
  textoPadrao: "O anúncio \"{titulo}\" é qual produto?",
  botoesPadrao: { novo: "Nenhum: cadastrar novo", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["titulo", "sku", "n"],
  gerar(dados) {
    return dados.anunciosSemProduto
      .filter((a) => a.sugestoes.length > 0)
      .slice(0, 15)
      .map((anuncio) => perguntaDeAnuncio("vinculo", dados, anuncio));
  },
  botoes(pergunta, rotulos) {
    const sugestoes = (pergunta.apoio.sugestoes as Sugestao[]) ?? [];
    const lista: BotaoResposta[] = sugestoes.map((s) => ({
      id: `produto-${s.produtoId}`,
      rotulo: `${cortar(s.nome, 40)} (${s.sku})${s.unidades > 1 ? ` x${s.unidades}` : ""}`,
      acao: "RESPONDER",
      campos: { produtoId: s.produtoId, unidades: s.unidades },
    }));
    lista.push({ id: "novo", rotulo: rotulos.novo ?? "Nenhum: cadastrar novo", acao: "RESPONDER", campos: { novoProduto: true } });
    return [...lista, ...botoesFinais(rotulos, false)];
  },
  campos() {
    return [campo("produtoId", "Produto", "produto"), campo("unidades", "Unidades por venda", "inteiro", false, "Use mais de 1 quando o anúncio vende um kit do mesmo produto.")];
  },
  esquema: z.union([
    z.object({ produtoId: idSchema, unidades: z.number().int().min(1).max(100).default(1) }),
    z.object({ novoProduto: z.literal(true), nome: nomeSchema.optional(), sku: z.string().trim().min(1).max(80).optional() }),
  ]) as unknown as z.ZodType<Record<string, unknown>>,
  interpretarPorRegra(texto, pergunta) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const sugestoes = (pergunta.apoio.sugestoes as Sugestao[]) ?? [];
    const resposta = lerIntencao(texto);
    if (resposta === "SIM" && sugestoes.length === 1) {
      return { campos: { produtoId: sugestoes[0].produtoId, unidades: sugestoes[0].unidades }, confianca: "ALTA", intencao: "RESPOSTA", faltando: [] };
    }
    if (resposta === "NAO" || /cadastr|novo|nenhum/.test(normalizar(texto))) {
      return { campos: { novoProduto: true }, confianca: "MEDIA", intencao: "RESPOSTA", faltando: [] };
    }
    if (sugestoes.length === 0) return null;
    const fuse = new Fuse(sugestoes, { keys: ["nome", "sku"], includeScore: true, threshold: 0.4, ignoreLocation: true });
    const [melhor] = fuse.search(normalizar(texto));
    if (!melhor || (melhor.score ?? 1) > 0.3) return null;
    const numeros = numerosDoTexto(texto).filter((n) => Number.isInteger(n) && n >= 1 && n <= 100);
    return {
      campos: { produtoId: melhor.item.produtoId, unidades: numeros.length === 1 ? numeros[0] : melhor.item.unidades },
      confianca: "MEDIA",
      intencao: "RESPOSTA",
      faltando: [],
    };
  },
  paraOperacoes(campos, pergunta) {
    const anuncio = pergunta.apoio.anuncio as { id: string; titulo: string; sku: string };
    if (campos.novoProduto) {
      return [
        {
          tipo: "PRODUTO_NOVO",
          nome: (campos.nome as string | undefined) ?? cortar(anuncio.titulo, 120),
          sku: (campos.sku as string | undefined) ?? anuncio.sku,
          anuncioId: anuncio.id,
        },
      ];
    }
    return [{ tipo: "VINCULO_ANUNCIO", anuncioId: anuncio.id, produtoId: campos.produtoId as string, unidades: (campos.unidades as number) ?? 1 }];
  },
};

export function podeCadastrarProduto(papel: Parameters<typeof podeEditar>[0]): boolean {
  return podeEditar(papel, "EDITAR_PRODUTO");
}
