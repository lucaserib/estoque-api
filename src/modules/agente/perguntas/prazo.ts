import { z } from "zod";
import { relevanciaDoProduto } from "../dados";
import { lerDias } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type PerguntaConfiguracao, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botaoDeValor, botoesFinais, campo, diasSchema, intencaoSemValor } from "./comum";

export const tipoPrazo: TipoPergunta = {
  chave: "prazo",
  titulo: "Prazo de entrega do fornecedor",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 6,
  textoPadrao: "Quantos dias a {fornecedor} leva para entregar? Vale para os {n} produtos dela que estão sem prazo.",
  botoesPadrao: { "3": "3 dias", "7": "7 dias", "15": "15 dias", "30": "30 dias", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["fornecedor", "n"],
  gerar(dados) {
    const porFornecedor = new Map<string, { nome: string; produtos: string[]; relevancia: number }>();
    for (const produto of dados.produtos) {
      if (produto.isKit || !produto.pendencias.includes("SEM_PRAZO_FORNECEDOR")) continue;
      const principal = produto.fornecedores.find((f) => f.principal);
      if (!principal) continue;
      const atual = porFornecedor.get(principal.fornecedorId) ?? { nome: principal.nome, produtos: [], relevancia: 0 };
      atual.produtos.push(produto.id);
      atual.relevancia = Math.max(atual.relevancia, relevanciaDoProduto(dados, produto));
      porFornecedor.set(principal.fornecedorId, atual);
    }
    return [...porFornecedor.entries()].map(
      ([fornecedorId, grupo]): PerguntaConfiguracao => ({
        chave: `prazo:${fornecedorId}`,
        tipo: "prazo",
        critica: false,
        relevancia: grupo.relevancia,
        prioridade: 0,
        alvo: { fornecedorId, produtoIds: grupo.produtos },
        variaveis: { fornecedor: grupo.nome, n: grupo.produtos.length },
        apoio: { fornecedor: { id: fornecedorId, nome: grupo.nome } },
      })
    );
  },
  botoes(_pergunta, rotulos) {
    return [
      ...[3, 7, 15, 30].map((dias) => botaoDeValor(String(dias), rotulos[String(dias)] ?? `${dias} dias`, { dias })),
      ...botoesFinais(rotulos),
    ];
  },
  campos() {
    return [campo("dias", "Dias para entregar", "dias")];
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
  paraOperacoes(campos, pergunta) {
    return [{ tipo: "PRAZO_FORNECEDOR", fornecedorId: pergunta.alvo.fornecedorId!, dias: campos.dias as number }];
  },
};
