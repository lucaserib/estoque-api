import { beforeEach, describe, expect, it, vi } from "vitest";

const produtoAtual = { precoOrigem: null as string | null };
const prismaMock = {
  produto: {
    findUnique: vi.fn(async () => ({ ...produtoAtual, imagemUrl: null })),
    update: vi.fn(async ({ where }: { where: { id: string }; data: Record<string, unknown> }) => ({ id: where.id })),
    create: vi.fn(async () => ({ id: "novo" })),
  },
};
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/blingImageHost", () => ({ rehostTemporaryImage: vi.fn() }));
vi.mock("@/lib/custo", () => ({
  resolverCustoProduto: vi.fn(async () => ({ custoMedio: 1000, custoOrigem: "MANUAL", preservado: true })),
}));

const { aplicarDetalheProdutoBling } = await import("../blingProductSync");

function detalhe(preco: number) {
  return { id: 1, nome: "Copo", codigo: "COPO", preco, situacao: "A", formato: "S" } as never;
}

beforeEach(() => vi.clearAllMocks());

describe("preço de venda na sincronização do Bling", () => {
  it("preço manual não é sobrescrito; o preço do Bling fica guardado para o aviso", async () => {
    produtoAtual.precoOrigem = "MANUAL";
    await aplicarDetalheProdutoBling({ userId: "u", sku: "COPO", blingIdStr: "1", detalhe: detalhe(59.9), existenteId: "p1", precoCustoFornecedorPadraoBling: null });
    const dados = prismaMock.produto.update.mock.calls[0][0].data as Record<string, unknown>;
    expect(dados.precoBling).toBe(5990);
    expect(dados).not.toHaveProperty("precoVenda");
    expect(dados).not.toHaveProperty("precoOrigem");
  });

  it("preço que veio do Bling ou do ML acompanha o Bling", async () => {
    produtoAtual.precoOrigem = "ML";
    await aplicarDetalheProdutoBling({ userId: "u", sku: "COPO", blingIdStr: "1", detalhe: detalhe(59.9), existenteId: "p1", precoCustoFornecedorPadraoBling: null });
    const dados = prismaMock.produto.update.mock.calls[0][0].data as Record<string, unknown>;
    expect(dados).toMatchObject({ precoVenda: 5990, precoOrigem: "BLING", precoBling: 5990 });
  });
});
