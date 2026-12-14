import { describe, expect, it } from "vitest";
import { classificarIntencao, type TipoIntencao } from "../intencao";

const CASOS: Array<[string, TipoIntencao | null]> = [
  ["quanto vendi hoje?", "NUMERO"],
  ["qual minha margem este mês", "NUMERO"],
  ["qual foi o faturamento de ontem", "NUMERO"],
  ["quanto lucrei na semana", "NUMERO"],
  ["quais os produtos mais vendidos", "NUMERO"],
  ["por que as vendas caíram?", "NUMERO"],
  ["compara novembro com outubro", "NUMERO"],
  ["o que eu preciso comprar essa semana", "NUMERO"],
  ["quais produtos vão acabar", "NUMERO"],
  ["quanto tenho de capital parado", "NUMERO"],
  ["como está o ads, tá dando lucro?", "NUMERO"],
  ["qual o ticket médio", "NUMERO"],
  ["quanto gastei de frete", "NUMERO"],
  ["responde as perguntas em aberto", "ORDEM"],
  ["Nina, responde as perguntas de hoje", "ORDEM"],
  ["pede pra equipe cuidar das perguntas", "ORDEM"],
  ["faz o resumo do dia", "ORDEM"],
  ["manda a nina responder a pergunta da garrafa", "ORDEM"],
  ["resolve as perguntas sem resposta", "ORDEM"],
  ["coloca a equipe para responder", "ORDEM"],
  ["monta o resumo de hoje", "ORDEM"],
  ["responda as mensagens de pós-venda", "ORDEM"],
  ["cuida das perguntas do fim de semana", "ORDEM"],
  ["baixa o preço da garrafa para 69,90", "ACAO"],
  ["muda o preço do anúncio da luminária", "ACAO"],
  ["pausa o ads da garrafa", "ACAO"],
  ["faz um pedido de compra para o fornecedor", "ACAO"],
  ["cria um pedido de compra da luminária", "ACAO"],
  ["reescreve a descrição do anúncio", "ACAO"],
  ["completa a ficha da garrafa", "ACAO"],
  ["envia estoque pro full", "ACAO"],
  ["aumenta o preço em 5%", "ACAO"],
  ["ajusta o preço da caneca", "ACAO"],
  ["pausa a campanha de ads", "ACAO"],
  ["como eu conecto o mercado livre?", "AJUDA"],
  ["onde coloco o custo do produto", "AJUDA"],
  ["o que é o estoque full", "AJUDA"],
  ["pra que serve o fornecedor principal", "AJUDA"],
  ["como faço para baixar o preço?", "AJUDA"],
  ["não consigo ver a equipe ia", "AJUDA"],
  ["como cancelo a assinatura", "AJUDA"],
  ["onde fica a reposição", "AJUDA"],
  ["o que significa margem negativa", "AJUDA"],
  ["como convido alguém da equipe", "AJUDA"],
  ["me ajuda a usar o skubo", "AJUDA"],
  ["como ligo a nina", "AJUDA"],
  ["quero configurar minha loja", "CONFIGURAR"],
  ["vamos terminar a configuração", "CONFIGURAR"],
  ["quero cadastrar os custos que faltam", "CONFIGURAR"],
  ["me mostra as pendências de cadastro", "CONFIGURAR"],
  ["preencher o que falta na loja", "CONFIGURAR"],
  ["continuar configurando", "CONFIGURAR"],
  ["R$ 32,50", null],
  ["não sei", null],
  ["pular", null],
  ["sim", null],
  ["32", null],
  ["Aurora Importados", null],
  ["15 dias", null],
  ["6%", null],
  ["ok", null],
  ["depois eu vejo", null],
];

describe("intenção da mensagem ao Kubo", () => {
  it("tem pelo menos 60 frases na tabela", () => {
    expect(CASOS.length).toBeGreaterThanOrEqual(60);
  });

  it.each(CASOS)("%s → %s", (frase, esperado) => {
    expect(classificarIntencao(frase)?.tipo ?? null).toBe(esperado);
  });
});
