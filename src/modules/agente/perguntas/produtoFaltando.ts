import { z } from "zod";
import { lerIntencao, normalizar } from "../interpretacao/regras";
import { cortar } from "../formato";
import { PAPEIS_PRODUTO, type TipoPergunta } from "../tipos";
import { ROTULOS_FINAIS, botoesFinais, campo, nomeSchema } from "./comum";
import { perguntaDeAnuncio } from "./vinculo";

type Anuncio = { id: string; titulo: string; sku: string };

export const tipoProdutoFaltando: TipoPergunta = {
  chave: "produto-faltando",
  titulo: "Produto que falta cadastrar",
  papeis: PAPEIS_PRODUTO,
  pesoPadrao: 6,
  textoPadrao: "Este anúncio vende um produto que não está cadastrado. Cadastro como \"{titulo}\" com SKU {sku}?",
  botoesPadrao: { sim: "Sim", "mudar-nome": "Mudar nome", nao: "Não", ...ROTULOS_FINAIS },
  variaveisDisponiveis: ["titulo", "sku", "n"],
  gerar(dados) {
    return dados.anunciosSemProduto
      .filter((a) => a.sugestoes.length === 0)
      .slice(0, 10)
      .map((anuncio) => perguntaDeAnuncio("produto-faltando", dados, anuncio));
  },
  botoes(pergunta, rotulos) {
    const anuncio = pergunta.apoio.anuncio as Anuncio;
    return [
      { id: "sim", rotulo: rotulos.sim ?? "Sim", acao: "RESPONDER", campos: { nome: cortar(anuncio.titulo, 120), sku: anuncio.sku } },
      { id: "mudar-nome", rotulo: rotulos["mudar-nome"] ?? "Mudar nome", acao: "FORMULARIO" },
      { id: "nao", rotulo: rotulos.nao ?? "Não", acao: "PULAR" },
    ];
  },
  campos() {
    return [campo("nome", "Nome do produto", "texto"), campo("sku", "SKU", "texto")];
  },
  esquema: z.object({ nome: nomeSchema, sku: z.string().trim().min(1).max(80) }),
  interpretarPorRegra(texto, pergunta) {
    const anuncio = pergunta.apoio.anuncio as Anuncio;
    const resposta = lerIntencao(texto);
    if (resposta === "SIM") return { campos: { nome: cortar(anuncio.titulo, 120), sku: anuncio.sku }, confianca: "ALTA", intencao: "RESPOSTA", faltando: [] };
    if (resposta === "NAO" || resposta === "PULAR") return { campos: {}, confianca: "ALTA", intencao: "PULAR", faltando: [] };
    if (resposta === "NAO_SEI" || resposta === "DUVIDA") return { campos: {}, confianca: "ALTA", intencao: resposta, faltando: [] };
    const nome = texto.trim();
    if (nome.length < 3 || nome.length > 160 || /^\d+$/.test(normalizar(nome))) return null;
    return { campos: { nome, sku: anuncio.sku }, confianca: "MEDIA", intencao: "RESPOSTA", faltando: [] };
  },
  paraOperacoes(campos, pergunta) {
    const anuncio = pergunta.apoio.anuncio as Anuncio;
    return [{ tipo: "PRODUTO_NOVO", nome: campos.nome as string, sku: campos.sku as string, anuncioId: anuncio.id }];
  },
};
