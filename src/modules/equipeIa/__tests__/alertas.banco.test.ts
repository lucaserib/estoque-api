import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("alertas da plataforma no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let alertas: typeof import("../alertasDaPlataforma");
  const sufixo = Date.now();
  const contaId = `teste-alertas-${sufixo}`;
  const admin = `admin-alertas-${sufixo}@teste.local`;
  let trabalhoId = "";

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, PLATFORM_ADMIN_EMAILS: admin, EMAIL_PROVEDOR: "console" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    alertas = await import("../alertasDaPlataforma");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", faixa: "URGENTE", chaveIdempotencia: `a-${sufixo}`, titulo: "x", createdAt: new Date(Date.now() - 30 * 60_000) },
    });
    trabalhoId = trabalho.id;
  });

  afterAll(async () => {
    await prisma.emailEnviado.deleteMany({ where: { para: admin } });
    await prisma.alertaPlataforma.deleteMany({ where: { tipo: "FILA_PARADA" } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("trabalho urgente parado há mais de 5 minutos vira um alerta e um e-mail por hora", async () => {
    const agora = new Date();
    agora.setUTCMinutes(Math.min(agora.getUTCMinutes(), 50));
    await alertas.conferirMetas(agora);
    await alertas.conferirMetas(new Date(agora.getTime() + 60_000));
    const abertos = await prisma.alertaPlataforma.findMany({ where: { tipo: "FILA_PARADA", resolvidoEm: null } });
    expect(abertos).toHaveLength(1);
    expect(abertos[0].texto).toContain("urgente");
    expect(await prisma.emailEnviado.count({ where: { para: admin, chaveIdempotencia: { startsWith: "equipe-ia-alerta:FILA_PARADA" } } })).toBe(1);
    expect((await alertas.alertasAbertos()).some((a) => a.tipo === "FILA_PARADA")).toBe(true);
  });

  it("quando a fila anda o alerta é resolvido", async () => {
    await prisma.trabalhoEquipeIa.update({ where: { id: trabalhoId }, data: { status: "CONCLUIDO" } });
    await alertas.conferirMetas(new Date());
    expect(await prisma.alertaPlataforma.count({ where: { tipo: "FILA_PARADA", resolvidoEm: null } })).toBe(0);
  });

  it("a taxa de falha só alerta com volume mínimo", () => {
    expect(alertas.falhaAcimaDaMeta({ total: 10, falhas: 5 })).toBe(false);
    expect(alertas.falhaAcimaDaMeta({ total: 200, falhas: 2 })).toBe(false);
    expect(alertas.falhaAcimaDaMeta({ total: 200, falhas: 3 })).toBe(true);
  });
});
