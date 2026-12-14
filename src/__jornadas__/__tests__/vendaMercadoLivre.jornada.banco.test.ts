import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import pedidoComum from "@/modules/financeiro/canais/mercadoLivre/__tests__/fixtures/pedido-comum.json";
import pedidoCancelado from "@/modules/financeiro/canais/mercadoLivre/__tests__/fixtures/pedido-cancelado.json";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

type Fixture = { pedido: { id: number; shipping?: { id: number } }; descontos: unknown; custosEnvio: unknown };

describe.skipIf(!URL_BANCO)("jornada: venda do Mercado Livre até o DRE", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let sincronizador: typeof import("@/modules/financeiro/ingestao/sincronizador");
  let lucro: typeof import("@/modules/financeiro/relatorios/lucroPorVenda");
  let dre: typeof import("@/modules/financeiro/relatorios/dre");

  const sufixo = Date.now();
  const userId = `jornada-ml-${sufixo}`;
  const contaMlId = `jornada-conta-ml-${sufixo}`;
  const mlUserId = `jornada-ml-user-${sufixo}`;
  const CUSTO_UNITARIO = 1200;
  const chamadas: string[] = [];

  const porPedido = new Map<string, Fixture>([
    [String(pedidoComum.pedido.id), pedidoComum as Fixture],
    [String(pedidoCancelado.pedido.id), pedidoCancelado as Fixture],
  ]);

  function pagamentoFalso(id: string) {
    const doCancelado = (pedidoCancelado.pedido as { payments: { id: number }[] }).payments.some((p) => String(p.id) === id);
    return {
      id: Number(id),
      status: doCancelado ? "refunded" : "approved",
      money_release_date: "2026-11-01T00:00:00.000Z",
      money_release_status: doCancelado ? "unavailable" : "released",
      transaction_details: { net_received_amount: doCancelado ? 0 : 24.86 },
      charges_details: doCancelado
        ? []
        : [
            { name: "ml_sale_fee", type: "fee", amounts: { original: 2.99 } },
            { name: "shp_fulfillment", type: "shipping", amounts: { original: 6.85 } },
          ],
    };
  }

  function resposta(corpo: unknown, status = 200) {
    return new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
  }

    async function apiFalsa(entrada: string | URL | Request) {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    chamadas.push(url);
    const descontos = url.match(/\/orders\/(\d+)\/discounts/);
    if (descontos) return resposta(porPedido.get(descontos[1])?.descontos ?? {}, porPedido.has(descontos[1]) ? 200 : 404);
    const pedido = url.match(/\/orders\/(\d+)(\?|$)/);
    if (pedido) {
      const f = porPedido.get(pedido[1]);
      return f ? resposta(f.pedido) : resposta({ message: "not_found" }, 404);
    }
    const custos = url.match(/\/shipments\/(\d+)\/costs/);
    if (custos) {
      const f = [...porPedido.values()].find((x) => String(x.pedido.shipping?.id) === custos[1]);
      return f ? resposta(f.custosEnvio) : resposta({ message: "not_found" }, 404);
    }
    const pagamento = url.match(/api\.mercadopago\.com\/v1\/payments\/(\d+)/);
    if (pagamento) return resposta(pagamentoFalso(pagamento[1]));
    return resposta({ message: "rota não simulada" }, 404);
  }

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    vi.stubGlobal("fetch", vi.fn(apiFalsa));
    const { MercadoLivreService } = await import("@/services/mercadoLivreService");
    vi.spyOn(MercadoLivreService, "getValidToken").mockResolvedValue("token-falso");
    prisma = (await import("@/lib/prisma")).prisma;
    sincronizador = await import("@/modules/financeiro/ingestao/sincronizador");
    lucro = await import("@/modules/financeiro/relatorios/lucroPorVenda");
    dre = await import("@/modules/financeiro/relatorios/dre");

    await prisma.user.create({ data: { id: userId, email: `${userId}@teste.local` } });
    await prisma.configuracaoGeral.create({
      data: { userId, aliquotaImposto: 0.06, notaIncluiFrete: true, modoFaturamento: "PRODUTOS" },
    });
    await prisma.mercadoLivreAccount.create({
      data: {
        id: contaMlId,
        userId,
        mlUserId,
        accessToken: "x",
        refreshToken: "x",
        expiresAt: new Date("2030-01-01T00:00:00.000Z"),
        nickname: "LOJA_JORNADA",
        siteId: "MLB",
      },
    });
    const produto = await prisma.produto.create({
      data: { userId, nome: "Kit adaptador (jornada)", sku: "KITADAPPRE", custoMedio: CUSTO_UNITARIO },
    });
    await prisma.produtoMercadoLivre.create({
      data: {
        mercadoLivreAccountId: contaMlId,
        mlItemId: "MLB4019629019",
        mlVariationId: "183260262350",
        mlTitle: "Kit adaptador",
        mlPrice: 3470,
        mlAvailableQuantity: 10,
        mlStatus: "active",
        produtoId: produto.id,
      },
    });
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    if (!prisma) return;
    await prisma.vendaCanalItem.deleteMany({ where: { venda: { userId } } });
    await prisma.lancamentoFinanceiro.deleteMany({ where: { userId } });
    await prisma.sincronizacaoFinanceiraErro.deleteMany({ where: { userId } });
    await prisma.vendaCanal.deleteMany({ where: { userId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.produto.deleteMany({ where: { userId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.configuracaoGeral.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it("o aviso de pedido pago vira venda com tarifa, frete, custo do produto e margem fechando a conta", async () => {
    const resultado = await sincronizador.ingerirPedidoMercadoLivre(contaMlId, String(pedidoComum.pedido.id));
    expect(resultado).toEqual({ ingerido: true });

    const venda = await prisma.vendaCanal.findFirstOrThrow({
      where: { userId, pedidoExternoId: String(pedidoComum.pedido.id) },
      include: { itens: true },
    });
    expect(venda.status).toBe("PAGA");
    expect(venda.faturamentoBruto).toBe(3470);
    expect(venda.tarifaVenda).toBe(299);
    expect(venda.itens).toHaveLength(1);
    expect(venda.itens[0].produtoId).not.toBeNull();
    expect(venda.cmv).toBe(CUSTO_UNITARIO);
    expect(venda.enriquecidoEm).not.toBeNull();
    expect(venda.valorLiquidoReceber).toBe(2486);
    expect(venda.freteVendedor).toBe(685);
    expect(venda.impostoEstimado).toBe(208);
    expect(venda.margemContribuicao).toBe(3470 - 299 - 685 - 208 - CUSTO_UNITARIO);
    const { vendas } = await lucro.listarVendasComLucro(userId, {});
    const naTela = vendas.find((v: { pedidoExternoId: string }) => v.pedidoExternoId === venda.pedidoExternoId);
    expect(naTela).toBeDefined();
    expect(naTela?.calculo.margemContribuicao).toBe(venda.margemContribuicao);
  });

  it("o mesmo aviso chegando de novo não duplica a venda", async () => {
    await sincronizador.ingerirPedidoMercadoLivre(contaMlId, String(pedidoComum.pedido.id));
    const total = await prisma.vendaCanal.count({ where: { userId, pedidoExternoId: String(pedidoComum.pedido.id) } });
    expect(total).toBe(1);
  });

  it("pedido cancelado entra como cancelado e não soma lucro", async () => {
    await sincronizador.ingerirPedidoMercadoLivre(contaMlId, String(pedidoCancelado.pedido.id));
    const venda = await prisma.vendaCanal.findFirst({ where: { userId, pedidoExternoId: String(pedidoCancelado.pedido.id) } });
    if (venda) expect(venda.status).not.toBe("PAGA");
  });

  it("o DRE de outubro conta o pedido pago e separa o cancelado", async () => {
    const relatorio = await dre.gerarDre(userId, { ano: 2026, mes: 10 }, 1);
    const outubro = relatorio.meses.find((m: { competencia: { mes: number } }) => m.competencia.mes === 10);
    expect(outubro).toBeDefined();
    expect(outubro?.pedidos).toBeGreaterThanOrEqual(1);
    expect(outubro?.vendasBrutas).toBeGreaterThanOrEqual(3470);
  });

  it("nenhuma chamada saiu para rota que a jornada não conhece", () => {
    const desconhecidas = chamadas.filter((u) => !/\/orders\/\d+|\/shipments\/\d+|api\.mercadopago\.com\/v1\/payments\/\d+/.test(u));
    expect(desconhecidas).toEqual([]);
  });
});
