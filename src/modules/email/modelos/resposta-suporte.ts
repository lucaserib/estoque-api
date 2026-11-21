import { definirModelo, saudacao } from "./tipos";
import { textoLivreSeguro } from "./tarefas";

export type DadosRespostaSuporte = { nome: string | null; pergunta: string; resposta: string };

export const respostaSuporte = definirModelo<DadosRespostaSuporte>({
  chave: "resposta-suporte",
  categoria: "TRANSACIONAL",
  urgente: true,
  montar: (dados) => ({
    assunto: "A equipe do Skubo respondeu sua dúvida",
    preCabecalho: textoLivreSeguro(dados.resposta, 120),
    corpo: `${saudacao(dados.nome)}\n\nVocê perguntou:\n\n> ${textoLivreSeguro(dados.pergunta, 600)}\n\nA resposta da equipe:\n\n${textoLivreSeguro(dados.resposta, 4000)}\n\nA mesma resposta está na conversa com o Kubo, dentro do Skubo.`,
    botao: { rotulo: "Abrir o Kubo", url: "/comecar?kubo=ajuda" },
    motivo: "Você recebeu este e-mail porque pediu ajuda à equipe do Skubo.",
  }),
});
