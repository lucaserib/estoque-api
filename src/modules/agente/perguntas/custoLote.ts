import { z } from "zod";
import { relevanciaDoProduto } from "../dados";
import { PAPEIS_CUSTO, type CampoFormulario, type PerguntaConfiguracao, type TipoPergunta } from "../tipos";
import type { OperacaoAgente } from "../operacoes";
import { ROTULOS_FINAIS, botoesFinais, centavosSchema, intencaoSemValor, lotesDeCustoPorFornecedor, reais } from "./comum";

const MAXIMO_NO_FORMULARIO = 12;

function produtosDaPergunta(pergunta: PerguntaConfiguracao): Array<{ id: string; nome: string; sku: string }> {
  return (pergunta.apoio.produtos as Array<{ id: string; nome: string; sku: string }>) ?? [];
}

export const tipoCustoLote: TipoPergunta = {
  chave: "custo-lote",
  titulo: "Custo de vários produtos do mesmo fornecedor",
  papeis: PAPEIS_CUSTO,
  pesoPadrao: 9,
  textoPadrao: "Estes {n} produtos da {fornecedor} estão sem custo. Você tem a nota de compra? Me manda o XML.",
  botoesPadrao: { lista: "Preencher a lista", xml: "Vou mandar o XML", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["n", "fornecedor"],
  diasDoPuloAoConfirmar: 1,
  gerar(dados) {
    return lotesDeCustoPorFornecedor(dados).map((lote) => {
      const faturamento = lote.produtos.reduce((s, p) => s + p.faturamento30d, 0);
      const parte = dados.faturamento30dTotal > 0 ? faturamento / dados.faturamento30dTotal : 0;
      return {
        chave: `custo-lote:${lote.fornecedorId}`,
        tipo: "custo-lote" as const,
        critica: true,
        relevancia: Math.max(...lote.produtos.map((p) => relevanciaDoProduto(dados, p))),
        prioridade: 0,
        alvo: { fornecedorId: lote.fornecedorId, produtoIds: lote.produtos.map((p) => p.id) },
        variaveis: { n: lote.produtos.length, fornecedor: lote.fornecedorNome },
        apoio: {
          produtos: lote.produtos.slice(0, MAXIMO_NO_FORMULARIO).map((p) => ({ id: p.id, nome: p.nome, sku: p.sku })),
          impacto:
            faturamento > 0
              ? `Juntos foram ${Math.round(parte * 100)}% do faturamento dos últimos 30 dias (${reais(faturamento)}), e o lucro desse período aparece maior do que é.`
              : null,
        },
      };
    });
  },
  botoes(_pergunta, rotulos) {
    return [
      { id: "lista", rotulo: rotulos.lista ?? "Preencher a lista", acao: "FORMULARIO" },
      { id: "xml", rotulo: rotulos.xml ?? "Vou mandar o XML", acao: "CONFIRMAR_SEM_GRAVAR" },
      ...botoesFinais(rotulos),
    ];
  },
  campos(pergunta): CampoFormulario[] {
    return produtosDaPergunta(pergunta).map((p) => ({
      nome: `custo_${p.id}`,
      rotulo: `${p.nome} (custo por unidade)`,
      tipo: "dinheiro",
      obrigatorio: false,
    }));
  },
  esquema: z.record(z.string().regex(/^custo_/), centavosSchema),
  interpretarPorRegra(texto) {
    return intencaoSemValor(texto);
  },
  validar(campos) {
    return { erros: Object.keys(campos).length === 0 ? ["Preencha o custo de pelo menos um produto."] : [], avisos: [] };
  },
  paraOperacoes(campos, pergunta) {
    const validos = new Set(produtosDaPergunta(pergunta).map((p) => p.id));
    return Object.entries(campos).flatMap(([nome, valor]): OperacaoAgente[] => {
      const produtoId = nome.replace(/^custo_/, "");
      return validos.has(produtoId) && typeof valor === "number" ? [{ tipo: "CUSTO", produtoId, custoMedio: valor }] : [];
    });
  },
};
