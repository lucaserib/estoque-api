const TAMANHOS_GTIN = new Set([8, 12, 13, 14]);

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, "");
}

export function gtinValido(valor: string): boolean {
  const digitos = somenteDigitos(valor);
  if (!TAMANHOS_GTIN.has(digitos.length) || /^0+$/.test(digitos)) return false;
  const corpo = digitos.slice(0, -1);
  const soma = [...corpo]
    .reverse()
    .reduce((total, digito, indice) => total + Number(digito) * (indice % 2 === 0 ? 3 : 1), 0);
  const verificador = (10 - (soma % 10)) % 10;
  return verificador === Number(digitos[digitos.length - 1]);
}
