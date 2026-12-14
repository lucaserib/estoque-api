import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("base de conhecimento global no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let base: typeof import("../base");
  let busca: typeof import("../busca");
  const contaId = `teste-base-${Date.now()}`;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    base = await import("../base");
    busca = await import("../busca");
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it("indexa as regras do ML e a base do Skubo e a busca acha cada uma", async () => {
    const resultado = await base.sincronizarBaseDeConhecimento();
    expect(resultado.regrasMl).toBeGreaterThanOrEqual(5);
    expect(resultado.baseSkubo).toBeGreaterThanOrEqual(20);
    const regra = await busca.buscar(contaId, "qual o limite de caracteres da mensagem de pos-venda", ["REGRA_ML"]);
    expect(regra[0]?.texto).toContain("350");
    const ajuda = await busca.buscar(contaId, "como ligar a Nina", ["BASE_SKUBO"]);
    expect(ajuda.length).toBeGreaterThan(0);
  });

  it("rodar de novo não duplica e documento que sumiu do arquivo sai do índice", async () => {
    await prisma.documentoConhecimento.create({ data: { contaId: null, camada: "REGRA_ML", origemTipo: "REGRA_ML", origemId: "arquivo-que-sumiu#secao", titulo: "Velha", texto: "Regra que não existe mais." } });
    const antes = await prisma.documentoConhecimento.count({ where: { contaId: null } });
    await base.sincronizarBaseDeConhecimento();
    const depois = await prisma.documentoConhecimento.count({ where: { contaId: null } });
    expect(depois).toBe(antes - 1);
    expect(await prisma.documentoConhecimento.count({ where: { origemId: "arquivo-que-sumiu#secao" } })).toBe(0);
  });
});
