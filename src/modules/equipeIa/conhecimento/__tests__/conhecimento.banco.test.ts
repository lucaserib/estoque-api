import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("conhecimento da loja no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let fatos: typeof import("../fatos");
  let busca: typeof import("../busca");
  let memoria: typeof import("../memoria");
  const sufixo = Date.now();
  const contaA = `teste-conh-a-${sufixo}`;
  const contaB = `teste-conh-b-${sufixo}`;
  const contaMlId = `teste-conh-ml-${sufixo}`;
  const item = `MLBCO${sufixo}`;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    fatos = await import("../fatos");
    busca = await import("../busca");
    memoria = await import("../memoria");
    for (const id of [contaA, contaB]) await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
    const produto = await prisma.produto.create({ data: { userId: contaA, nome: "Garrafa térmica inox", sku: `SKU-CO-${sufixo}`, pesoGramas: 450, alturaCm: 28, custoMedio: 3120, marca: "Aurora" } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaA, mlUserId: `vend-conh-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_CONH", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({
      data: { mercadoLivreAccountId: contaMlId, mlItemId: item, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 7990, mlAvailableQuantity: 14, mlStatus: "active", mlFreeShipping: true, produtoId: produto.id, mlTarifaVenda: 1199 },
    });
    await prisma.politicaLoja.create({ data: { contaId: contaA, tipo: "TROCA", texto: "Aceitamos devolução e troca em até 7 dias corridos depois do recebimento, na embalagem original." } });
    await prisma.politicaLoja.create({ data: { contaId: contaB, tipo: "TROCA", texto: "Troca só com defeito, em até 30 dias." } });
    await busca.indexarPoliticas(contaA);
    await busca.indexarPoliticas(contaB);
  });

  afterAll(async () => {
    const contas = [contaA, contaB];
    await prisma.documentoConhecimento.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.politicaLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.produto.deleteMany({ where: { userId: contaA } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("os fatos do anúncio para o comprador trazem preço, estoque, frete, medidas e políticas, nunca custo nem tarifa", async () => {
    const lista = await fatos.fatosDoAnuncio(contaA, item, { paraComprador: true, anuncio: null });
    const porId = Object.fromEntries(lista.map((f) => [f.id, f.valor]));
    expect(porId["anuncio:preco"]).toBe("R$ 79,90");
    expect(porId["anuncio:estoque"]).toBe("14 unidades");
    expect(porId["anuncio:frete"]).toBe("frete grátis");
    expect(porId["produto:peso"]).toBe("450 g");
    expect(porId["produto:altura"]).toBe("28 cm");
    expect(porId["politica:TROCA"]).toContain("7 dias");
    const tudo = JSON.stringify(lista);
    expect(tudo).not.toMatch(/31,20|3120|11,99|1199|custo|tarifa|margem/i);
  });

  it("acha a política de troca escrita sem acento e nunca traz o documento de outra conta", async () => {
    const achados = await busca.buscar(contaA, "voces aceitam devolucao? posso trocar?", ["MEMORIA_LOJA"]);
    expect(achados[0]?.texto).toContain("7 dias");
    expect(JSON.stringify(achados)).not.toContain("30 dias");
  });

  it("acha a política pelo termo do comprador, sem reduzir o radical duas vezes e com sinônimo do comércio", async () => {
    expect((await busca.buscar(contaA, "qual o prazo para devolução", ["MEMORIA_LOJA"]))[0]?.texto).toContain("7 dias");
    expect((await busca.buscar(contaA, "posso devolver se não gostar", ["MEMORIA_LOJA"]))[0]?.texto).toContain("7 dias");
  });

  it("resposta aprovada vira memória da loja sem o telefone do comprador", async () => {
    await memoria.lembrarRespostaAprovada({
      contaId: contaA,
      propostaId: `prop-${sufixo}`,
      pergunta: "Meu número é 11 98765-4321, ela serve para chá?",
      resposta: "Serve sim, mantém a temperatura do chá também.",
      validoAte: new Date(Date.now() + 86_400_000),
    });
    const achados = await busca.buscar(contaA, "serve para cha", ["MEMORIA_LOJA"]);
    const lembrada = achados.find((a) => a.origemTipo === "RESPOSTA_APROVADA");
    expect(lembrada?.texto).toContain("mantém a temperatura");
    expect(JSON.stringify(achados)).not.toMatch(/98765|4321/);
  });

  it("documento global aparece para qualquer conta e documento vencido não aparece", async () => {
    await prisma.documentoConhecimento.create({ data: { contaId: null, camada: "REGRA_ML", origemTipo: "TESTE", origemId: `global-${sufixo}`, titulo: "Quindimtestador limite", texto: "Quindimtestador: a resposta tem no máximo 2000 caracteres." } });
    await prisma.documentoConhecimento.create({ data: { contaId: contaB, camada: "MEMORIA_LOJA", origemTipo: "TESTE", origemId: `vencido-${sufixo}`, titulo: "Garantia antiga", texto: "Garantia de 90 dias.", validoAte: new Date(Date.now() - 1000) } });
    try {
      expect((await busca.buscar(contaB, "quindimtestador", ["REGRA_ML"]))[0]?.texto).toContain("2000");
      expect(await busca.buscar(contaB, "garantia antiga", ["MEMORIA_LOJA"])).toHaveLength(0);
    } finally {
      await prisma.documentoConhecimento.deleteMany({ where: { origemTipo: "TESTE", origemId: { in: [`global-${sufixo}`, `vencido-${sufixo}`] } } });
    }
  });
});
