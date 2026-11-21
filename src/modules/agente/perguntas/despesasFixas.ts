import { z } from "zod";
import { lerDinheiro, normalizar, trocarNumerosPorExtenso } from "../interpretacao/regras";
import { PAPEIS_DONO, type TipoPergunta } from "../tipos";
import { botoesFinais, campo, centavosSchema, intencaoSemValor, perguntaDaConta } from "./comum";

export interface DespesaLida {
  descricao: string;
  valorCentavos: number;
}

export function lerDespesas(texto: string): DespesaLida[] {
  const trechos = texto
    .split(/[;\n]|,(?!\d{2}\b)|\s+e\s+(?=[a-zà-ú])/i)
    .map((t) => t.trim())
    .filter(Boolean);
  const despesas: DespesaLida[] = [];
  for (const trecho of trechos) {
    const dinheiro = lerDinheiro(trecho);
    if (!dinheiro || dinheiro.valor <= 0) continue;
    const descricao = trocarNumerosPorExtenso(trecho)
      .replace(/r\$\s*[\d.,]+|[\d.,]+\s*(mil|k|reais|real|conto|contos)?/g, " ")
      .replace(/\b(de|do|da|por mes|mensal|todo mes|pago|pagamos|uns|umas|mais ou menos|reais|real)\b/g, " ")
      .replace(/[^a-z\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (descricao.length < 3) continue;
    despesas.push({ descricao: descricao.charAt(0).toUpperCase() + descricao.slice(1), valorCentavos: dinheiro.valor });
  }
  return despesas;
}

export const tipoDespesasFixas: TipoPergunta = {
  chave: "despesas-fixas",
  titulo: "Despesas fixas",
  papeis: PAPEIS_DONO,
  pesoPadrao: 4,
  textoPadrao: "Quais contas fixas a loja paga todo mês? Exemplo: aluguel 2.000, salário 3.500, Bling 120.",
  botoesPadrao: { pular: "Pular por agora" },
  variaveisDisponiveis: [],
  respostaUnica: true,
  gerar(dados) {
    const etapa = dados.etapas.find((e) => e.id === 9);
    if (etapa?.status === "feito" || dados.despesasFixas > 0) return [];
    return [perguntaDaConta("despesas-fixas", { critica: false, relevancia: 0.5 })];
  },
  botoes(_pergunta, rotulos) {
    return botoesFinais(rotulos, false);
  },
  campos() {
    return [campo("descricao", "Despesa", "texto"), campo("valorCentavos", "Valor por mês", "dinheiro")];
  },
  esquema: z.object({
    despesas: z
      .array(z.object({ descricao: z.string().trim().min(2).max(120), valorCentavos: centavosSchema }))
      .min(1)
      .max(15),
  }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const despesas = lerDespesas(texto);
    if (despesas.length === 0) return null;
    const numeros = (normalizar(texto).match(/\d+/g) ?? []).length;
    return { campos: { despesas }, confianca: numeros > despesas.length * 2 ? "BAIXA" : "MEDIA", intencao: "RESPOSTA", faltando: [] };
  },
  paraOperacoes(campos) {
    return (campos.despesas as DespesaLida[]).map((d) => ({ tipo: "DESPESA_FIXA" as const, descricao: d.descricao, valorCentavos: d.valorCentavos }));
  },
};
