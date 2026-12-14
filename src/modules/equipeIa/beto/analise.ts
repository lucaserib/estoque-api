import type { SugestaoReposicao } from "@/services/reposicaoService";

export const DIAS_PARA_RUPTURA = 5;

export interface ItemDeCompra {
  produtoId: string;
  nome: string;
  sku: string;
  caixas: number;
  unidades: number;
  coberturaDias: number | null;
  custoTotalCentavos: number | null;
}

export interface CompraPorFornecedor {
  fornecedorId: string;
  fornecedorNome: string;
  itens: ItemDeCompra[];
  totalCentavos: number | null;
}

export interface AnaliseDoEstoque {
  compras: CompraPorFornecedor[];
  semFornecedor: Array<{ produtoId: string; nome: string }>;
  envioFull: Array<{ produtoId: string; nome: string; sku: string; unidades: number }>;
  rupturas: Array<{ produtoId: string; nome: string; coberturaDias: number }>;
}

const cobertura = (valor: number | null) => valor ?? Number.POSITIVE_INFINITY;

export function analisarEstoque(sugestoes: SugestaoReposicao[]): AnaliseDoEstoque {
  const precisaComprar = sugestoes.filter((s) => s.status !== "ok" && s.quantidadeSugeridaCompraUnidades > 0);
  const porFornecedor = new Map<string, CompraPorFornecedor>();
  for (const s of [...precisaComprar].sort((a, b) => cobertura(a.coberturaDias) - cobertura(b.coberturaDias))) {
    if (!s.fornecedorPrincipalId) continue;
    const grupo = porFornecedor.get(s.fornecedorPrincipalId) ?? { fornecedorId: s.fornecedorPrincipalId, fornecedorNome: s.fornecedorPrincipalNome ?? "Fornecedor", itens: [], totalCentavos: 0 };
    grupo.itens.push({
      produtoId: s.produtoId,
      nome: s.nome,
      sku: s.sku,
      caixas: Math.max(1, s.quantidadeSugeridaCompraCaixas),
      unidades: s.quantidadeSugeridaCompraUnidades,
      coberturaDias: s.coberturaDias,
      custoTotalCentavos: s.custoIndefinido ? null : s.custoTotalCompra,
    });
    grupo.totalCentavos = grupo.totalCentavos === null || s.custoIndefinido || s.custoTotalCompra === null ? null : grupo.totalCentavos + s.custoTotalCompra;
    porFornecedor.set(s.fornecedorPrincipalId, grupo);
  }
  return {
    compras: [...porFornecedor.values()],
    semFornecedor: precisaComprar.filter((s) => !s.fornecedorPrincipalId).map((s) => ({ produtoId: s.produtoId, nome: s.nome })),
    envioFull: sugestoes.filter((s) => s.temAnuncioFull && s.quantidadeSugeridaEnvioFull > 0).map((s) => ({ produtoId: s.produtoId, nome: s.nome, sku: s.sku, unidades: s.quantidadeSugeridaEnvioFull })),
    rupturas: sugestoes
      .filter((s) => s.demandaDiaria > 0 && s.coberturaDias !== null && s.coberturaDias <= DIAS_PARA_RUPTURA)
      .sort((a, b) => cobertura(a.coberturaDias) - cobertura(b.coberturaDias))
      .map((s) => ({ produtoId: s.produtoId, nome: s.nome, coberturaDias: s.coberturaDias as number })),
  };
}
