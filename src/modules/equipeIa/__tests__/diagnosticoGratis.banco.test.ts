import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { numerosMock } = vi.hoisted(() => ({ numerosMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/modules/equipeIa/painel", async (original) => ({ ...(await original<typeof import("@/modules/equipeIa/painel")>()), numerosDoDiagnostico: numerosMock }));

describe.skipIf(!URL_BANCO)("diagnóstico grátis", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let diagnostico: typeof import("../diagnosticoGratis");
  const sufixo = Date.now();
  const contaId = `teste-diag-${sufixo}`;
  const semMl = `teste-diag-sem-ml-${sufixo}`;
  const agora = new Date();

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, ML_PROVEDOR_FALSO: "1" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    diagnostico = await import("../diagnosticoGratis");
    numerosMock.mockResolvedValue({ beto: { quantidade: 4 }, duda: { quantidade: 2 }, teo: { quantidade: 3, centavos: 18_900 }, caio: { quantidade: 0 }, lia: { quantidade: 1 } });
    for (const id of [contaId, semMl]) await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
    const conta = await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `diag-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } });
    const base = { contaId, mercadoLivreAccountId: conta.id, mlItemId: `MLB${sufixo}`, texto: "Tem azul?", textoApagarEm: new Date(agora.getTime() + 86_400_000) };
    await prisma.perguntaMl.createMany({
      data: [
        { ...base, mlQuestionId: `d1-${sufixo}`, status: "UNANSWERED" as const, criadaNoMlEm: agora },
        { ...base, mlQuestionId: `d2-${sufixo}`, status: "UNANSWERED" as const, criadaNoMlEm: agora },
        { ...base, mlQuestionId: `d3-${sufixo}`, status: "ANSWERED" as const, resposta: "Tem", criadaNoMlEm: new Date(agora.getTime() - 3 * 3_600_000), respondidaEm: new Date(agora.getTime() - 1 * 3_600_000) },
        { ...base, mlQuestionId: `d4-${sufixo}`, status: "ANSWERED" as const, resposta: "Tem", criadaNoMlEm: new Date(agora.getTime() - 5 * 3_600_000), respondidaEm: new Date(agora.getTime() - 1 * 3_600_000) },
        { ...base, mlQuestionId: `d5-${sufixo}`, status: "ANSWERED" as const, resposta: "Tem", criadaNoMlEm: new Date(agora.getTime() - 7 * 3_600_000), respondidaEm: new Date(agora.getTime() - 1 * 3_600_000) },
      ],
    });
  });

  afterAll(async () => {
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: { in: [contaId, semMl] } } });
    await prisma.$disconnect();
  });

  it("mostra só número real da loja, cada item com o agente que cuidaria dele", async () => {
    const resultado = await diagnostico.montarDiagnosticoGratis(contaId, true, agora);
    expect(resultado.conectado).toBe(true);
    const porAgente = Object.fromEntries(resultado.itens.map((i) => [i.chave, i]));
    expect(porAgente.perguntas).toMatchObject({ agente: "nina", valor: "2" });
    expect(porAgente.tempo).toMatchObject({ agente: "nina", valor: "4 h" });
    expect(porAgente.margem).toMatchObject({ agente: "duda", valor: "2" });
    expect(porAgente.ads).toMatchObject({ agente: "teo", valor: "R$ 189,00" });
    expect(porAgente.ruptura).toMatchObject({ agente: "beto", valor: "4" });
    expect(porAgente.reclamacoes).toBeUndefined();
    expect(resultado.itens.every((i) => i.link.startsWith("/"))).toBe(true);
  });

  it("sem ver custo, o Ads aparece em quantidade de anúncios, sem reais", async () => {
    const resultado = await diagnostico.montarDiagnosticoGratis(contaId, false, agora);
    expect(resultado.itens.find((i) => i.chave === "ads")).toMatchObject({ valor: "3" });
    expect(JSON.stringify(resultado)).not.toContain("R$");
  });

  it("sem o Mercado Livre conectado, não inventa número", async () => {
    expect(await diagnostico.montarDiagnosticoGratis(semMl, true, agora)).toEqual({ conectado: false, itens: [] });
  });
});
