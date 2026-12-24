import { formatBRL } from "@/lib/format";

export const FRASE_DO_PRODUTO = "Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre.";

export function tituloDoSite(): string {
  return `Skubo: ${FRASE_DO_PRODUTO.charAt(0).toLowerCase()}${FRASE_DO_PRODUTO.slice(1, -1)}`;
}

export function descricaoDoProduto(): string {
  return "Veja o que vai faltar, quanto sobra em cada venda e o lucro dos seus anúncios, e conte com uma equipe de IA que espera a sua aprovação.";
}

export function fraseDoPreco(precoMensalCentavos: number): string {
  return `A partir de ${formatBRL(precoMensalCentavos)} por mês.`;
}

export type IdDaFrente = "falta" | "sobra" | "anuncios" | "equipe";

export interface FrenteDoProduto {
  id: IdDaFrente;
  titulo: string;
  resumo: string;
  texto: string;
}

export interface EquipeNaFrase {
  nomes: string;
  plural: boolean;
  foraDoIncluido: number;
}

export function frentesDoProduto(equipe: EquipeNaFrase): FrenteDoProduto[] {
  return [
    {
      id: "falta",
      titulo: "O que vai faltar",
      resumo: "O que vai faltar, antes da próxima compra chegar",
      texto: "A Reposição mostra o que acaba antes da próxima compra chegar, contando o estoque local, o Full e os pedidos em aberto.",
    },
    {
      id: "sobra",
      titulo: "Quanto sobra",
      resumo: "Quanto sobra em cada venda, com tarifa, frete e imposto",
      texto: "O lucro de cada venda, já com tarifa, frete, imposto e o custo do produto.",
    },
    {
      id: "anuncios",
      titulo: "Anúncios com o lucro na conta",
      resumo: "Anúncios e campanhas do Mercado Ads com o lucro na conta",
      texto: "A tela Anúncios mostra quanto cada anúncio pago do Mercado Ads gastou e quanto devolveu de lucro, atualizado todo dia. O Skubo só lê e recomenda: as mudanças você faz no Mercado Livre.",
    },
    {
      id: "equipe",
      titulo: "Uma equipe de IA que espera o seu ok",
      resumo: `${equipe.nomes} na sua equipe de IA, esperando o seu ok`,
      texto: `${equipe.nomes} já ${equipe.plural ? "vêm" : "vem"} na assinatura. O trabalho fica pronto e nada vai para o comprador sem passar por você ou pelo limite que você definiu.`,
    },
  ];
}

export function passoSeguinteDaEquipe(equipe: EquipeNaFrase): string | null {
  if (equipe.foraDoIncluido <= 0) return null;
  return equipe.foraDoIncluido === 1 ? "O outro agente entra nos planos da Equipe IA." : `Os outros ${equipe.foraDoIncluido} agentes entram nos planos da Equipe IA.`;
}
