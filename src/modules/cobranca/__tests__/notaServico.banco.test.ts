import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("nota fiscal de serviço com o emissor falso", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let roteador: typeof import("../roteador");
  let notas: typeof import("../notaServico");
  let referencia: typeof import("../referencia");
  const sufixo = Date.now();
  const contaId = `teste-nota-${sufixo}`;
  const agora = new Date();
  let proximoId = 9_000_000 + Math.floor(Math.random() * 100_000);

  const pagamentoDeImplantacao = async (status = "approved") => {
    const pedido = await prisma.pedidoImplantacao.create({ data: { contaId, autorId: contaId, contato: "11 9", situacao: "AGUARDANDO_PAGAMENTO", valorCentavos: 49700 } });
    return { id: proximoId++, status, external_reference: referencia.montarReferencia("implantacao", pedido.id), transaction_amount: 497, date_approved: agora.toISOString() } as unknown as PagamentoMercadoPago;
  };

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, MP_PROVEDOR_FALSO: "1", EMAIL_PROVEDOR: "console", PLATFORM_ADMIN_EMAILS: "", NFSE_PROVEDOR: "falso" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    roteador = await import("../roteador");
    notas = await import("../notaServico");
    referencia = await import("../referencia");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
  });

  beforeEach(() => {
    notas.emissorFalso.reiniciar();
    process.env.NFSE_PROVEDOR = "falso";
  });

  afterAll(async () => {
    delete process.env.NFSE_PROVEDOR;
    await prisma.notaServico.deleteMany({ where: { contaId } });
    await prisma.lancamentoPlataforma.deleteMany({ where: { contaId } });
    await prisma.pagamentoPlataforma.deleteMany({ where: { contaId } });
    await prisma.pedidoImplantacao.deleteMany({ where: { contaId } });
    await prisma.emailEnviado.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("pagamento aprovado emite uma nota só, mesmo com o aviso repetido", async () => {
    const pago = await pagamentoDeImplantacao();
    await roteador.rotearPagamento(pago, agora);
    await roteador.rotearPagamento(pago, agora);
    const nota = await prisma.notaServico.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } });
    expect(nota).toMatchObject({ situacao: "EMITIDA", valorCentavos: 49700, linha: "implantacao", provedor: "falso" });
    expect(nota.url).toContain("nota-falsa");
    expect(notas.emissorFalso.emitidas()).toBe(1);
  });

  it("estorno cancela a nota", async () => {
    const pago = await pagamentoDeImplantacao();
    await roteador.rotearPagamento(pago, agora);
    await roteador.rotearPagamento({ ...pago, status: "refunded" }, agora);
    expect((await prisma.notaServico.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } })).situacao).toBe("CANCELADA");
    expect(notas.emissorFalso.canceladas()).toBe(1);
  });

  it("falha do emissor tenta de novo e não bloqueia o pagamento", async () => {
    notas.emissorFalso.falharProximas(1);
    const pago = await pagamentoDeImplantacao();
    expect(await roteador.rotearPagamento(pago, agora)).toBe("APROVADO");
    expect(await prisma.notaServico.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } })).toMatchObject({ situacao: "ERRO", tentativas: 1 });
    const rodada = await notas.reemitirNotasPendentes(new Date(agora.getTime() + 31 * 60_000));
    expect(rodada.emitidas).toBeGreaterThanOrEqual(1);
    expect((await prisma.notaServico.findUniqueOrThrow({ where: { mpPaymentId: String(pago.id) } })).situacao).toBe("EMITIDA");
  });

  it("sem NFSE_PROVEDOR nada é emitido", async () => {
    delete process.env.NFSE_PROVEDOR;
    const pago = await pagamentoDeImplantacao();
    await roteador.rotearPagamento(pago, agora);
    expect(await prisma.notaServico.count({ where: { mpPaymentId: String(pago.id) } })).toBe(0);
  });
});
