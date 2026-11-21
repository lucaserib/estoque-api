import { z } from "zod";
import { gtinValido } from "@/lib/gtin";
import { lerEan, normalizar } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, intencaoSemValor, maisRelevantes, perguntaDeProduto } from "./comum";

export const tipoEan: TipoPergunta = {
  chave: "ean",
  titulo: "Código de barras",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 2,
  textoPadrao: "Qual o código de barras do {produto}?",
  botoesPadrao: { "nao-tem": "Não tem", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["produto", "sku", "n"],
  diasDoPuloAoConfirmar: 365,
  gerar(dados) {
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_EAN") && p.vendas30d > 0);
    return maisRelevantes(dados, candidatos, 8).map((produto) => perguntaDeProduto("ean", dados, produto, { critica: false }));
  },
  botoes(_pergunta, rotulos) {
    return [{ id: "nao-tem", rotulo: rotulos["nao-tem"] ?? "Não tem", acao: "CONFIRMAR_SEM_GRAVAR" }, ...botoesFinais(rotulos, false)];
  },
  campos() {
    return [campo("ean", "Código de barras (EAN/GTIN)", "ean", true, "8, 12, 13 ou 14 números, embaixo do código de barras.")];
  },
  esquema: z.object({ ean: z.string().regex(/^\d{8,14}$/).refine(gtinValido, "Código de barras inválido.") }),
  interpretarPorRegra(texto) {
    if (/nao tem|sem codigo|nao possui|nao existe/.test(normalizar(texto))) return { campos: {}, confianca: "ALTA", intencao: "CONFIRMAR", faltando: [] };
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const ean = lerEan(texto);
    return ean ? { campos: { ean: ean.valor }, confianca: "ALTA", intencao: "RESPOSTA", faltando: [] } : null;
  },
  paraOperacoes(campos, pergunta) {
    return [{ tipo: "EAN", produtoId: pergunta.alvo.produtoId!, ean: campos.ean as string }];
  },
};
