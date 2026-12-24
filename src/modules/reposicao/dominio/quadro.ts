export type PapelDaColuna = "A_FAZER" | "EM_ANDAMENTO" | "CONCLUIDA";
export type PapelNoQuadro = "PARA_FAZER" | "MARCADO" | "A_CAMINHO" | "CHEGOU";

export interface ColunaDoQuadro {
  id: string;
  papel: PapelDaColuna;
  posicao: number;
}

export const NOME_DO_QUADRO = "Reposição e envios";
export const DESCRICAO_DO_QUADRO = "O que comprar e o que mandar ao Full, com a data limite de cada um. O Beto mantém os cartões dele.";
export const ETIQUETA_DE_REPOSICAO = "Reposição";

export const COLUNAS_DO_QUADRO: Array<{ nome: string; papel: PapelDaColuna }> = [
  { nome: "Para fazer", papel: "A_FAZER" },
  { nome: "Marcado", papel: "EM_ANDAMENTO" },
  { nome: "A caminho", papel: "EM_ANDAMENTO" },
  { nome: "Chegou", papel: "CONCLUIDA" },
];

function emOrdem(colunas: ColunaDoQuadro[]): ColunaDoQuadro[] {
  return [...colunas].sort((a, b) => a.posicao - b.posicao);
}

export function papelDaColuna(colunas: ColunaDoQuadro[], colunaId: string): PapelNoQuadro | null {
  const ordenadas = emOrdem(colunas);
  const coluna = ordenadas.find((c) => c.id === colunaId);
  if (!coluna) return null;
  if (coluna.papel === "A_FAZER") return "PARA_FAZER";
  if (coluna.papel === "CONCLUIDA") return "CHEGOU";
  const emAndamento = ordenadas.filter((c) => c.papel === "EM_ANDAMENTO");
  return emAndamento[0]?.id === coluna.id ? "MARCADO" : "A_CAMINHO";
}

export function colunaDoPapel(colunas: ColunaDoQuadro[], papel: PapelNoQuadro): ColunaDoQuadro | null {
  const ordenadas = emOrdem(colunas);
  const aFazer = ordenadas.find((c) => c.papel === "A_FAZER") ?? ordenadas[0] ?? null;
  const emAndamento = ordenadas.filter((c) => c.papel === "EM_ANDAMENTO");
  if (papel === "PARA_FAZER") return aFazer;
  if (papel === "MARCADO") return emAndamento[0] ?? aFazer;
  if (papel === "A_CAMINHO") return emAndamento[1] ?? emAndamento[0] ?? aFazer;
  return ordenadas.find((c) => c.papel === "CONCLUIDA") ?? null;
}

export const CHAVE_DO_ENVIO = "equipe:beto:envio:";
export const CHAVE_DA_COMPRA = "equipe:beto:compra:";
export const CHAVE_DA_TAREFA_DIARIA_DO_FULL = "equipe:beto:full:";

export function chaveDoEnvio(envioId: string): string {
  return `${CHAVE_DO_ENVIO}${envioId}`;
}

export function chaveDaCompra(compraId: string): string {
  return `${CHAVE_DA_COMPRA}${compraId}`;
}

export function hrefDoEnvio(envioId: string): string {
  return `/reposicao/envios/${envioId}`;
}
