export function renderizarTexto(modelo: string, variaveis: Record<string, string | number>): string {
  return modelo
    .replace(/\{(\w+)\}/g, (_, nome: string) => {
      const valor = variaveis[nome];
      return valor === undefined || valor === null ? "" : String(valor);
    })
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function formatarReais(centavos: number | null | undefined): string {
  if (centavos === null || centavos === undefined) return "vazio";
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarDias(dias: number | null | undefined): string {
  if (dias === null || dias === undefined) return "vazio";
  return dias === 1 ? "1 dia" : `${dias} dias`;
}

export function formatarPercentual(fracao: number | null | undefined): string {
  if (fracao === null || fracao === undefined) return "vazio";
  return `${(fracao * 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

export function formatarTexto(valor: string | null | undefined): string {
  return valor === null || valor === undefined || valor === "" ? "vazio" : valor;
}

export function cortar(texto: string, limite: number): string {
  return texto.length > limite ? `${texto.slice(0, limite - 1).trimEnd()}…` : texto;
}
