import type { ConfiguracaoEquipeIa, PerguntaMl } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { removerDadosPessoais } from "@/modules/ia/seguranca";
import type { AnuncioNoMl, ClienteMl } from "../clienteMl";
import { aprendizadosAtivos } from "../aprendizados";
import { normalizar } from "./classes";
import { fatosDoAnuncio, fatosDoAnuncioLido, semRepetir } from "../conhecimento/fatos";
import { buscar } from "../conhecimento/busca";
import type { Fato } from "../conhecimento/tipos";
import { detectarComandoEscondido } from "../protecoes/entrada";

export interface ParRespondido {
  pergunta: string;
  resposta: string;
}

export interface ContextoResposta {
  pergunta: string;
  anuncio: Omit<AnuncioNoMl, "itemId" | "status" | "fotos">;
  respondidas: ParRespondido[];
  regrasLoja: string | null;
  aprendizados: string[];
  tom: string;
  limite: number;
  fatos: Fato[];
}

export function fatosCitaveis(contexto: ContextoResposta): Fato[] {
  const todos = semRepetir([
    ...contexto.fatos,
    ...fatosDoAnuncioLido(contexto.anuncio),
    ...contexto.respondidas.map((par, indice) => ({ id: `respondida:${indice}`, rotulo: `Já respondido: ${par.pergunta.slice(0, 160)}`, valor: par.resposta, fonte: "RESPOSTA_APROVADA" as const })),
    ...(contexto.regrasLoja ? [{ id: "loja:regras", rotulo: "Regras da loja", valor: contexto.regrasLoja, fonte: "POLITICA" as const }] : []),
    ...contexto.aprendizados.map((regra, indice) => ({ id: `aprendizado:${indice}`, rotulo: "Aprendizado da loja", valor: regra, fonte: "POLITICA" as const })),
  ]);
  return todos.filter((fato) => !detectarComandoEscondido(`${fato.rotulo} ${fato.valor}`).suspeito);
}

async function memoriaDaLoja(contaId: string, pergunta: string): Promise<Fato[]> {
  const trechos = await buscar(contaId, pergunta, ["MEMORIA_LOJA"], 4).catch(() => []);
  return trechos
    .filter((trecho) => trecho.origemTipo !== "POLITICA")
    .map((trecho, indice) => ({ id: `memoria:${indice}`, rotulo: trecho.titulo.slice(0, 160), valor: trecho.texto.slice(0, 800), fonte: "RESPOSTA_APROVADA" as const }));
}

const PALAVRAS_VAZIAS = new Set(["a", "o", "e", "de", "da", "do", "em", "no", "na", "que", "um", "uma", "para", "pra", "com", "se", "ele", "ela", "voce", "voces", "tem", "ola", "bom", "dia", "boa", "tarde", "noite"]);

function palavras(texto: string): Set<string> {
  return new Set(normalizar(texto).split(/[^a-z0-9]+/).filter((p) => p.length >= 2 && !PALAVRAS_VAZIAS.has(p)));
}

export function maisParecidas(pergunta: string, lista: ParRespondido[], quantidade = 5): ParRespondido[] {
  const alvo = palavras(pergunta);
  return lista
    .map((par) => {
      const outras = palavras(par.pergunta);
      const comuns = [...alvo].filter((p) => outras.has(p)).length;
      const uniao = new Set([...alvo, ...outras]).size || 1;
      return { par, pontos: comuns / uniao };
    })
    .filter((item) => item.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, quantidade)
    .map((item) => item.par);
}

export class AnuncioIndisponivelError extends Error {
  constructor() {
    super("Não consegui ler o anúncio no Mercado Livre.");
    this.name = "AnuncioIndisponivelError";
  }
}

export async function montarContextoDaPergunta(
  pergunta: Pick<PerguntaMl, "contaId" | "mercadoLivreAccountId" | "mlItemId" | "texto" | "id">,
  config: Pick<ConfiguracaoEquipeIa, "regrasLoja" | "tom">,
  cliente: ClienteMl
): Promise<ContextoResposta> {
  const anuncio = await cliente.lerAnuncio(pergunta.mercadoLivreAccountId, pergunta.mlItemId);
  if (!anuncio) throw new AnuncioIndisponivelError();
  const respondidas = await prisma.perguntaMl.findMany({
    where: { contaId: pergunta.contaId, mlItemId: pergunta.mlItemId, status: "ANSWERED", resposta: { not: null }, texto: { not: null }, id: { not: pergunta.id } },
    orderBy: { respondidaEm: "desc" },
    take: 60,
    select: { texto: true, resposta: true },
  });
  const pares = removerDadosPessoais(respondidas.map((r) => ({ pergunta: r.texto ?? "", resposta: r.resposta ?? "" })));
  const { itemId: _item, status: _status, ...doAnuncio } = anuncio;
  void _item;
  void _status;
  return {
    pergunta: pergunta.texto ?? "",
    anuncio: doAnuncio,
    respondidas: maisParecidas(pergunta.texto ?? "", pares, 5),
    regrasLoja: config.regrasLoja,
    aprendizados: (await aprendizadosAtivos(pergunta.contaId, "nina")).map((a) => a.regra),
    tom: config.tom,
    limite: 2000,
    fatos: semRepetir([
      ...(await fatosDoAnuncio(pergunta.contaId, pergunta.mlItemId, { paraComprador: true, anuncio: doAnuncio })),
      ...(await memoriaDaLoja(pergunta.contaId, pergunta.texto ?? "")),
    ]),
  };
}
