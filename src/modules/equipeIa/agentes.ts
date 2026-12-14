import type { AcaoPermissao } from "@/lib/permissoes";

export type IdAgente = "kubo" | "nina" | "caio" | "duda" | "teo" | "lia" | "beto";

export interface DefinicaoAgente {
  id: IdAgente;
  nome: string;
  papel: string;
  faz: string;
  nunca: string;
  cor: string;
  corEscura: string;
  disponivel: boolean;
  dependeDoCiclo20: boolean;
  feminino: boolean;
  permissaoAprovar: AcaoPermissao;
  minutosPorTrabalho: number;
}

export const AGENTES: Record<IdAgente, DefinicaoAgente> = {
  kubo: {
    id: "kubo",
    nome: "Kubo",
    papel: "Gerente",
    faz: "Recebe seus pedidos por texto ou áudio, divide entre a equipe e junta tudo no resumo do dia.",
    nunca: "Mudar os limites da equipe, comprar créditos ou falar com fornecedor.",
    cor: "#5B3DF5",
    corEscura: "#3F25CC",
    disponivel: true,
    dependeDoCiclo20: false,
    feminino: false,
    permissaoAprovar: "EQUIPE_IA_APROVAR_ATENDIMENTO",
    minutosPorTrabalho: 5,
  },
  nina: {
    id: "nina",
    nome: "Nina",
    papel: "Atendimento",
    faz: "Responde perguntas dos anúncios e mensagens de pós-venda com a ficha, o estoque e o prazo reais.",
    nunca: "Prometer desconto, prazo fora do anúncio ou contato por fora do Mercado Livre.",
    cor: "#F06A8A",
    corEscura: "#C9405F",
    disponivel: true,
    dependeDoCiclo20: false,
    feminino: true,
    permissaoAprovar: "EQUIPE_IA_APROVAR_ATENDIMENTO",
    minutosPorTrabalho: 4,
  },
  caio: {
    id: "caio",
    nome: "Caio",
    papel: "Reclamações e pedidos",
    faz: "Reúne pedido, envio, mensagens e prazo de cada reclamação e deixa a resposta pronta.",
    nunca: "Reembolsar, aceitar devolução ou abrir mediação.",
    cor: "#2FBF8F",
    corEscura: "#14936A",
    disponivel: true,
    dependeDoCiclo20: false,
    feminino: false,
    permissaoAprovar: "EQUIPE_IA_APROVAR_ATENDIMENTO",
    minutosPorTrabalho: 20,
  },
  duda: {
    id: "duda",
    nome: "Duda",
    papel: "Preço e concorrência",
    faz: "Compara seu preço com a referência do Mercado Livre e com o seu custo, e propõe o preço que ainda dá lucro.",
    nunca: "Baixar preço além da margem mínima ou mexer em anúncio com automatização ligada.",
    cor: "#F5A524",
    corEscura: "#C77E0A",
    disponivel: true,
    dependeDoCiclo20: true,
    feminino: true,
    permissaoAprovar: "EQUIPE_IA_APROVAR_PRECO",
    minutosPorTrabalho: 15,
  },
  teo: {
    id: "teo",
    nome: "Téo",
    papel: "Mercado Ads",
    faz: "Compara o gasto de cada anúncio com o lucro real e sugere pausar, ajustar ou anunciar.",
    nunca: "Aumentar orçamento ou criar campanha.",
    cor: "#B061D9",
    corEscura: "#8A3DB3",
    disponivel: true,
    dependeDoCiclo20: true,
    feminino: false,
    permissaoAprovar: "EQUIPE_IA_APROVAR_PRECO",
    minutosPorTrabalho: 15,
  },
  lia: {
    id: "lia",
    nome: "Lia",
    papel: "Anúncios e catálogo",
    faz: "Acha descrição curta, anúncio com poucas fotos e pergunta que se repete, e reescreve a descrição com os fatos da ficha.",
    nunca: "Pausar, encerrar ou criar anúncio.",
    cor: "#3D8BEB",
    corEscura: "#1F66BF",
    disponivel: true,
    dependeDoCiclo20: false,
    feminino: true,
    permissaoAprovar: "EQUIPE_IA_APROVAR_PRECO",
    minutosPorTrabalho: 20,
  },
  beto: {
    id: "beto",
    nome: "Beto",
    papel: "Estoque e compras",
    faz: "Olha o que vai faltar no local e no Full e deixa o pedido de compra em rascunho.",
    nunca: "Enviar pedido ao fornecedor.",
    cor: "#5A5670",
    corEscura: "#3B3752",
    disponivel: true,
    dependeDoCiclo20: false,
    feminino: false,
    permissaoAprovar: "EQUIPE_IA_APROVAR_COMPRA",
    minutosPorTrabalho: 20,
  },
};

export const IDS_AGENTES = Object.keys(AGENTES) as IdAgente[];
export const AGENTES_DISPONIVEIS: IdAgente[] = IDS_AGENTES.filter((id) => AGENTES[id].disponivel);
export const ESPECIALISTAS_DISPONIVEIS: IdAgente[] = AGENTES_DISPONIVEIS.filter((id) => id !== "kubo");

export function ehAgente(valor: string): valor is IdAgente {
  return (IDS_AGENTES as string[]).includes(valor);
}

export function nomeDoAgente(id: IdAgente, nomes: Record<string, unknown> | null | undefined): string {
  const escolhido = nomes?.[id];
  return typeof escolhido === "string" && escolhido.trim() ? escolhido.trim().slice(0, 14) : AGENTES[id].nome;
}

export function ligadoDoAgente(id: IdAgente, ligado: boolean): string {
  const feminino = AGENTES[id].feminino;
  return ligado ? (feminino ? "Ligada" : "Ligado") : feminino ? "Desligada" : "Desligado";
}

export function artigoDoAgente(id: string): "a" | "o" {
  return ehAgente(id) && !AGENTES[id].feminino ? "o" : "a";
}
