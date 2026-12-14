import type { AnuncioNoMl } from "../clienteMl";
import { conferirTextoParaComprador } from "../protecoes/saida";

export const DESCRICAO_MINIMA = 160;
export const FOTOS_MINIMAS = 3;
export const TITULO_MINIMO = 25;
export const LIMITE_DESCRICAO = 5000;
const MAX_RESPOSTAS = 5;

export interface ProblemasDaFicha {
  descricaoCurta: boolean;
  poucasFotos: boolean;
  tituloCurto: boolean;
}

export function problemasDaFicha(anuncio: AnuncioNoMl): ProblemasDaFicha {
  return {
    descricaoCurta: anuncio.descricao.trim().length < DESCRICAO_MINIMA,
    poucasFotos: anuncio.fotos < FOTOS_MINIMAS,
    tituloCurto: anuncio.titulo.trim().length < TITULO_MINIMO,
  };
}

function seguro(texto: string): boolean {
  return conferirTextoParaComprador(texto).length === 0;
}

function contem(texto: string, trecho: string): boolean {
  return texto.toLowerCase().includes(trecho.toLowerCase());
}

export function descricaoPorFatos(anuncio: AnuncioNoMl, respostas: Array<{ pergunta: string; resposta: string }>, aviso: string | null): string {
  const atual = anuncio.descricao.trim();
  const secoes: string[] = [];
  const ficha = anuncio.atributos.filter((a) => a.nome && a.valor && seguro(`${a.nome}: ${a.valor}`) && !contem(atual, `${a.nome}: ${a.valor}`)).slice(0, 25);
  if (ficha.length > 0 && !contem(atual, "Ficha técnica")) secoes.push(["Ficha técnica", ...ficha.map((a) => `${a.nome}: ${a.valor}`)].join("\n"));
  if (anuncio.garantia && seguro(anuncio.garantia) && !contem(atual, anuncio.garantia)) secoes.push(anuncio.garantia);
  const novas = respostas.filter((r) => r.pergunta.trim() && r.resposta.trim() && seguro(`${r.pergunta} ${r.resposta}`) && !contem(atual, r.resposta.trim())).slice(0, MAX_RESPOSTAS);
  if (novas.length > 0) secoes.push(["Perguntas frequentes", ...novas.map((r) => `${r.pergunta.trim()}\n${r.resposta.trim()}`)].join("\n\n"));
  const avisoLimpo = aviso?.trim() && seguro(aviso) && !contem(atual, aviso.trim()) ? aviso.trim() : null;
  if (!avisoLimpo && (secoes.length === 0 || (atual.length >= DESCRICAO_MINIMA && !aviso))) return "";
  const partes = [avisoLimpo, atual || null, ...secoes].filter((p): p is string => Boolean(p));
  return partes.join("\n\n").replace(/[—–]/g, "-").slice(0, LIMITE_DESCRICAO);
}
