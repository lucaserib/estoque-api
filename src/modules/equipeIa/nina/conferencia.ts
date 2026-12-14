import { humanizarTexto } from "@/lib/textoHumano";
import { conferirTextoParaComprador } from "../protecoes/saida";
import { fatosCitaveis, type ContextoResposta } from "./contexto";

export interface ResultadoConferencia {
  ok: boolean;
  problemas: string[];
}


function normalizarNumero(bruto: string): string {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(bruto)) return String(Number(bruto.replace(/\./g, "").replace(",", ".")));
  if (/^\d+,\d+$/.test(bruto)) return String(Number(bruto.replace(",", ".")));
  if (/^\d+\.\d+$/.test(bruto)) return String(Number(bruto));
  return String(Number(bruto.replace(/[.,]/g, "")));
}

export function numerosDoTexto(texto: string): string[] {
  return (texto.match(/\d+(?:[.,]\d+)*/g) ?? []).map(normalizarNumero);
}

function textoDoContexto(contexto: ContextoResposta): string {
  return JSON.stringify({
    pergunta: contexto.pergunta,
    anuncio: contexto.anuncio,
    respondidas: contexto.respondidas,
    regras: contexto.regrasLoja,
    aprendizados: contexto.aprendizados,
    fatos: fatosCitaveis(contexto).map((fato) => `${fato.rotulo} ${fato.valor}`),
  });
}

export function conferirResposta(texto: string, contexto: ContextoResposta): ResultadoConferencia {
  const problemas: string[] = [];
  const limpo = humanizarTexto(texto ?? "").trim();
  if (!limpo) return { ok: false, problemas: ["resposta vazia"] };
  if (limpo.length > contexto.limite) problemas.push(`passa de ${contexto.limite} caracteres`);
  problemas.push(...conferirTextoParaComprador(limpo));
  const conhecidos = new Set(numerosDoTexto(textoDoContexto(contexto)));
  const inventados = [...new Set(numerosDoTexto(limpo))].filter((numero) => !conhecidos.has(numero));
  if (inventados.length > 0) problemas.push(`cita número que não está no anúncio: ${inventados.join(", ")}`);
  return { ok: problemas.length === 0, problemas };
}
