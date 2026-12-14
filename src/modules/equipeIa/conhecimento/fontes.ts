import { numerosDoTexto } from "../nina/conferencia";
import type { Fato } from "./tipos";

export function conferirFontes(texto: string, fatos: Fato[], citados: string[], pergunta: string): { ok: boolean; semFonte: string[] } {
  const valoresCitados = fatos.filter((fato) => citados.includes(fato.id)).map((fato) => `${fato.rotulo} ${fato.valor}`);
  const comFonte = new Set([...numerosDoTexto(valoresCitados.join(" ")), ...numerosDoTexto(pergunta)]);
  const semFonte = [...new Set(numerosDoTexto(texto))].filter((numero) => !comFonte.has(numero));
  return { ok: semFonte.length === 0, semFonte };
}
