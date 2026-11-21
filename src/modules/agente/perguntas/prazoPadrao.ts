import { z } from "zod";
import { lerDias } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botaoDeValor, botoesFinais, campo, diasSchema, intencaoSemValor, perguntaDaConta } from "./comum";

export const tipoPrazoPadrao: TipoPergunta = {
  chave: "prazo-padrao",
  titulo: "Prazo padrão de reposição",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 4,
  textoPadrao: "Quando não sei o prazo do fornecedor, uso quantos dias? Hoje uso {dias} dias.",
  botoesPadrao: { "7": "7 dias", "15": "15 dias", "30": "30 dias", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["dias"],
  respostaUnica: true,
  gerar(dados) {
    const usaPadrao = dados.produtos.some(
      (p) => !p.isKit && (p.pendencias.includes("SEM_PRAZO_FORNECEDOR") || p.pendencias.includes("SEM_FORNECEDOR"))
    );
    if (!usaPadrao) return [];
    return [perguntaDaConta("prazo-padrao", { critica: false, relevancia: 0.6, variaveis: { dias: dados.configuracao.avgDeliveryDaysPadrao } })];
  },
  botoes(_pergunta, rotulos) {
    return [...[7, 15, 30].map((dias) => botaoDeValor(String(dias), rotulos[String(dias)] ?? `${dias} dias`, { dias })), ...botoesFinais(rotulos)];
  },
  campos() {
    return [campo("dias", "Dias", "dias")];
  },
  esquema: z.object({ dias: diasSchema }),
  interpretarPorRegra(texto) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const dias = lerDias(texto);
    return dias ? { campos: { dias: dias.valor }, confianca: dias.confianca, intencao: "RESPOSTA", faltando: [] } : null;
  },
  validar(campos) {
    return { erros: [], avisos: (campos.dias as number) > 120 ? ["Prazo acima de 120 dias. Confere?"] : [] };
  },
  paraOperacoes(campos) {
    return [{ tipo: "CONFIGURACAO", campos: { avgDeliveryDaysPadrao: campos.dias as number } }];
  },
};
