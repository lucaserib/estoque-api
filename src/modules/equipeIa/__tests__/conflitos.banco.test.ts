import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Duda e Téo com sugestões contrárias no mesmo anúncio e no mesmo dia", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let conflitos: typeof import("../conflitosNaLoja");
  const sufixo = Date.now();
  const contaId = `teste-conflito-${sufixo}`;
  let trabalhoId = "";

  const proposta = (agente: "duda" | "teo", mlItemId: string, titulo: string, posicao: { direcao: string; motivo: string }) =>
    prisma.propostaEquipeIa.create({
      data: { contaId, trabalhoId, agente, tipoAcao: agente === "duda" ? "SUGESTAO_PRECO" : "SUGESTAO_ADS", titulo, depois: { texto: titulo, mlItemId, posicao }, memoria: [], motivo: "teste", referenciaTipo: "ANUNCIO_ML", referenciaId: mlItemId },
    });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    conflitos = await import("../conflitosNaLoja");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    trabalhoId = (await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "duda", tipo: "precos_do_dia", origem: "ROTINA", chaveIdempotencia: `c-${sufixo}`, titulo: "Preços", status: "CONCLUIDO" } })).id;
  });

  afterAll(async () => {
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("a Duda quer baixar para vender mais e o Téo quer pausar o Ads porque o estoque acaba: fica só a do Téo, com a nota do Kubo", async () => {
    const baixa = await proposta("duda", `MLBA${sufixo}`, "Preço da garrafa: baixar para R$ 76,00", { direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" });
    const resultado = await conflitos.resolverConflitoAoPropor(contaId, `MLBA${sufixo}`, { agente: "teo", direcao: "SEGURAR_VENDA", motivo: "RUPTURA", titulo: "Ads da garrafa: pausar até repor" });
    expect(resultado.criar).toBe(true);
    expect(resultado.nota).toContain("estoque acabando vem antes de vender mais");
    expect(await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: baixa.id } })).toMatchObject({ status: "SUBSTITUIDA" });
    expect(await prisma.eventoEquipeIa.count({ where: { contaId, agente: "kubo" } })).toBe(1);
  });

  it("o Téo quer anunciar e a Duda quer subir o preço porque a margem está negativa: a do Téo nem nasce e a da Duda ganha a nota", async () => {
    const subir = await proposta("duda", `MLBB${sufixo}`, "Preço da caneca: subir para R$ 52,50", { direcao: "SEGURAR_VENDA", motivo: "MARGEM" });
    const resultado = await conflitos.resolverConflitoAoPropor(contaId, `MLBB${sufixo}`, { agente: "teo", direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO", titulo: "Ads da caneca: anunciar" });
    expect(resultado.criar).toBe(false);
    const depois = await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: subir.id } });
    expect(depois.status).toBe("ABERTA");
    expect(JSON.stringify(depois.memoria)).toContain("O Kubo juntou");
  });

  it("mesma direção, outro anúncio ou outro dia não mexem em nada", async () => {
    await proposta("duda", `MLBC${sufixo}`, "Preço do copo: subir", { direcao: "SEGURAR_VENDA", motivo: "MARGEM" });
    expect((await conflitos.resolverConflitoAoPropor(contaId, `MLBC${sufixo}`, { agente: "teo", direcao: "SEGURAR_VENDA", motivo: "MARGEM", titulo: "Ads do copo: subir o ROAS" })).criar).toBe(true);
    expect((await conflitos.resolverConflitoAoPropor(contaId, `MLBZ${sufixo}`, { agente: "teo", direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO", titulo: "Ads: anunciar" })).criar).toBe(true);
    expect(await prisma.propostaEquipeIa.count({ where: { contaId, referenciaId: `MLBC${sufixo}`, status: "ABERTA" } })).toBe(1);
  });
});
