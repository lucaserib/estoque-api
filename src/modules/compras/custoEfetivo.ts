import { ratear } from "@/modules/financeiro/dominio/dinheiro";

export interface CustosDaNota {
  freteCompra: number;
  ipi: number;
  icmsSt: number;
  seguro: number;
  outrasDespesas: number;
  desconto: number;
}

export const CUSTOS_DA_NOTA_VAZIOS: CustosDaNota = {
  freteCompra: 0,
  ipi: 0,
  icmsSt: 0,
  seguro: 0,
  outrasDespesas: 0,
  desconto: 0,
};

export interface LinhaDeCompra {
  custo: number;
  quantidade: number;
  multiplicador: number;
}

export interface ComposicaoCustoEfetivo {
  unidades: number;
  valorDaLinha: number;
  freteCompra: number;
  ipi: number;
  icmsSt: number;
  seguro: number;
  outrasDespesas: number;
  desconto: number;
  total: number;
  custoUnitarioEfetivo: number | null;
}

const CAMPOS: Array<keyof CustosDaNota> = ["freteCompra", "ipi", "icmsSt", "seguro", "outrasDespesas", "desconto"];

export function lerCustosDaNota(entrada: unknown): CustosDaNota {
  const resultado = { ...CUSTOS_DA_NOTA_VAZIOS };
  if (!entrada || typeof entrada !== "object") return resultado;
  for (const campo of CAMPOS) {
    const valor = (entrada as Record<string, unknown>)[campo];
    if (valor === undefined || valor === null) continue;
    if (typeof valor !== "number" || !Number.isInteger(valor) || valor < 0) {
      throw new Error(`${campo} deve ser um valor inteiro não-negativo em centavos`);
    }
    resultado[campo] = valor;
  }
  return resultado;
}

export function unidadesDaLinha(linha: LinhaDeCompra): number {
  return linha.quantidade * (linha.multiplicador || 1);
}

export function custosEfetivosDasLinhas(linhas: LinhaDeCompra[], custos: CustosDaNota): ComposicaoCustoEfetivo[] {
  const valores = linhas.map((l) => l.custo * unidadesDaLinha(l));
  const partes = Object.fromEntries(CAMPOS.map((campo) => [campo, ratear(custos[campo], valores)])) as Record<
    keyof CustosDaNota,
    number[]
  >;
  return linhas.map((linha, i) => {
    const unidades = unidadesDaLinha(linha);
    const total =
      valores[i] +
      partes.freteCompra[i] +
      partes.ipi[i] +
      partes.icmsSt[i] +
      partes.seguro[i] +
      partes.outrasDespesas[i] -
      partes.desconto[i];
    return {
      unidades,
      valorDaLinha: valores[i],
      freteCompra: partes.freteCompra[i],
      ipi: partes.ipi[i],
      icmsSt: partes.icmsSt[i],
      seguro: partes.seguro[i],
      outrasDespesas: partes.outrasDespesas[i],
      desconto: partes.desconto[i],
      total,
      custoUnitarioEfetivo: unidades > 0 ? Math.max(0, Math.round(total / unidades)) : null,
    };
  });
}

export function custoUnitarioParaMedia(linha: { custo: number; custoUnitarioEfetivo: number | null }): number {
  return linha.custoUnitarioEfetivo ?? linha.custo;
}
