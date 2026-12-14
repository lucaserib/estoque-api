import { prisma } from "@/lib/prisma";
import type { AnuncioNoMl } from "../clienteMl";
import type { Fato } from "./tipos";

const NOME_DA_POLITICA: Record<string, string> = {
  TROCA: "Troca e devolução",
  GARANTIA: "Garantia",
  NOTA_FISCAL: "Nota fiscal",
  HORARIO: "Horário de atendimento",
  ENVIO: "Envio",
  OUTRA: "Outra regra da loja",
};

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }).replace(/ /g, " ");
}

function unidades(quantidade: number): string {
  return `${quantidade} ${quantidade === 1 ? "unidade" : "unidades"}`;
}

type AnuncioLido = Omit<AnuncioNoMl, "itemId" | "status" | "fotos">;

export function semRepetir(fatos: Fato[]): Fato[] {
  const vistos = new Set<string>();
  return fatos.filter((fato) => (vistos.has(fato.id) ? false : (vistos.add(fato.id), true)));
}

export function fatosDoAnuncioLido(anuncio: AnuncioLido): Fato[] {
  const fatos: Fato[] = [{ id: "anuncio:titulo", rotulo: "Título do anúncio", valor: anuncio.titulo, fonte: "ANUNCIO" }];
  anuncio.atributos.forEach((atributo, indice) => fatos.push({ id: `atributo:${indice}`, rotulo: atributo.nome, valor: atributo.valor, fonte: "ANUNCIO" }));
  if (anuncio.descricao) fatos.push({ id: "anuncio:descricao", rotulo: "Descrição do anúncio", valor: anuncio.descricao.slice(0, 3_000), fonte: "ANUNCIO" });
  if (anuncio.garantia) fatos.push({ id: "anuncio:garantia", rotulo: "Garantia", valor: anuncio.garantia, fonte: "ANUNCIO" });
  anuncio.variacoes.forEach((variacao, indice) => fatos.push({ id: `variacao:${indice}`, rotulo: `Variação ${variacao.nome}`, valor: unidades(variacao.estoque), fonte: "ESTOQUE" }));
  fatos.push({ id: "anuncio:estoque", rotulo: "Estoque vendável", valor: unidades(anuncio.estoqueVendavel), fonte: "ESTOQUE" });
  fatos.push({ id: "anuncio:frete", rotulo: "Frete", valor: anuncio.frete.gratis ? "frete grátis" : "frete pago pelo comprador", fonte: "FRETE" });
  if (anuncio.disponibilidade) fatos.push({ id: "anuncio:disponibilidade", rotulo: "Disponibilidade", valor: anuncio.disponibilidade, fonte: "ANUNCIO" });
  return fatos;
}

export async function fatosDaLoja(contaId: string): Promise<Fato[]> {
  const politicas = await prisma.politicaLoja.findMany({ where: { contaId }, orderBy: { tipo: "asc" } });
  return politicas.map((p) => ({ id: `politica:${p.tipo}`, rotulo: NOME_DA_POLITICA[p.tipo] ?? p.tipo, valor: p.texto, fonte: "POLITICA" as const }));
}

export async function fatosDoAnuncio(contaId: string, mlItemId: string, opcoes: { paraComprador: boolean; anuncio: AnuncioLido | null }): Promise<Fato[]> {
  const linha = await prisma.produtoMercadoLivre.findFirst({
    where: { mlItemId, mercadoLivreAccount: { userId: contaId } },
    select: {
      mlTitle: true,
      mlPrice: true,
      mlAvailableQuantity: true,
      mlFreeShipping: true,
      mlFullDisponivel: true,
      mlLogisticType: true,
      produto: { select: { nome: true, marca: true, pesoGramas: true, alturaCm: true, larguraCm: true, comprimentoCm: true, custoMedio: true } },
    },
  });
  const fatos: Fato[] = [];
  if (linha) {
    fatos.push({ id: "anuncio:titulo", rotulo: "Título do anúncio", valor: linha.mlTitle, fonte: "ANUNCIO" });
    fatos.push({ id: "anuncio:preco", rotulo: "Preço", valor: reais(linha.mlPrice), fonte: "ANUNCIO" });
    const estoque = opcoes.anuncio?.estoqueVendavel ?? linha.mlAvailableQuantity;
    fatos.push({ id: "anuncio:estoque", rotulo: "Estoque vendável", valor: unidades(estoque), fonte: "ESTOQUE" });
    fatos.push({ id: "anuncio:frete", rotulo: "Frete", valor: (opcoes.anuncio?.frete.gratis ?? linha.mlFreeShipping) ? "frete grátis" : "frete pago pelo comprador", fonte: "FRETE" });
    const produto = linha.produto;
    if (produto?.marca) fatos.push({ id: "produto:marca", rotulo: "Marca", valor: produto.marca, fonte: "PRODUTO" });
    if (produto?.pesoGramas) fatos.push({ id: "produto:peso", rotulo: "Peso", valor: `${produto.pesoGramas} g`, fonte: "PRODUTO" });
    if (produto?.alturaCm) fatos.push({ id: "produto:altura", rotulo: "Altura", valor: `${produto.alturaCm} cm`, fonte: "PRODUTO" });
    if (produto?.larguraCm) fatos.push({ id: "produto:largura", rotulo: "Largura", valor: `${produto.larguraCm} cm`, fonte: "PRODUTO" });
    if (produto?.comprimentoCm) fatos.push({ id: "produto:comprimento", rotulo: "Comprimento", valor: `${produto.comprimentoCm} cm`, fonte: "PRODUTO" });
    if (!opcoes.paraComprador && produto?.custoMedio !== null && produto?.custoMedio !== undefined) {
      fatos.push({ id: "produto:custo", rotulo: "Custo médio", valor: reais(produto.custoMedio), fonte: "PRODUTO" });
    }
  }
  return semRepetir([...fatos, ...(opcoes.anuncio ? fatosDoAnuncioLido(opcoes.anuncio) : []), ...(await fatosDaLoja(contaId))]);
}
