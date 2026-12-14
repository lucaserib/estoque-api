import { definirModelo, saudacao } from "./tipos";
import { textoLivreSeguro } from "./tarefas";

export type DadosResumoEquipe = { nome: string | null; texto: string; acao: { rotulo: string; link: string } | null };

export const resumoEquipe = definirModelo<DadosResumoEquipe>({
  chave: "equipe-resumo",
  categoria: "TRANSACIONAL",
  urgente: false,
  montar: (dados) => ({
    assunto: "Resumo do dia da sua equipe",
    preCabecalho: textoLivreSeguro(dados.texto, 120),
    corpo: `${saudacao(dados.nome)}\n\n${textoLivreSeguro(dados.texto, 1500)}`,
    ...(dados.acao ? { botao: { rotulo: dados.acao.rotulo, url: dados.acao.link } } : { botao: { rotulo: "Abrir a Sala de comando", url: "/equipe-ia" } }),
    motivo: "Você recebeu este e-mail porque ligou o resumo diário da Equipe IA. Dá para desligar em Personalizar, na Sala de comando.",
  }),
});
