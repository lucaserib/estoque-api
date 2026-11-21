import { z } from "zod";
import { lerDinheiro, normalizar } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, centavosSchema, intencaoSemValor, maisRelevantes, perguntaDeProduto, reais } from "./comum";

export const tipoPreco: TipoPergunta = {
  chave: "preco",
  titulo: "Preço de venda",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 5,
  textoPadrao: "Por quanto você vende o {produto} fora do Mercado Livre?",
  botoesPadrao: { "so-ml": "Só vendo no ML", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["produto", "sku", "n"],
  diasDoPuloAoConfirmar: 90,
  gerar(dados) {
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_PRECO"));
    return maisRelevantes(dados, candidatos).map((produto) =>
      perguntaDeProduto("preco", dados, produto, { critica: true, apoio: { custoMedio: produto.custoMedio } })
    );
  },
  botoes(_pergunta, rotulos) {
    return [{ id: "so-ml", rotulo: rotulos["so-ml"] ?? "Só vendo no ML", acao: "CONFIRMAR_SEM_GRAVAR" }, ...botoesFinais(rotulos)];
  },
  campos() {
    return [campo("precoVenda", "Preço de venda", "dinheiro")];
  },
  esquema: z.object({ precoVenda: centavosSchema }),
  interpretarPorRegra(texto) {
    if (/\bso\b.*\b(ml|mercado livre)\b|nao vendo fora/.test(normalizar(texto))) return { campos: {}, confianca: "ALTA", intencao: "CONFIRMAR", faltando: [] };
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const dinheiro = lerDinheiro(texto);
    return dinheiro ? { campos: { precoVenda: dinheiro.valor }, confianca: dinheiro.confianca, intencao: "RESPOSTA", faltando: [] } : null;
  },
  validar(campos, pergunta) {
    const custo = pergunta.apoio.custoMedio;
    const avisos = typeof custo === "number" && (campos.precoVenda as number) < custo ? [`O preço ficou abaixo do custo (${reais(custo)}).`] : [];
    return { erros: [], avisos };
  },
  paraOperacoes(campos, pergunta) {
    return [{ tipo: "PRECO", produtoId: pergunta.alvo.produtoId!, precoVenda: campos.precoVenda as number }];
  },
};
