import { z } from "zod";
import { acharFornecedor, lerCaixa, lerDias, lerDinheiro, menorConfianca, normalizar } from "../interpretacao/regras";
import { PAPEIS_PRODUTO, type BotaoResposta, type TipoPergunta } from "../tipos";
import { produtosEmLote } from "./fornecedorLote";
import {
  ROTULOS_FINAIS,
  botoesFinais,
  campo,
  centavosSchema,
  diasSchema,
  idSchema,
  intencaoSemValor,
  maisRelevantes,
  nomeSchema,
  perguntaDeProduto,
} from "./comum";

export const tipoFornecedor: TipoPergunta = {
  chave: "fornecedor",
  titulo: "Fornecedor do produto",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 7,
  textoPadrao: "De quem você compra o {produto}?",
  botoesPadrao: { anterior: "Mesmo do anterior ({valor})", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["produto", "sku", "n"],
  gerar(dados) {
    const emLote = produtosEmLote(dados);
    const candidatos = dados.produtos.filter((p) => !p.isKit && p.pendencias.includes("SEM_FORNECEDOR") && !emLote.has(p.id));
    const sugeridos = dados.fornecedoresMaisUsados.slice(0, 3).map((f) => ({ id: f.id, nome: f.nome }));
    return maisRelevantes(dados, candidatos).map((produto) =>
      perguntaDeProduto("fornecedor", dados, produto, { critica: true, apoio: { sugeridos, custoMedio: produto.custoMedio } })
    );
  },
  botoes(pergunta, rotulos) {
    const lista: BotaoResposta[] = [];
    const anterior = pergunta.apoio.ultimoFornecedor as { id: string; nome: string } | undefined;
    if (anterior) {
      lista.push({
        id: "anterior",
        rotulo: (rotulos.anterior ?? "Mesmo do anterior ({valor})").replace("{valor}", anterior.nome),
        acao: "RESPONDER",
        campos: { fornecedorId: anterior.id },
      });
    }
    for (const fornecedor of (pergunta.apoio.sugeridos as Array<{ id: string; nome: string }>) ?? []) {
      if (fornecedor.id === anterior?.id) continue;
      lista.push({ id: `fornecedor-${fornecedor.id}`, rotulo: fornecedor.nome, acao: "RESPONDER", campos: { fornecedorId: fornecedor.id } });
    }
    return [...lista, ...botoesFinais(rotulos)];
  },
  campos() {
    return [
      campo("fornecedorNome", "Fornecedor", "fornecedor"),
      campo("precoUnitario", "Quanto paga por unidade (opcional)", "dinheiro", false),
      campo("prazoEntregaDias", "Dias para chegar (opcional)", "dias", false),
    ];
  },
  esquema: z
    .object({
      fornecedorId: idSchema.nullable().optional(),
      fornecedorNome: nomeSchema.nullable().optional(),
      precoUnitario: centavosSchema.nullable().optional(),
      multiplicador: z.number().positive().max(100000).optional(),
      prazoEntregaDias: diasSchema.nullable().optional(),
    })
    .refine((c) => Boolean(c.fornecedorId || c.fornecedorNome), { message: "Informe o fornecedor." }),
  interpretarPorRegra(texto, _pergunta, apoio) {
    const intencao = intencaoSemValor(texto);
    if (intencao) return intencao;
    const fornecedor = acharFornecedor(texto, apoio.fornecedores, true);
    if (!fornecedor) return null;
    const campos: Record<string, unknown> = { fornecedorId: fornecedor.valor.fornecedorId, fornecedorNome: fornecedor.valor.nome };
    const confiancas = [fornecedor.confianca];
    const base = normalizar(texto);
    const caixa = lerCaixa(texto);
    if (caixa) {
      campos.precoUnitario = caixa.valor.precoUnitarioCentavos;
      campos.multiplicador = caixa.valor.multiplicador;
    } else if (/r\$|reais|real|conto|pago|paga|custa|por \d/.test(base)) {
      const dinheiro = lerDinheiro(texto.replace(/(chega|entrega|demora|leva)[^,.;]*/gi, ""));
      if (dinheiro) {
        campos.precoUnitario = dinheiro.valor;
        confiancas.push(dinheiro.confianca);
      }
    }
    if (/chega|entrega|demora|leva|prazo|dias|semana/.test(base)) {
      const dias = lerDias(/(chega|entrega|demora|leva|prazo)[^,.;]*/i.exec(texto)?.[0] ?? texto);
      if (dias) {
        campos.prazoEntregaDias = dias.valor;
        confiancas.push(dias.confianca);
      }
    }
    return { campos, confianca: menorConfianca(...confiancas), intencao: "RESPOSTA", faltando: [] };
  },
  validar(campos) {
    const avisos: string[] = [];
    if (typeof campos.prazoEntregaDias === "number" && campos.prazoEntregaDias > 120) avisos.push("Prazo de entrega acima de 120 dias.");
    return { erros: [], avisos };
  },
  paraOperacoes(campos, pergunta) {
    return [
      {
        tipo: "VINCULO_FORNECEDOR",
        produtoId: pergunta.alvo.produtoId!,
        fornecedorId: (campos.fornecedorId as string | null) ?? null,
        fornecedorNome: (campos.fornecedorNome as string | null) ?? null,
        precoCentavos: (campos.precoUnitario as number | null | undefined) ?? null,
        multiplicador: (campos.multiplicador as number | undefined) ?? 1,
        prazoEntregaDias: (campos.prazoEntregaDias as number | null | undefined) ?? null,
        principal: true,
      },
    ];
  },
};
