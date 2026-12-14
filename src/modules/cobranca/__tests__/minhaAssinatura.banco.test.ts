import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Minha assinatura: as linhas contratadas", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let minha: typeof import("../minhaAssinatura");
  const contaId = `teste-minha-${Date.now()}`;
  const agora = new Date();

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    minha = await import("../minhaAssinatura");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.assinaturaEquipeIa.create({ data: { contaId, plano: "profissional", status: "ATIVA", precoContratadoCentavos: 12900, creditosMes: 1500, periodoInicio: agora, periodoFim: new Date(agora.getTime() + 30 * 86_400_000), planoProximoCiclo: "essencial" } });
    await prisma.pedidoImplantacao.create({ data: { contaId, autorId: contaId, contato: "11 9", situacao: "PAGO", valorCentavos: 49700, pagoEm: agora } });
    await prisma.pagamentoPlataforma.createMany({
      data: [
        { mpPaymentId: `m-${contaId}-1`, contaId, tipo: "EQUIPE_IA", linha: "equipe", valorCentavos: 12900, status: "approved", metodo: "credit_card", aprovadoEm: agora, bruto: {} },
        { mpPaymentId: `m-${contaId}-2`, contaId, tipo: "IMPLANTACAO", linha: "implantacao", valorCentavos: 49700, status: "approved", metodo: "pix", aprovadoEm: new Date(agora.getTime() - 60_000), bruto: {} },
        { mpPaymentId: `m-${contaId}-3`, contaId: "outra-conta", tipo: "ASSINATURA", linha: "skubo", valorCentavos: 3790, status: "approved", aprovadoEm: agora, bruto: {} },
      ],
    });
  });

  afterAll(async () => {
    await prisma.pagamentoPlataforma.deleteMany({ where: { mpPaymentId: { startsWith: `m-${contaId}` } } });
    await prisma.pedidoImplantacao.deleteMany({ where: { contaId } });
    await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("mostra a Equipe IA com a próxima cobrança e a troca agendada, a implantação e o histórico só desta conta", async () => {
    const linhas = await minha.linhasDaConta(contaId, agora);
    expect(linhas.equipe).toMatchObject({ planoNome: "Profissional", precoCentavos: 12900, situacao: "ATIVA", proximoPlanoNome: "Essencial" });
    expect(linhas.implantacao).toMatchObject({ situacao: "PAGO", valorCentavos: 49700 });
    expect(linhas.pagamentos.map((p) => p.linha)).toEqual(["Equipe IA", "Implantação"]);
    expect(linhas.pagamentos[0]).toMatchObject({ valorCentavos: 12900, situacao: "Aprovado", forma: "Cartão de crédito" });
    expect(linhas.formaDePagamento).toBe("Cartão de crédito");
  });
});
