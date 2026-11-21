import { ArmazemTipo, type Prisma } from "@prisma/client";

const ESTOQUE_LOCAL = {
  where: { armazem: { tipo: ArmazemTipo.LOCAL } },
  select: { quantidade: true },
} satisfies Prisma.Produto$estoquesArgs;

export const INCLUDE_PRODUTO_PARA_ENVIO = {
  estoques: ESTOQUE_LOCAL,
  componentes: { include: { produto: { include: { estoques: ESTOQUE_LOCAL } } } },
} satisfies Prisma.ProdutoInclude;

export const DIFERENCA_MINIMA_APOS_VENDA = 2;

interface ProdutoParaEnvio {
  isKit: boolean;
  estoques: { quantidade: number }[];
  componentes: { quantidade: number; produto: { estoques: { quantidade: number }[] } }[];
}

interface AnuncioParaEnvio {
  produtoId: string | null;
  mlStatus: string;
  mlAutoStockPausado: boolean;
  mlLogisticType: string | null;
  mlShippingMode: string | null;
}

function somar(estoques: { quantidade: number }[]): number {
  return estoques.reduce((total, estoque) => total + estoque.quantidade, 0);
}

export function anuncioEhFull(anuncio: Pick<AnuncioParaEnvio, "mlLogisticType" | "mlShippingMode">): boolean {
  return anuncio.mlLogisticType === "fulfillment" || anuncio.mlShippingMode === "fulfillment";
}

export function anuncioRecebeEnvioAutomatico(anuncio: AnuncioParaEnvio): boolean {
  return Boolean(anuncio.produtoId) && anuncio.mlStatus === "active" && !anuncio.mlAutoStockPausado && !anuncioEhFull(anuncio);
}

export function estoqueParaEnvio(produto: ProdutoParaEnvio): number | null {
  if (produto.isKit) {
    if (produto.componentes.length === 0) return null;
    const kitsPossiveis = produto.componentes.map((componente) =>
      Math.floor(somar(componente.produto.estoques) / Math.max(1, componente.quantidade))
    );
    return Math.max(0, Math.min(...kitsPossiveis));
  }
  return Math.max(0, somar(produto.estoques));
}
