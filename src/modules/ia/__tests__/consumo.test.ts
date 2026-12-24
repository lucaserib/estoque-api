import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  usoIa: { count: vi.fn(async () => 0) },
  loteCreditoIa: { findFirst: vi.fn(async () => ({ id: "lote-9" })) },
  user: { findMany: vi.fn(async () => [{ id: "dono", email: "dono@loja.com" }, { id: "membro", email: "m@loja.com" }]) },
  notification: { create: vi.fn(async () => ({})) },
}));
const creditos = vi.hoisted(() => ({ debitarCreditos: vi.fn() }));
const automacoes = vi.hoisted(() => ({ dispararAutomacao: vi.fn(async () => null) }));
const acessoEquipe = vi.hoisted(() => ({ equipeVemNaAssinatura: vi.fn(async () => false) }));

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("../creditos", () => creditos);
vi.mock("@/modules/email/automacoes", () => automacoes);
vi.mock("@/modules/clientes/eventos", () => ({ registrarEvento: vi.fn() }));
vi.mock("@/modules/equipeIa/acesso", () => acessoEquipe);
vi.mock("@/modules/comercial/configuracao", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/modules/comercial/configuracao")>();
  return { ...original, obterConfiguracaoComercial: vi.fn(async () => original.CONFIGURACAO_PADRAO) };
});

import { avisarSaldoBaixo, avisoDeSaldoBaixo, cobrarUsoIa, custoDoRecurso } from "../consumo";

beforeEach(() => {
  vi.clearAllMocks();
  acessoEquipe.equipeVemNaAssinatura.mockResolvedValue(false);
  creditos.debitarCreditos.mockResolvedValue({ debitado: 1, saldoAntes: 10, saldoApos: 9, repetido: false });
});

describe("custo por recurso", () => {
  it("chat e análise custam o peso configurado", async () => {
    expect(await custoDoRecurso("CHAT", "c1")).toBe(5);
    expect(await custoDoRecurso("ANALISE_CONTROLE", "c1")).toBe(5);
    expect(await custoDoRecurso("RESUMO_SEMANAL", "c1")).toBe(0);
  });

  it("explicação é grátis até o limite do dia e depois custa 5 créditos", async () => {
    prismaMock.usoIa.count.mockResolvedValueOnce(19);
    expect(await custoDoRecurso("EXPLICACAO", "c1")).toBe(0);
    prismaMock.usoIa.count.mockResolvedValueOnce(20);
    expect(await custoDoRecurso("EXPLICACAO", "c1")).toBe(5);
  });
});

describe("cobrarUsoIa", () => {
  it("liberação manual ou env não debita", async () => {
    const r = await cobrarUsoIa({ contaId: "c1", autorId: "u1", recurso: "CHAT", chave: "chat:1", ilimitada: true });
    expect(r.debitado).toBe(0);
    expect(creditos.debitarCreditos).not.toHaveBeenCalled();
  });

  it("ao cruzar 15 créditos, avisa quem perguntou e o dono uma vez por recarga", async () => {
    creditos.debitarCreditos.mockResolvedValue({ debitado: 5, saldoAntes: 19, saldoApos: 14, repetido: false });
    await cobrarUsoIa({ contaId: "dono", autorId: "membro", recurso: "CHAT", chave: "chat:2", ilimitada: false });
    expect(automacoes.dispararAutomacao).toHaveBeenCalledTimes(2);
    expect(automacoes.dispararAutomacao).toHaveBeenCalledWith(
      expect.objectContaining({ chave: "creditos-acabando", chaveIdempotencia: "creditos-acabando:dono:lote-9:membro", variaveis: { saldo_ia: 14 } })
    );
  });

  it("ao zerar, manda o aviso de esgotado", async () => {
    creditos.debitarCreditos.mockResolvedValue({ debitado: 1, saldoAntes: 1, saldoApos: 0, repetido: false });
    await cobrarUsoIa({ contaId: "dono", autorId: "dono", recurso: "CHAT", chave: "chat:3", ilimitada: false });
    expect(automacoes.dispararAutomacao).toHaveBeenCalledWith(expect.objectContaining({ chave: "creditos-esgotados" }));
  });

  it("acima do limiar não avisa", async () => {
    await cobrarUsoIa({ contaId: "dono", autorId: "dono", recurso: "CHAT", chave: "chat:4", ilimitada: false });
    expect(automacoes.dispararAutomacao).not.toHaveBeenCalled();
  });
});

describe("aviso de crédito acabando no Skubo IA", () => {
  it("sem a Equipe IA, segue levando para os pacotes do assistente", () => {
    expect(avisoDeSaldoBaixo(false, 15, false)).toEqual({ title: "Restam 15 créditos de IA", body: "Garanta mais créditos para não ficar sem resposta.", link: "/ia" });
    expect(avisoDeSaldoBaixo(true, 0, false)).toEqual({ title: "Os créditos de IA acabaram", body: "Compre um pacote para continuar perguntando.", link: "/ia" });
  });

  it("com a Equipe IA, o caminho é Planos", () => {
    expect(avisoDeSaldoBaixo(false, 15, true)).toMatchObject({ title: "Restam 15 créditos de IA", link: "/equipe-ia/planos" });
    expect(avisoDeSaldoBaixo(false, 15, true).body).toContain("Em Planos");
    expect(avisoDeSaldoBaixo(true, 0, true)).toMatchObject({ title: "Os créditos de IA acabaram", link: "/equipe-ia/planos" });
  });

  it("a notificação gravada segue a conta: com a equipe, aponta para Planos", async () => {
    acessoEquipe.equipeVemNaAssinatura.mockResolvedValue(true);
    await avisarSaldoBaixo("dono", "membro", 20, 15);
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);
    expect(prismaMock.notification.create).toHaveBeenCalledWith({ data: expect.objectContaining({ userId: "dono", type: "CREDITOS_IA", link: "/equipe-ia/planos" }) });
  });
});
