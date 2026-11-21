import { z } from "zod";
import { calcularMargemUnitaria } from "@/lib/margem";
import { lerDinheiro, lerIntencao } from "../interpretacao/regras";
import { PAPEIS_CUSTO, type TipoPergunta } from "../tipos";
import { botoesFinais, campo, centavosSchema, intencaoSemValor, maisRelevantes, perguntaDeProduto, reais } from "./comum";
import { avisosDeCusto } from "./custo";

export const tipoMargemNegativa: TipoPergunta = {
  chave: "margem-negativa",
  titulo: "Margem negativa",
  papeis: PAPEIS_CUSTO,
  pesoPadrao: 8,
  textoPadrao: "O {produto} está saindo com prejuízo de {x} por venda. O custo de {c} está certo?",
  botoesPadrao: { certo: "Está certo", corrigir: "Corrigir custo", pular: "Pular por agora" },
  variaveisDisponiveis: ["produto", "sku", "n", "x", "c"],
  diasDoPuloAoConfirmar: 30,
  gerar(dados) {
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("MARGEM_NEGATIVA") && p.custoMedio != null && p.anuncio);
    return maisRelevantes(dados, candidatos).flatMap((produto) => {
      const margem = calcularMargemUnitaria({
        precoVenda: produto.anuncio!.preco,
        tarifa: produto.anuncio!.tarifa,
        frete: produto.anuncio!.frete,
        custo: produto.custoMedio,
        aliquotaImposto: dados.configuracao.aliquotaImposto,
      });
      if (!margem.completo || margem.margemValor === null || margem.margemValor >= 0) return [];
      return [
        perguntaDeProduto("margem-negativa", dados, produto, {
          critica: true,
          variaveis: { x: reais(Math.abs(margem.margemValor)), c: reais(produto.custoMedio!) },
          apoio: { custoAtual: produto.custoMedio, precoVenda: produto.anuncio!.preco, ultimoCustoCompra: produto.ultimoCustoCompra },
        }),
      ];
    });
  },
  botoes(_pergunta, rotulos) {
    return [
      { id: "certo", rotulo: rotulos.certo ?? "Está certo", acao: "CONFIRMAR_SEM_GRAVAR" },
      { id: "corrigir", rotulo: rotulos.corrigir ?? "Corrigir custo", acao: "FORMULARIO" },
      ...botoesFinais(rotulos, false),
    ];
  },
  campos() {
    return [campo("custoMedio", "Custo certo por unidade", "dinheiro")];
  },
  esquema: z.object({ custoMedio: centavosSchema }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const dinheiro = lerDinheiro(texto);
    if (dinheiro) return { campos: { custoMedio: dinheiro.valor }, confianca: dinheiro.confianca, intencao: "RESPOSTA", faltando: [] };
    if (lerIntencao(texto) === "SIM") return { campos: {}, confianca: "ALTA", intencao: "CONFIRMAR", faltando: [] };
    if (lerIntencao(texto) === "NAO") return { campos: {}, confianca: "ALTA", intencao: "RESPOSTA", faltando: ["custoMedio"] };
    return null;
  },
  validar(campos, pergunta) {
    return { erros: [], avisos: avisosDeCusto(campos.custoMedio as number, pergunta.apoio) };
  },
  paraOperacoes(campos, pergunta) {
    return [{ tipo: "CUSTO", produtoId: pergunta.alvo.produtoId!, custoMedio: campos.custoMedio as number }];
  },
};
