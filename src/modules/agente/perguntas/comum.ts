import { z } from "zod";
import type { DadosFila, ProdutoFila } from "../dados";
import { relevanciaDoProduto } from "../dados";
import { formatarReais } from "../formato";
import { lerIntencao } from "../interpretacao/regras";
import type {
  BotaoResposta,
  CampoFormulario,
  ChaveTipoPergunta,
  PerguntaConfiguracao,
  ResultadoRegra,
  ValorVariavel,
} from "../tipos";

export const MAXIMO_POR_TIPO = 15;

export function perguntaDeProduto(
  tipo: ChaveTipoPergunta,
  dados: DadosFila,
  produto: ProdutoFila,
  extra: {
    critica: boolean;
    variaveis?: Record<string, ValorVariavel>;
    apoio?: Record<string, unknown>;
    sufixo?: string;
  }
): PerguntaConfiguracao {
  return {
    chave: `${tipo}:${produto.id}${extra.sufixo ? `:${extra.sufixo}` : ""}`,
    tipo,
    critica: extra.critica,
    relevancia: relevanciaDoProduto(dados, produto),
    prioridade: 0,
    alvo: { produtoId: produto.id },
    variaveis: {
      produto: produto.nome,
      sku: produto.sku,
      n: produto.vendas30d,
      ...extra.variaveis,
    },
    apoio: {
      produto: { id: produto.id, nome: produto.nome, sku: produto.sku },
      ...extra.apoio,
    },
  };
}

export function perguntaDaConta(
  tipo: ChaveTipoPergunta,
  extra: { critica: boolean; relevancia: number; variaveis?: Record<string, ValorVariavel>; apoio?: Record<string, unknown>; chave?: string }
): PerguntaConfiguracao {
  return {
    chave: extra.chave ?? tipo,
    tipo,
    critica: extra.critica,
    relevancia: extra.relevancia,
    prioridade: 0,
    alvo: {},
    variaveis: extra.variaveis ?? {},
    apoio: extra.apoio ?? {},
  };
}

export function maisRelevantes(dados: DadosFila, produtos: ProdutoFila[], limite = MAXIMO_POR_TIPO): ProdutoFila[] {
  return [...produtos]
    .sort((a, b) => relevanciaDoProduto(dados, b) - relevanciaDoProduto(dados, a) || a.nome.localeCompare(b.nome))
    .slice(0, limite);
}

export function botoesFinais(rotulos: Record<string, string>, incluirNaoSei = true): BotaoResposta[] {
  const lista: BotaoResposta[] = [];
  if (incluirNaoSei) lista.push({ id: "nao-sei", rotulo: rotulos["nao-sei"] ?? "Não sei", acao: "NAO_SEI" });
  lista.push({ id: "pular", rotulo: rotulos.pular ?? "Pular por agora", acao: "PULAR" });
  return lista;
}

export const ROTULOS_FINAIS = { "nao-sei": "Não sei", pular: "Pular por agora" };

export function intencaoSemValor(texto: string): ResultadoRegra | null {
  const intencao = lerIntencao(texto);
  if (intencao === "NAO_SEI") return { campos: {}, confianca: "ALTA", intencao: "NAO_SEI", faltando: [] };
  if (intencao === "PULAR") return { campos: {}, confianca: "ALTA", intencao: "PULAR", faltando: [] };
  if (intencao === "DUVIDA") return { campos: {}, confianca: "ALTA", intencao: "DUVIDA", faltando: [] };
  return null;
}

export function botaoDeValor(id: string, rotulo: string, campos: Record<string, unknown>): BotaoResposta {
  return { id, rotulo, acao: "RESPONDER", campos };
}

export function rotuloComValor(modelo: string | undefined, padrao: string, valor: string): string {
  return (modelo ?? padrao).replace("{valor}", valor);
}

export function reais(centavos: number): string {
  return formatarReais(centavos);
}

export const centavosSchema = z.number().int().min(1).max(100_000_000);
export const diasSchema = z.number().int().min(1).max(365);
export const idSchema = z.string().min(1).max(80);
export const nomeSchema = z.string().trim().min(2).max(160);

export function campo(nome: string, rotulo: string, tipo: CampoFormulario["tipo"], obrigatorio = true, ajuda?: string): CampoFormulario {
  return { nome, rotulo, tipo, obrigatorio, ajuda };
}

export function semFornecedor(produto: ProdutoFila): boolean {
  return produto.pendencias.includes("SEM_FORNECEDOR");
}
