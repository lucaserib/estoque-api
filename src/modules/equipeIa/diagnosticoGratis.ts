import { prisma } from "@/lib/prisma";
import { AGENTES, type IdAgente } from "./agentes";
import { duracaoCurta, numerosDoDiagnostico } from "./painel";

const DIA_MS = 86_400_000;

export interface ItemDoDiagnostico {
  chave: "perguntas" | "tempo" | "margem" | "ads" | "ruptura" | "reclamacoes";
  agente: IdAgente;
  nomeAgente: string;
  cor: string;
  titulo: string;
  valor: string;
  detalhe: string;
  link: string;
}

export interface DiagnosticoGratis {
  conectado: boolean;
  itens: ItemDoDiagnostico[];
}

function reais(centavos: number): string {
  return `R$ ${(centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordem = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordem.length / 2);
  return ordem.length % 2 ? ordem[meio] : (ordem[meio - 1] + ordem[meio]) / 2;
}

function item(chave: ItemDoDiagnostico["chave"], agente: IdAgente, titulo: string, valor: string, detalhe: string, link: string): ItemDoDiagnostico {
  return { chave, agente, nomeAgente: AGENTES[agente].nome, cor: AGENTES[agente].cor, titulo, valor, detalhe, link };
}

export async function montarDiagnosticoGratis(contaId: string, podeVerCusto: boolean, agora: Date = new Date()): Promise<DiagnosticoGratis> {
  const conectado = (await prisma.mercadoLivreAccount.count({ where: { userId: contaId } })) > 0;
  if (!conectado) return { conectado: false, itens: [] };
  const [semResposta, respondidas, numeros] = await Promise.all([
    prisma.perguntaMl.count({ where: { contaId, status: "UNANSWERED" } }),
    prisma.perguntaMl.findMany({ where: { contaId, status: "ANSWERED", respondidaEm: { gte: new Date(agora.getTime() - 30 * DIA_MS) } }, select: { criadaNoMlEm: true, respondidaEm: true }, take: 500 }),
    numerosDoDiagnostico(contaId, agora),
  ]);
  const itens: ItemDoDiagnostico[] = [];
  if (semResposta > 0) itens.push(item("perguntas", "nina", "Perguntas sem resposta", String(semResposta), "Cada pergunta parada é um comprador esperando.", "/equipe-ia"));
  const tempos = respondidas.filter((p) => p.criadaNoMlEm && p.respondidaEm).map((p) => (p.respondidaEm!.getTime() - p.criadaNoMlEm!.getTime()) / 1000);
  const tempo = mediana(tempos);
  if (tempo !== null) itens.push(item("tempo", "nina", "Tempo até a resposta, mediana de 30 dias", duracaoCurta(tempo), `${tempos.length} ${tempos.length === 1 ? "resposta" : "respostas"} medidas.`, "/equipe-ia"));
  if (numeros.duda?.quantidade) itens.push(item("margem", "duda", "Anúncios vendendo abaixo do custo", String(numeros.duda.quantidade), "Pela margem do anúncio, com tarifa, frete e imposto.", "/anuncios"));
  if (numeros.teo?.quantidade) {
    const comValor = podeVerCusto && numeros.teo.centavos !== undefined;
    itens.push(item("ads", "teo", comValor ? "Gasto de Ads sem lucro em 30 dias" : "Anúncios com Ads sem lucro em 30 dias", comValor ? reais(numeros.teo.centavos!) : String(numeros.teo.quantidade), `${numeros.teo.quantidade} ${numeros.teo.quantidade === 1 ? "anúncio" : "anúncios"} no Mercado Ads.`, "/anuncios"));
  }
  if (numeros.beto?.quantidade) itens.push(item("ruptura", "beto", "Produtos para repor", String(numeros.beto.quantidade), "Pela venda dos últimos dias e o estoque local e no Full.", "/reposicao"));
  if (numeros.caio?.quantidade) itens.push(item("reclamacoes", "caio", "Reclamações abertas", String(numeros.caio.quantidade), "Com prazo do Mercado Livre correndo.", "/equipe-ia"));
  return { conectado: true, itens };
}
