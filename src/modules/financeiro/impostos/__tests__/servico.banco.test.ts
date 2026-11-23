import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("impostos no Postgres", () => {
  let servico: typeof import("../servico");
  let prisma: typeof import("@/lib/prisma").prisma;
  const userId = `teste-impostos-${Date.now()}`;
  const AGORA = new Date("2026-11-20T15:00:00.000Z");

  async function venda(mes: string, valor: number, i: number, freteComprador = 0) {
    await prisma.vendaCanal.create({
      data: {
        userId,
        canal: "MERCADO_LIVRE",
        contaCanalId: "conta-teste",
        pedidoExternoId: `${userId}-${mes}-${i}`,
        dataVenda: new Date(`${mes}-15T15:00:00.000Z`),
        status: "PAGA",
        faturamentoBruto: valor,
        descontoVendedor: 0,
        tarifaVenda: 0,
        freteComprador,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: new Date(`${mes}-15T15:00:00.000Z`),
      },
    });
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    servico = await import("../servico");
    prisma = (await import("@/lib/prisma")).prisma;
    await prisma.user.create({ data: { id: userId, email: `${userId}@teste.local` } });
    await prisma.configuracaoGeral.create({ data: { userId, aliquotaImposto: 0.04, regimeTributario: "SIMPLES" } });
    const meses = ["2025-12", "2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"];
    for (const [i, mes] of meses.entries()) await venda(mes, 1_500_000, i);
    await venda("2026-10", 3_000_000, 99, 1_000_000);
    await venda("2026-11", 500_000, 100, 100_000);
  });

  afterAll(async () => {
    await prisma.vendaCanal.deleteMany({ where: { userId } });
    await prisma.aliquotaMensal.deleteMany({ where: { userId } });
    await prisma.configuracaoGeral.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("RBT12 soma a nota (produto + frete do comprador) dos 12 meses anteriores", async () => {
    expect(await servico.rbt12(userId, "2026-11", true)).toBe(10 * 1_500_000 + 4_000_000);
    expect(await servico.rbt12(userId, "2026-11", false)).toBe(10 * 1_500_000 + 3_000_000);
  });

  it("mostra a calculada como sugestão, avisa mudança de faixa e divergência do contador, e compara o DAS", async () => {
    await servico.salvarAliquotaMensal(userId, { competencia: "2026-11", aliquota: 0.06, dasPagoCentavos: 30_000 });
    const meses = await servico.tabelaDeAliquotas(userId, 3, AGORA);
    const novembro = meses.find((m) => m.competencia === "2026-11")!;
    expect(novembro.informada).toMatchObject({ aliquota: 0.06, origem: "CONTADOR" });
    expect(novembro.usada).toMatchObject({ aliquota: 0.06, estimada: false });
    expect(novembro.calculada?.faixa.ordem).toBe(2);
    expect(novembro.calculada?.aliquota).toBeCloseTo((190_000 * 0.073 - 5_940) / 190_000, 5);
    expect(novembro.avisos.map((a) => a.tipo)).toEqual(expect.arrayContaining(["MUDOU_DE_FAIXA", "DIVERGE_DO_CONTADOR"]));
    expect(novembro.receitaDoMes).toBe(600_000);
    expect(novembro.impostoEstimado).toBe(Math.round(600_000 * 0.06));
    expect(novembro.diferencaDas).toBe(30_000 - 36_000);

    const outubro = meses.find((m) => m.competencia === "2026-10")!;
    expect(outubro.usada).toMatchObject({ origem: "CONFIGURACAO", aliquota: 0.04, estimada: true });
    expect(outubro.avisos.map((a) => a.tipo)).toContain("SEM_ALIQUOTA_DO_MES");
    expect(outubro.impostoEstimado).toBe(Math.round(4_000_000 * 0.04));
  });

  it("recusa alíquota fora de 0 a 1 e competência inválida", async () => {
    await expect(servico.salvarAliquotaMensal(userId, { competencia: "2026-13", aliquota: 0.05 })).rejects.toThrow("Competência");
    await expect(servico.salvarAliquotaMensal(userId, { competencia: "2026-10", aliquota: 6 })).rejects.toThrow("entre 0 e 1");
  });

  it("perfil fiscal salva nota com frete, UF e tributos do Presumido", async () => {
    const perfil = await servico.salvarPerfilFiscal(userId, {
      notaIncluiFrete: false,
      uf: "sp",
      aliquotasPorTributo: { pis: 0.0065, cofins: 0.03 },
    });
    expect(perfil).toMatchObject({ notaIncluiFrete: false, uf: "SP", somaTributos: 0.0365 });
    await expect(servico.salvarPerfilFiscal(userId, { uf: "XX" })).rejects.toThrow("UF");
  });
});
