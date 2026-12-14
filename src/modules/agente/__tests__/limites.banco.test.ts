import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("limites de IA do Kubo no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let limites: typeof import("../limites");
  let uso: typeof import("@/modules/ia/uso");
  const sufixo = Date.now();
  const contaId = `lim-conta-${sufixo}`;
  const adminEmail = `admin-${sufixo}@t.local`;
  const ambiente = { ...process.env };

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    process.env.PLATFORM_ADMIN_EMAILS = adminEmail;
    process.env.EMAIL_PROVEDOR = "console";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    limites = await import("../limites");
    uso = await import("@/modules/ia/uso");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@t.local`, name: "Conta", role: "ADMIN" } });
  });

  afterAll(async () => {
    await prisma.emailEnviado.deleteMany({ where: { para: adminEmail } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.user.delete({ where: { id: contaId } }).catch(() => undefined);
    await prisma.$disconnect();
    process.env = ambiente;
  });

  async function usoDoAgente(custoCentavos: number, recurso: "AGENTE_INTERPRETACAO" | "AGENTE_SUPORTE" = "AGENTE_INTERPRETACAO") {
    await prisma.usoIa.create({
      data: { userId: contaId, recurso, modelo: "claude-haiku-5-5", custoCentavos, duracaoMs: 10, sucesso: true, versaoPrompt: "v1" },
    });
  }

  it("o custo do Kubo não entra no orçamento de IA do cliente", async () => {
    await usoDoAgente(300);
    await prisma.usoIa.create({ data: { userId: contaId, recurso: "CHAT", modelo: "x", custoCentavos: 50, duracaoMs: 1, sucesso: true } });
    process.env.IA_PRECO_ENTRADA_MTOK = "1";
    process.env.IA_PRECO_SAIDA_MTOK = "1";
    process.env.IA_PRECO_CACHE_LEITURA_MTOK = "1";
    process.env.IA_PRECO_CACHE_ESCRITA_MTOK = "1";
    const consumo = await uso.obterConsumoDoMes(contaId);
    expect(consumo.custoCentavos).toBe(50);
  });

  it("limite diário por conta corta o modelo", async () => {
    const configuracao = { ligado: true, limiteDiarioPorConta: 2 };
    expect(await limites.motivoSemModelo(contaId, { ...configuracao, limiteDiarioPorConta: 100 })).toBeNull();
    await usoDoAgente(0, "AGENTE_SUPORTE");
    expect(await limites.motivoSemModelo(contaId, configuracao)).toBe("LIMITE_CONTA");
    expect(await limites.motivoSemModelo(contaId, { ligado: false, limiteDiarioPorConta: 100 })).toBe("DESLIGADO");
  });

  it("teto da plataforma: aviso por e-mail em 80% e sem modelo em 100%", async () => {
    const jaGasto = await limites.custoDoAgenteNoMes();
    process.env.AGENTE_TETO_MENSAL_CENTAVOS = String(Math.ceil(jaGasto) + 600);
    await usoDoAgente(520);
    const oitenta = await limites.situacaoDoTeto();
    expect(oitenta.fracao).toBeGreaterThanOrEqual(0.8);
    expect(await limites.motivoSemModelo(contaId, { ligado: true, limiteDiarioPorConta: 100 })).toBeNull();
    const avisos = await prisma.emailEnviado.findMany({ where: { para: adminEmail } });
    expect(avisos.map((a) => a.chaveIdempotencia)).toEqual([expect.stringMatching(/^agente-teto-80:/)]);
    await limites.situacaoDoTeto();
    expect(await prisma.emailEnviado.count({ where: { para: adminEmail } })).toBe(1);
    await usoDoAgente(300);
    expect(await limites.motivoSemModelo(contaId, { ligado: true, limiteDiarioPorConta: 100 })).toBe("TETO_PLATAFORMA");
    expect(await prisma.emailEnviado.count({ where: { para: adminEmail, chaveIdempotencia: { startsWith: "agente-teto-100:" } } })).toBe(1);
  });
});
