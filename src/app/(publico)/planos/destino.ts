const PARAMETROS_REPASSADOS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ref"];

export function destinoDoCadastro(parametros: Record<string, string | string[] | undefined>): string {
  const repassar = new URLSearchParams();
  for (const chave of PARAMETROS_REPASSADOS) {
    const valor = parametros[chave];
    if (typeof valor === "string" && valor.trim()) repassar.set(chave, valor.trim().slice(0, 120));
  }
  return `/register${repassar.size ? `?${repassar.toString()}` : ""}`;
}
