import { z } from "zod";
import { acharFornecedor, lerCaixa, lerDias, lerDinheiro, menorConfianca, normalizar } from "../interpretacao/regras";
import { PAPEIS_CUSTO, type TipoPergunta } from "../tipos";
import type { OperacaoAgente } from "../operacoes";
import {
  ROTULOS_FINAIS,
  botaoDeValor,
  botoesFinais,
  campo,
  centavosSchema,
  diasSchema,
  idSchema,
  impactoDoCustoFaltando,
  intencaoSemValor,
  lotesDeCustoPorFornecedor,
  maisRelevantes,
  nomeSchema,
  perguntaDeProduto,
  reais,
  rotuloComValor,
} from "./comum";

const PALAVRAS_PRAZO = /chega|entrega|demora|leva|prazo|dias|semana/;

export function textoDeVendas(vendas30d: number): string {
  if (vendas30d <= 0) return "não vendeu nos últimos 30 dias";
  return vendas30d === 1 ? "vendeu 1 vez em 30 dias" : `vendeu ${vendas30d} vezes em 30 dias`;
}

export function avisosDeCusto(
  custo: number | undefined,
  apoio: Record<string, unknown>
): string[] {
  const avisos: string[] = [];
  if (!custo) return avisos;
  const precoVenda = typeof apoio.precoVenda === "number" ? apoio.precoVenda : null;
  const ultimoPedido = typeof apoio.ultimoCustoCompra === "number" ? apoio.ultimoCustoCompra : null;
  if (precoVenda && custo > precoVenda) avisos.push(`O custo ficou maior que o preço de venda (${reais(precoVenda)}).`);
  if (ultimoPedido && (custo > ultimoPedido * 10 || custo * 10 < ultimoPedido)) {
    avisos.push(`Muito diferente do último pedido de compra (${reais(ultimoPedido)}).`);
  }
  return avisos;
}

export const tipoCusto: TipoPergunta = {
  chave: "custo",
  titulo: "Custo do produto",
  papeis: PAPEIS_CUSTO,
  pesoPadrao: 9,
  textoPadrao: "O {produto} {vendas} e está sem custo. Quanto você paga em cada um?",
  botoesPadrao: { "ultimo-pedido": "{valor} do último pedido", fornecedor: "{valor} do fornecedor", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["produto", "sku", "n", "vendas"],
  gerar(dados) {
    const emLote = new Set(lotesDeCustoPorFornecedor(dados).flatMap((l) => l.produtos.map((p) => p.id)));
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_CUSTO") && !emLote.has(p.id));
    return maisRelevantes(dados, candidatos).map((produto) => {
      const principal = produto.fornecedores.find((f) => f.principal) ?? produto.fornecedores[0];
      return perguntaDeProduto("custo", dados, produto, {
        critica: true,
        variaveis: { vendas: textoDeVendas(produto.vendas30d) },
        apoio: {
          impacto: impactoDoCustoFaltando(dados, produto, produto.ultimoCustoCompra ?? principal?.precoUnitario ?? null),
          ultimoCustoCompra: produto.ultimoCustoCompra,
          precoFornecedor: principal?.precoUnitario ?? null,
          precoVenda: produto.precoVenda ?? produto.anuncio?.preco ?? null,
          temFornecedor: produto.fornecedores.length > 0,
        },
      });
    });
  },
  botoes(pergunta, rotulos) {
    const lista = [];
    const ultimo = pergunta.apoio.ultimoCustoCompra;
    if (typeof ultimo === "number" && ultimo > 0) {
      lista.push(botaoDeValor("ultimo-pedido", rotuloComValor(rotulos["ultimo-pedido"], "{valor} do último pedido", reais(ultimo)), { custoMedio: ultimo }));
    }
    const fornecedor = pergunta.apoio.precoFornecedor;
    if (typeof fornecedor === "number" && fornecedor > 0 && fornecedor !== ultimo) {
      lista.push(botaoDeValor("fornecedor", rotuloComValor(rotulos.fornecedor, "{valor} do fornecedor", reais(fornecedor)), { custoMedio: fornecedor }));
    }
    return [...lista, ...botoesFinais(rotulos)];
  },
  campos(pergunta) {
    const lista = [campo("custoMedio", "Custo por unidade", "dinheiro")];
    if (!pergunta.apoio.temFornecedor) {
      lista.push(campo("fornecedorNome", "De quem você compra (opcional)", "fornecedor", false));
      lista.push(campo("prazoEntregaDias", "Dias para chegar (opcional)", "dias", false));
    }
    return lista;
  },
  esquema: z.object({
    custoMedio: centavosSchema,
    fornecedorId: idSchema.nullable().optional(),
    fornecedorNome: nomeSchema.nullable().optional(),
    prazoEntregaDias: diasSchema.nullable().optional(),
    multiplicador: z.number().positive().max(100000).optional(),
    precoCaixaCentavos: centavosSchema.optional(),
  }),
  interpretarPorRegra(texto, pergunta, apoio) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const caixa = lerCaixa(texto);
    const dinheiro = caixa ? null : lerDinheiro(texto.replace(/(chega|entrega|demora|leva)[^,.;]*?\d+\s*(dias?|d\b|semanas?)/gi, ""));
    if (!caixa && !dinheiro) return null;
    const campos: Record<string, unknown> = caixa
      ? { custoMedio: caixa.valor.precoUnitarioCentavos, multiplicador: caixa.valor.multiplicador, precoCaixaCentavos: caixa.valor.precoCaixaCentavos }
      : { custoMedio: dinheiro!.valor };
    const confiancas = [caixa?.confianca ?? dinheiro?.confianca];
    if (!pergunta.apoio.temFornecedor) {
      const fornecedor = acharFornecedor(texto, apoio.fornecedores);
      if (fornecedor) {
        campos.fornecedorId = fornecedor.valor.fornecedorId;
        campos.fornecedorNome = fornecedor.valor.nome;
        confiancas.push(fornecedor.confianca);
      }
      if (PALAVRAS_PRAZO.test(normalizar(texto))) {
        const trecho = /(chega|entrega|demora|leva|prazo)[^,.;]*/i.exec(texto)?.[0] ?? texto;
        const dias = lerDias(trecho);
        if (dias) {
          campos.prazoEntregaDias = dias.valor;
          confiancas.push(dias.confianca);
        }
      }
    }
    return { campos, confianca: menorConfianca(...confiancas), intencao: "RESPOSTA", faltando: [] };
  },
  validar(campos, pergunta) {
    const avisos = avisosDeCusto(campos.custoMedio as number | undefined, pergunta.apoio);
    if (typeof campos.prazoEntregaDias === "number" && campos.prazoEntregaDias > 120) avisos.push("Prazo de entrega acima de 120 dias.");
    return { erros: [], avisos };
  },
  paraOperacoes(campos, pergunta) {
    const produtoId = pergunta.alvo.produtoId!;
    const operacoes: OperacaoAgente[] = [{ tipo: "CUSTO", produtoId, custoMedio: campos.custoMedio as number }];
    if (campos.fornecedorId || campos.fornecedorNome) {
      operacoes.push({
        tipo: "VINCULO_FORNECEDOR",
        produtoId,
        fornecedorId: (campos.fornecedorId as string | null) ?? null,
        fornecedorNome: (campos.fornecedorNome as string | null) ?? null,
        precoCentavos: campos.custoMedio as number,
        multiplicador: (campos.multiplicador as number | undefined) ?? 1,
        prazoEntregaDias: (campos.prazoEntregaDias as number | null | undefined) ?? null,
        principal: true,
      });
    }
    return operacoes;
  },
};
