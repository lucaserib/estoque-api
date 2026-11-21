import { z } from "zod";
import { lerDinheiro } from "../interpretacao/regras";
import { PAPEIS_DONO, type TipoPergunta } from "../tipos";
import { botoesFinais, campo, intencaoSemValor, perguntaDaConta } from "./comum";

export const tipoMeta: TipoPergunta = {
  chave: "meta",
  titulo: "Meta do mês",
  papeis: PAPEIS_DONO,
  pesoPadrao: 3,
  textoPadrao: "Quanto você quer faturar por mês? A meta aparece na Visão geral.",
  botoesPadrao: { pular: "Pular" },
  variaveisDisponiveis: [],
  respostaUnica: true,
  gerar(dados) {
    const etapa = dados.etapas.find((e) => e.id === 10);
    if (etapa?.status === "feito" || dados.configuracao.metaFaturamentoMensal != null) return [];
    return [perguntaDaConta("meta", { critica: false, relevancia: 0.4 })];
  },
  botoes(_pergunta, rotulos) {
    return botoesFinais(rotulos, false);
  },
  campos() {
    return [campo("meta", "Meta de faturamento por mês", "dinheiro")];
  },
  esquema: z.object({ meta: z.number().int().min(10000).max(100_000_000_000) }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const dinheiro = lerDinheiro(texto);
    return dinheiro ? { campos: { meta: dinheiro.valor }, confianca: dinheiro.confianca, intencao: "RESPOSTA", faltando: [] } : null;
  },
  paraOperacoes(campos) {
    return [{ tipo: "CONFIGURACAO", campos: { metaFaturamentoMensal: campos.meta as number } }];
  },
};
