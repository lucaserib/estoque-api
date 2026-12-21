"use client";

import { createContext, useContext } from "react";
import { paletaDaCena, type PaletaCena } from "../paleta";

export interface IdsDaCena {
  sombra: string;
  sombraLarga: string;
  brilho: string;
  recorte: string;
}

export interface ContextoDaCena {
  paleta: PaletaCena;
  ids: IdsDaCena;
}

const PADRAO: ContextoDaCena = {
  paleta: paletaDaCena("claro", "DIA", null),
  ids: { sombra: "eq-sombra", sombraLarga: "eq-sombra-larga", brilho: "eq-brilho", recorte: "eq-recorte" },
};

export const Contexto = createContext<ContextoDaCena>(PADRAO);

export function useCena(): ContextoDaCena {
  return useContext(Contexto);
}

export function idsDaCena(prefixo: string): IdsDaCena {
  const base = prefixo.replace(/[^a-zA-Z0-9_-]/g, "");
  return { sombra: `${base}-sombra`, sombraLarga: `${base}-sombra-larga`, brilho: `${base}-brilho`, recorte: `${base}-recorte` };
}
