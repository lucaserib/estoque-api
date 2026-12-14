import { humanizarTexto } from "@/lib/textoHumano";
import { conferirTextoParaComprador } from "../protecoes/saida";

export type CategoriaReclamacao = "NAO_RECEBIDO" | "DIFERENTE_OU_DEFEITO" | "OUTRO";

export const HORAS_URGENTE = 24;
export const DIAS_PADRAO = 30;
export const VEZES_PADRAO = 3;

const ROTULO_DA_CATEGORIA: Record<CategoriaReclamacao, string> = {
  NAO_RECEBIDO: "produto não recebido",
  DIFERENTE_OU_DEFEITO: "produto diferente ou com defeito",
  OUTRO: "outro motivo",
};

const ROTULO_DA_RESOLUCAO: Record<string, string> = {
  refund: "o dinheiro de volta",
  product: "receber o produto",
  change_product: "trocar o produto",
  return_product: "devolver o produto",
  partial_refund: "parte do dinheiro de volta",
};

const ROTULO_DA_ACAO: Record<string, string> = {
  send_message_to_complainant: "Responder ao comprador",
  send_message_to_mediator: "Falar com o Mercado Livre",
  refund: "Devolver o dinheiro",
  allow_return: "Aceitar a devolução",
  open_dispute: "Pedir ajuda ao Mercado Livre",
  allow_partial_refund: "Oferecer parte do dinheiro",
  send_potential_shipping: "Informar o envio",
};

export function categoriaDoMotivo(motivoId: string | null): CategoriaReclamacao {
  if (!motivoId) return "OUTRO";
  if (motivoId.startsWith("PNR")) return "NAO_RECEBIDO";
  if (motivoId.startsWith("PDD")) return "DIFERENTE_OU_DEFEITO";
  return "OUTRO";
}

export function rotuloDaCategoria(categoria: CategoriaReclamacao): string {
  return ROTULO_DA_CATEGORIA[categoria];
}

export function rotuloDaResolucao(resolucao: string): string {
  return ROTULO_DA_RESOLUCAO[resolucao] ?? resolucao;
}

export function rotuloDaAcao(acao: string): string {
  return ROTULO_DA_ACAO[acao] ?? acao;
}

export function horasAtePrazo(prazoEm: string | null, agora: Date): number | null {
  if (!prazoEm) return null;
  return Math.round(((new Date(prazoEm).getTime() - agora.getTime()) / 3_600_000) * 10) / 10;
}

export function mensagemPronta(categoria: CategoriaReclamacao, produto: string | null): string {
  const nome = produto ? ` com ${produto}` : "";
  if (categoria === "NAO_RECEBIDO") return "Olá! Sentimos muito que o pedido ainda não chegou. Estamos verificando o envio agora e voltamos a falar com você por aqui assim que tivermos a informação.";
  if (categoria === "DIFERENTE_OU_DEFEITO") return `Olá! Sentimos muito pelo problema${nome}. Pode nos contar o que aconteceu e mandar uma foto por aqui? Assim conseguimos resolver da melhor forma.`;
  return "Olá! Recebemos a sua reclamação e queremos resolver. Pode nos contar um pouco mais sobre o que aconteceu?";
}

export function rascunhoDoCaio(categoria: CategoriaReclamacao, produto: string | null, podeEnviar: boolean): string {
  if (!podeEnviar) return "";
  const produtoSeguro = produto && conferirTextoParaComprador(produto).length === 0 ? produto : null;
  const texto = humanizarTexto(mensagemPronta(categoria, produtoSeguro));
  return conferirTextoParaComprador(texto).length === 0 ? texto : "";
}

export function padraoQueSeRepete(reclamacoes: Array<{ produtoId: string | null; motivoId: string | null; createdAt: Date }>, produtoId: string, motivoId: string, agora: Date): number {
  const desde = agora.getTime() - DIAS_PADRAO * 86_400_000;
  return reclamacoes.filter((r) => r.produtoId === produtoId && r.motivoId === motivoId && r.createdAt.getTime() >= desde).length;
}
