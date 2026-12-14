import { ehLinha, type LinhaReceita } from "@/modules/comercial/linhas";

export interface ReferenciaLida {
  linha: LinhaReceita;
  id: string;
  legado: boolean;
}

const PREFIXO_V2 = "skubo:v2:";

export function montarReferencia(linha: LinhaReceita, id: string): string {
  return `${PREFIXO_V2}${linha}:${id}`;
}

export function lerReferencia(texto: string | null | undefined): ReferenciaLida | null {
  const valor = texto?.trim();
  if (!valor) return null;
  if (valor.startsWith(PREFIXO_V2)) {
    const resto = valor.slice(PREFIXO_V2.length);
    const separador = resto.indexOf(":");
    if (separador <= 0) return null;
    const linha = resto.slice(0, separador);
    const id = resto.slice(separador + 1);
    return ehLinha(linha) && id ? { linha, id, legado: false } : null;
  }
  if (valor.startsWith("credito-ia:")) {
    const id = valor.slice("credito-ia:".length);
    return id ? { linha: "creditos", id, legado: true } : null;
  }
  if (valor.startsWith("equipe-ia:")) {
    const id = valor.slice("equipe-ia:".length);
    return id.includes(":") ? { linha: "equipe", id, legado: true } : null;
  }
  if (valor.includes(":")) return null;
  return { linha: "skubo", id: valor, legado: true };
}
