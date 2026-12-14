import { definirModelo, reais, saudacao } from "./tipos";
import { textoLivreSeguro } from "./tarefas";

export type DadosImplantacaoPaga = { nome: string | null; valorCentavos: number; contato: string };

export const implantacaoPaga = definirModelo<DadosImplantacaoPaga>({
  chave: "implantacao-paga",
  categoria: "TRANSACIONAL",
  urgente: false,
  montar: (dados) => ({
    assunto: "Implantação da Equipe IA confirmada",
    preCabecalho: `Pagamento de ${reais(dados.valorCentavos)} confirmado.`,
    corpo: `${saudacao(dados.nome)}\n\nRecebemos o pagamento de **${reais(dados.valorCentavos)}** da implantação da Equipe IA.\n\nA equipe Skubo vai falar com você por **${textoLivreSeguro(dados.contato, 120)}** para marcar a primeira chamada. Nela a gente entende a loja, confere custo, frete e margem dos anúncios principais e liga a Nina com você.`,
    botao: { rotulo: "Abrir a Equipe IA", url: "/equipe-ia" },
    motivo: "Você recebeu este e-mail porque contratou a implantação da Equipe IA.",
  }),
});
