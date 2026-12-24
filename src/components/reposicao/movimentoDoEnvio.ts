import { papelDaColuna, type ColunaDoQuadro, type PapelNoQuadro } from "@/modules/reposicao/dominio/quadro";

export type ModoDoDialogoDoEnvio = "agendar" | "despachar";

export interface DadosDoMovimentoDoEnvio {
  dataAgendada?: string;
  numeroEnvioMl?: string | null;
  dataDespacho?: string;
}

export const CODIGO_ENVIO_PRECISA_DATA = "ENVIO_PRECISA_DATA";
export const DURACAO_DO_AVISO_DO_ENVIO_MS = 20_000;

const CAMINHO_DO_ENVIO = "/reposicao/envios/";

type Vinculo = { href: string } | null | undefined;

export function ehCartaoDeEnvio(vinculo: Vinculo): boolean {
  return Boolean(vinculo?.href.startsWith(CAMINHO_DO_ENVIO));
}

export function envioDoVinculo(vinculo: Vinculo): string | null {
  if (!vinculo || !ehCartaoDeEnvio(vinculo)) return null;
  return vinculo.href.slice(CAMINHO_DO_ENVIO.length).split(/[/?#]/)[0] || null;
}

function modoDoPapel(papel: PapelNoQuadro | null): ModoDoDialogoDoEnvio | null {
  if (papel === "MARCADO") return "agendar";
  if (papel === "A_CAMINHO") return "despachar";
  return null;
}

export function modoAoMoverEnvio(colunas: ColunaDoQuadro[], origemId: string, destinoId: string): ModoDoDialogoDoEnvio | null {
  const destino = papelDaColuna(colunas, destinoId);
  if (destino === papelDaColuna(colunas, origemId)) return null;
  return modoDoPapel(destino);
}

export function modoPeloDestino(colunas: ColunaDoQuadro[], destinoId: string): ModoDoDialogoDoEnvio {
  return modoDoPapel(papelDaColuna(colunas, destinoId)) ?? "agendar";
}
