import { z } from "zod";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, idSchema, intencaoSemValor, nomeSchema, reais } from "./comum";
import type { ItemNfePendenteFila } from "../dados";
import { cortar } from "../formato";

export const tipoVinculoNfe: TipoPergunta = {
  chave: "vinculo-nfe",
  titulo: "Item da nota de compra sem produto",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 6,
  textoPadrao: "Na nota da {fornecedor} veio \"{item}\" por {valor} a unidade. Qual produto é esse?",
  botoesPadrao: { novo: "Cadastrar como produto novo", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["fornecedor", "item", "valor"],
  gerar(dados) {
    return dados.itensNfePendentes.slice(0, 15).map((item: ItemNfePendenteFila) => ({
      chave: `vinculo-nfe:${item.id}`,
      tipo: "vinculo-nfe" as const,
      critica: false,
      relevancia: 0.5,
      prioridade: 0,
      alvo: { fornecedorId: item.fornecedorId },
      variaveis: { fornecedor: item.fornecedorNome, item: cortar(item.descricao, 80), valor: reais(item.custoUnitarioCentavos) },
      apoio: { item, sugestoes: item.sugestoes },
    }));
  },
  botoes(pergunta, rotulos) {
    const sugestoes = (pergunta.apoio.sugestoes as Array<{ produtoId: string; nome: string; sku: string }>) ?? [];
    return [
      ...sugestoes.map((s) => ({ id: `produto-${s.produtoId}`, rotulo: `${cortar(s.nome, 40)} (${s.sku})`, acao: "RESPONDER" as const, campos: { produtoId: s.produtoId } })),
      { id: "novo", rotulo: rotulos.novo ?? "Cadastrar como produto novo", acao: "RESPONDER", campos: { novoProduto: true } },
      ...botoesFinais(rotulos, false),
    ];
  },
  campos() {
    return [campo("produtoId", "Produto", "produto")];
  },
  esquema: z.union([
    z.object({ produtoId: idSchema }),
    z.object({ novoProduto: z.literal(true), nome: nomeSchema.optional(), sku: z.string().trim().min(1).max(80).optional() }),
  ]) as unknown as z.ZodType<Record<string, unknown>>,
  interpretarPorRegra(texto) {
    return intencaoSemValor(texto);
  },
  paraOperacoes(campos, pergunta) {
    const item = pergunta.apoio.item as ItemNfePendenteFila;
    const produtoId = campos.produtoId as string | undefined;
    if (!produtoId) {
      return [
        {
          tipo: "PRODUTO_NOVO",
          nome: (campos.nome as string | undefined) ?? cortar(item.descricao, 120),
          sku: (campos.sku as string | undefined) ?? (item.codigoNoFornecedor || `NF-${item.id.slice(0, 8)}`),
          custoCentavos: item.custoUnitarioCentavos,
          itemNfeId: item.id,
          fornecedorId: item.fornecedorId,
          codigoNoFornecedor: item.codigoNoFornecedor,
          multiplicador: item.multiplicador,
          ean: item.ean,
        },
      ];
    }
    return [
      { tipo: "CUSTO", produtoId, custoMedio: item.custoUnitarioCentavos },
      {
        tipo: "VINCULO_FORNECEDOR",
        produtoId,
        fornecedorId: item.fornecedorId,
        precoCentavos: item.custoUnitarioCentavos,
        multiplicador: item.multiplicador,
        codigoNoFornecedor: item.codigoNoFornecedor,
        principal: true,
      },
      ...(item.ean ? [{ tipo: "EAN" as const, produtoId, ean: item.ean, seVazio: true }] : []),
      { tipo: "ITEM_NFE_RESOLVIDO" as const, itemNfeId: item.id, produtoId },
    ];
  },
};
