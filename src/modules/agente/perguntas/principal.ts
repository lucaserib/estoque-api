import { z } from "zod";
import { acharFornecedor } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, idSchema, intencaoSemValor, maisRelevantes, perguntaDeProduto } from "./comum";

type Vinculado = { id: string; nome: string };

export const tipoPrincipal: TipoPergunta = {
  chave: "principal",
  titulo: "Fornecedor principal",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 5,
  textoPadrao: "Qual destes é o fornecedor principal do {produto}?",
  botoesPadrao: { ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["produto", "sku", "n"],
  gerar(dados) {
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_FORNECEDOR_PRINCIPAL"));
    return maisRelevantes(dados, candidatos).map((produto) =>
      perguntaDeProduto("principal", dados, produto, {
        critica: false,
        apoio: { vinculados: produto.fornecedores.map((f) => ({ id: f.fornecedorId, nome: f.nome })) },
      })
    );
  },
  botoes(pergunta, rotulos) {
    const vinculados = (pergunta.apoio.vinculados as Vinculado[]) ?? [];
    return [
      ...vinculados.map((f) => ({ id: `fornecedor-${f.id}`, rotulo: f.nome, acao: "RESPONDER" as const, campos: { fornecedorId: f.id } })),
      ...botoesFinais(rotulos),
    ];
  },
  campos(pergunta) {
    const vinculados = (pergunta.apoio.vinculados as Vinculado[]) ?? [];
    return [{ nome: "fornecedorId", rotulo: "Fornecedor principal", tipo: "texto", obrigatorio: true, opcoes: vinculados.map((f) => ({ valor: f.id, rotulo: f.nome })) }];
  },
  esquema: z.object({ fornecedorId: idSchema }),
  interpretarPorRegra(texto, pergunta) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const vinculados = (pergunta.apoio.vinculados as Vinculado[]) ?? [];
    const achado = acharFornecedor(texto, vinculados, true);
    if (!achado?.valor.fornecedorId) return null;
    return { campos: { fornecedorId: achado.valor.fornecedorId }, confianca: achado.confianca, intencao: "RESPOSTA", faltando: [] };
  },
  validar(campos, pergunta) {
    const vinculados = (pergunta.apoio.vinculados as Vinculado[]) ?? [];
    return vinculados.some((f) => f.id === campos.fornecedorId)
      ? { erros: [], avisos: [] }
      : { erros: ["Escolha um dos fornecedores já vinculados ao produto."], avisos: [] };
  },
  paraOperacoes(campos, pergunta) {
    return [{ tipo: "PRINCIPAL", produtoId: pergunta.alvo.produtoId!, fornecedorId: campos.fornecedorId as string }];
  },
};
