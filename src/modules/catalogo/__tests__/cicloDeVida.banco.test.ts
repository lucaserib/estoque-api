import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("ciclo de vida do produto no Postgres", () => {
  let ciclo: typeof import("../cicloDeVida");
  let pendencias: typeof import("@/services/pendenciasService");
  let reposicao: typeof import("@/services/reposicaoService");
  let prisma: typeof import("@/lib/prisma").prisma;
  const userId = `teste-ciclo-${Date.now()}`;
  const contaMl = `${userId}-ml`;
  const AGORA = new Date();
  const DIA = 24 * 60 * 60 * 1000;
  const ANTIGO = new Date("2025-01-01T00:00:00Z");
  const ids: Record<string, string> = {};

  async function produto(chave: string, extra: Record<string, unknown> = {}) {
    const p = await prisma.produto.create({
      data: { userId, nome: chave, sku: `${userId}-${chave}`, custoMedio: 1000, createdAt: ANTIGO, ...extra },
    });
    ids[chave] = p.id;
    return p;
  }

  async function anuncio(chave: string, produtoId: string, status = "active") {
    await prisma.produtoMercadoLivre.create({
      data: { produtoId, mercadoLivreAccountId: contaMl, mlItemId: `MLB-${userId}-${chave}`, mlTitle: chave, mlPrice: 5000, mlAvailableQuantity: 1, mlStatus: status },
    });
  }

  async function venda(chave: string, produtoId: string, dias: number) {
    await prisma.vendaCanal.create({
      data: {
        userId,
        canal: "MERCADO_LIVRE",
        contaCanalId: contaMl,
        pedidoExternoId: `${userId}-${chave}`,
        dataVenda: new Date(AGORA.getTime() - dias * DIA),
        status: "PAGA",
        faturamentoBruto: 5000,
        descontoVendedor: 0,
        tarifaVenda: 600,
        freteComprador: 0,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: AGORA,
        itens: { create: { produtoId, anuncioExternoId: `MLB-${userId}-${chave}`, titulo: chave, quantidade: 1, precoUnitario: 5000, tarifaVenda: 600 } },
      },
    });
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    ciclo = await import("../cicloDeVida");
    pendencias = await import("@/services/pendenciasService");
    reposicao = await import("@/services/reposicaoService");
    prisma = (await import("@/lib/prisma")).prisma;
    await prisma.user.create({ data: { id: userId, email: `${userId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMl, userId, mlUserId: contaMl, accessToken: "x", refreshToken: "y", expiresAt: AGORA, nickname: "TESTE", siteId: "MLB" },
    });
    const ativo = await produto("ativo");
    const fora = await produto("fora", { foraDeLinha: true, foraDeLinhaEm: AGORA });
    const parado = await produto("parado");
    const semAnuncio = await produto("sem-anuncio");
    const componente = await produto("componente");
    const kit = await produto("kit", { isKit: true, custoMedio: null });
    const blingInativo = await produto("bling-inativo", { inativoNoBling: true });
    await prisma.componente.create({ data: { kitId: kit.id, produtoId: componente.id, quantidade: 2 } });
    await anuncio("ativo", ativo.id);
    await anuncio("fora", fora.id);
    await anuncio("parado", parado.id);
    await anuncio("sem-anuncio", semAnuncio.id, "paused");
    await anuncio("kit", kit.id);
    await anuncio("bling-inativo", blingInativo.id);
    await venda("ativo", ativo.id, 5);
    await venda("fora", fora.id, 5);
    await venda("parado", parado.id, 200);
    await venda("kit", kit.id, 3);
    await venda("bling-inativo", blingInativo.id, 2);
  });

  afterAll(async () => {
    await prisma.vendaCanal.deleteMany({ where: { userId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMl } });
    await prisma.componente.deleteMany({ where: { kit: { userId } } });
    await prisma.produto.deleteMany({ where: { userId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMl } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("classifica cada produto da conta; venda do kit conta no componente", async () => {
    const estados = await ciclo.calcularEstadosDaConta(userId, AGORA);
    expect(estados.get(ids.ativo)?.estado).toBe("ATIVO");
    expect(estados.get(ids.fora)?.estado).toBe("FORA_DE_LINHA");
    expect(estados.get(ids.parado)?.estado).toBe("PARADO");
    expect(estados.get(ids["sem-anuncio"])?.estado).toBe("SEM_ANUNCIO");
    expect(estados.get(ids.componente)?.estado).toBe("ATIVO");
    expect(estados.get(ids["bling-inativo"])).toMatchObject({ estado: "ATIVO", avisoBlingInativo: true });
  });

  it("pendências só olham produto novo ou ativo", async () => {
    const lista = await pendencias.calcularTodasPendencias(userId);
    const nomes = lista.map((p) => p.nome);
    expect(nomes).toEqual(expect.arrayContaining(["ativo", "componente", "bling-inativo"]));
    expect(nomes).not.toEqual(expect.arrayContaining(["fora"]));
    expect(nomes).not.toContain("parado");
    expect(nomes).not.toContain("sem-anuncio");
  });

  it("reposição não sugere compra para parado, sem anúncio ou fora de linha", async () => {
    const { sugestoes } = await reposicao.calcularReposicaoConta(userId);
    const fora = sugestoes.find((s) => s.produtoId === ids.fora);
    expect(fora).toMatchObject({ estadoCiclo: "FORA_DE_LINHA", quantidadeSugeridaCompraUnidades: 0, quantidadeSugeridaEnvioFull: 0, status: "ok" });
    expect(sugestoes.find((s) => s.produtoId === ids.parado)?.quantidadeSugeridaCompraUnidades).toBe(0);
  });
});
