import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const HORA_MS = 3_600_000;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("e-mails de ciclo de vida da Equipe IA", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let ciclo: typeof import("../cicloDeVida");
  const sufixo = Date.now();
  const contas = { semAprovar: `teste-ce-a-${sufixo}`, semana: `teste-ce-b-${sufixo}`, creditos: `teste-ce-c-${sufixo}`, faz: `teste-ce-d-${sufixo}`, teste: `teste-ce-e-${sufixo}` };
  const agora = new Date();

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, EMAIL_PROVEDOR: "console" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    ciclo = await import("../cicloDeVida");
    for (const id of Object.values(contas)) await prisma.user.create({ data: { id, email: `${id}@teste.local`, emailVerificadoEm: agora } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId: contas.semAprovar, ligada: true, primeiraVisitaEm: new Date(agora.getTime() - 26 * HORA_MS) } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId: contas.semana, ligada: true, primeiraVisitaEm: new Date(agora.getTime() - 170 * HORA_MS) } });
    const validade = new Date(agora.getTime() + 20 * 24 * HORA_MS);
    await prisma.loteCreditoIa.create({ data: { contaId: contas.creditos, origem: "PLANO", quantidadeInicial: 500, quantidadeRestante: 80, validoAte: validade, chaveIdempotencia: `ce-plano-${sufixo}`, descricao: "Plano" } });
    await prisma.agenteLoja.create({ data: { contaId: contas.faz, agente: "nina", ligado: true, nivel: "SUGERE", aprovadosTotal: 22, aprovadosSemMudanca: 21 } });
    await prisma.agenteLoja.create({ data: { contaId: contas.faz, agente: "duda", ligado: true, nivel: "OBSERVA", aprovadosTotal: 30, aprovadosSemMudanca: 30 } });
    await prisma.loteCreditoIa.create({ data: { contaId: contas.teste, origem: "TESTE", quantidadeInicial: 60, quantidadeRestante: 40, validoAte: new Date(agora.getTime() + 30 * HORA_MS), chaveIdempotencia: `equipe-teste:${contas.teste}`, descricao: "Teste" } });
  });

  afterAll(async () => {
    const ids = Object.values(contas);
    await prisma.emailEnviado.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
    await prisma.agenteLoja.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("manda cada um uma vez, para a conta certa", async () => {
    await ciclo.processarCicloDeVida(agora);
    await ciclo.processarCicloDeVida(agora);
    const enviados = await prisma.emailEnviado.findMany({ where: { contaId: { in: Object.values(contas) } }, select: { contaId: true, chaveIdempotencia: true } });
    const de = (conta: string) => enviados.filter((e) => e.contaId === conta).map((e) => e.chaveIdempotencia.split(":")[0]);
    expect(de(contas.semAprovar)).toEqual(["equipe-sem-aprovacao"]);
    expect(de(contas.semana)).toContain("equipe-primeira-semana");
    expect(de(contas.creditos)).toEqual(["equipe-creditos-80"]);
    expect(de(contas.faz)).toEqual(["equipe-faz-com-limite"]);
    expect(enviados.filter((e) => e.contaId === contas.faz)).toHaveLength(1);
    expect(de(contas.teste)).toEqual(["equipe-teste-acabando"]);
  });
});
