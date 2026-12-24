export function listaDeNomes(nomes: string[]): string {
  if (nomes.length <= 1) return nomes[0] ?? "";
  return `${nomes.slice(0, -1).join(", ")} e ${nomes.at(-1)}`;
}

export function contarCreditos(creditos: number): string {
  return `${creditos.toLocaleString("pt-BR")} ${creditos === 1 ? "crédito" : "créditos"}`;
}

export function creditosPorMes(creditos: number): string {
  return `${contarCreditos(creditos)} por mês`;
}
