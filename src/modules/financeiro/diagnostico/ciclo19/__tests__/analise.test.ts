import { describe, expect, it } from "vitest";
import { anonimizarCustosEnvio, anonimizarPagamento, anonimizarPedido, removerChavesSensiveis, removerSegredosDoTexto } from "../anonimizar";
import {
  analisarVenda,
  classificarComoHoje,
  cobrancasDescartadasDoVendedor,
  freteMedioPorAnuncio,
  hipotese1,
  hipotese3,
  hipotese5,
  impactoPorMes,
  margensDeProduto,
  tabelaDeCobrancas,
  totaisDeFrete,
  type AmostraVenda,
  type VendaGravada,
} from "../analise";
import { calcularEsperado, escolherGabarito } from "../gabarito";
import { montarGabaritoParaConferir, montarRelatorio } from "../relatorio";

const VENDEDOR = "111";

function gravada(parcial: Partial<VendaGravada> = {}): VendaGravada {
  return {
    pedidoExternoId: "2000000000000001",
    pacoteExternoId: null,
    dataVenda: "2026-11-10T15:00:00.000Z",
    status: "PAGA",
    logistica: "cross_docking",
    faturamentoBruto: 4990,
    valorEstornado: 0,
    tarifaVenda: 600,
    freteVendedor: 2000,
    freteComprador: 2000,
    freteOrigem: "PAGAMENTO_CONFIRMADO",
    cmv: 2000,
    adsAtribuido: 0,
    margemHoje: 4990 - 600 - 2000 - 2000,
    itens: [{ anuncioExternoId: "MLB1", quantidade: 1, precoUnitario: 4990, produtoId: "p1", custoUnitario: 2000 }],
    cobrancas: [],
    ...parcial,
  };
}

function pagamento(cobrancas: Array<[string, string, string, number]>, extra: Record<string, unknown> = {}) {
  return anonimizarPagamento({
    id: 99,
    status: "approved",
    payer: { email: "comprador@exemplo.com", identification: { number: "12345678900" } },
    card: { last_four_digits: "1234" },
    charges_details: cobrancas.map(([name, type, from, original]) => ({
      name,
      type,
      accounts: { from, to: "mp" },
      amounts: { original, refunded: 0 },
    })),
    transaction_details: { net_received_amount: 10, total_paid_amount: 69.9 },
    ...extra,
  });
}

function custos(receiver: number, sender: number, bruto: number) {
  return anonimizarCustosEnvio(
    {
      gross_amount: bruto,
      receiver: { user_id: 555, cost: receiver },
      senders: [{ user_id: Number(VENDEDOR), cost: sender, compensations: [] }],
    },
    VENDEDOR
  );
}

function pedido(total: number, pago: number, parcelas = 1) {
  return anonimizarPedido({
    id: 2000000000000001,
    total_amount: total,
    paid_amount: pago,
    buyer: { nickname: "COMPRADOR", first_name: "Ana" },
    order_items: [{ item: { id: "MLB1", title: "Produto" }, quantity: 1, unit_price: total, sale_fee: 6 }],
    payments: [{ id: 99, status: "approved", installments: parcelas, total_paid_amount: pago }],
    shipping: { id: 77 },
  });
}

function amostra(parcial: Partial<AmostraVenda> = {}): AmostraVenda {
  return {
    gravada: gravada(),
    pedido: pedido(49.9, 69.9),
    pagamento: pagamento([
      ["ml_sale_fee", "fee", "collector", 5],
      ["mp_processing_fee", "fee", "collector", 1],
      ["shp_cross_docking", "shipping", "collector", 20],
    ]),
    custos: custos(20, 0, 20),
    erros: [],
    ...parcial,
  };
}

describe("anonimização", () => {
  it("guarda só os campos da lista e marca o remetente do vendedor", () => {
    const a = amostra();
    const texto = JSON.stringify(a);
    expect(texto).not.toContain("comprador@exemplo.com");
    expect(texto).not.toContain("12345678900");
    expect(texto).not.toContain("Ana");
    expect(texto).not.toContain("1234\"");
    expect((a.custos?.senders as Array<Record<string, unknown>>)[0].eh_vendedor).toBe(true);
    expect(JSON.stringify(a.custos)).not.toContain("555");
  });

  it("removerChavesSensiveis apaga token e e-mail de respostas soltas", () => {
    expect(removerChavesSensiveis({ access_token: "x", data: [{ email: "a@b.c", cost: 1 }] })).toEqual({
      access_token: "[removido]",
      data: [{ email: "[removido]", cost: 1 }],
    });
  });
});

describe("classificação como o Skubo faz hoje", () => {
  it("segue a ordem tarifa, retenção, frete e descarte", () => {
    expect(classificarComoHoje({ nome: "ml_sale_fee", tipo: "fee", origemMetadata: null, temReserva: false })).toBe("TARIFA");
    expect(classificarComoHoje({ nome: "mp_financing_1x_fee", tipo: "fee", origemMetadata: null, temReserva: false })).toBe("TARIFA");
    expect(classificarComoHoje({ nome: "fee_spl", tipo: "fee", origemMetadata: "direct-charges", temReserva: true })).toBe("RETENCAO");
    expect(classificarComoHoje({ nome: "shp_fulfillment", tipo: "shipping", origemMetadata: null, temReserva: false })).toBe("FRETE");
    expect(classificarComoHoje({ nome: "ml_fixed_fee", tipo: "fee", origemMetadata: null, temReserva: false })).toBe("DESCARTADA");
  });
});

describe("hipóteses", () => {
  it("hipótese 1 confirma quando o frete gravado do vendedor é o que o comprador pagou", () => {
    const linhas = [analisarVenda(amostra())];
    const h = hipotese1(linhas);
    expect(h.situacao).toBe("CONFIRMADA");
    expect(h.valor).toBe(2000);
    expect(h.exemplos[0]).toContain("2000000000000001");
  });

  it("hipótese 1 é refutada quando o gravado bate com o custo real do envio", () => {
    const linhas = [analisarVenda(amostra({ gravada: gravada({ freteVendedor: 0 }) }))];
    expect(hipotese1(linhas).situacao).toBe("REFUTADA");
  });

  it("hipótese 3 soma cobrança do vendedor que hoje é descartada", () => {
    const a = amostra({
      pagamento: pagamento([
        ["ml_sale_fee", "fee", "collector", 5],
        ["ml_fixed_fee", "fee", "collector", 6.25],
        ["ml_fixed_fee", "fee", "payer", 1],
      ]),
      gravada: gravada({ itens: [{ anuncioExternoId: "MLB1", quantidade: 1, precoUnitario: 4990, produtoId: "p1", custoUnitario: 2000 }] }),
    });
    const h = hipotese3([a]);
    expect(h.situacao).toBe("CONFIRMADA");
    expect(h.valor).toBe(625);
    const [descartada] = cobrancasDescartadasDoVendedor([a]);
    expect(descartada.somaAbaixoDe79DepoisDeMarco).toBe(625);
  });

  it("hipótese 3 desconta os juros que o comprador repassa ao vendedor", () => {
    const a = amostra({
      pagamento: anonimizarPagamento({
        id: 98,
        status: "approved",
        charges_details: [
          { name: "financing_transfer", type: "fee", accounts: { from: "payer", to: "collector" }, amounts: { original: 1.77, refunded: 0 } },
          { name: "financing_fee", type: "fee", accounts: { from: "collector", to: "mp" }, amounts: { original: 1.77, refunded: 0 } },
        ],
        transaction_details: { net_received_amount: 1.8, total_paid_amount: 18.17 },
      }),
    });
    expect(hipotese3([a]).situacao).toBe("REFUTADA");
    expect(cobrancasDescartadasDoVendedor([a])).toEqual([]);
    expect(analisarVenda(a).descartadasDoVendedor).toBe(0);
  });

  it("hipótese 5 confirma quando o pago menos o total inclui juros do parcelamento", () => {
    const linhas = [analisarVenda(amostra({ pedido: pedido(49.9, 75.3, 3) }))];
    const h = hipotese5(linhas);
    expect(h.situacao).toBe("CONFIRMADA");
    expect(h.valor).toBe(540);
  });

  it("sem venda parcelada a hipótese 5 fica sem dados", () => {
    expect(hipotese5([analisarVenda(amostra())]).situacao).toBe("SEM_DADOS");
  });
});

describe("tabelas", () => {
  it("agrupa cobranças por nome, tipo, origem e destino", () => {
    const tabela = tabelaDeCobrancas([amostra(), amostra()]);
    const frete = tabela.find((t) => t.nome === "shp_cross_docking");
    expect(frete).toMatchObject({ vezes: 2, soma: 4000, de: "collector", classeHoje: "FRETE" });
  });

  it("totaliza frete gravado e real por faixa", () => {
    const [total] = totaisDeFrete([analisarVenda(amostra())], (l) => l.faixa);
    expect(total).toMatchObject({ chave: "DE_19_A_78", vendedorGravado: 2000, vendedorReal: 0, compradorReal: 2000 });
  });

  it("refaz a margem do produto com frete real, imposto, embalagem e quantidade do kit", () => {
    const a = amostra();
    const fretes = freteMedioPorAnuncio([analisarVenda(a)], [a]);
    const [margem] = margensDeProduto(
      [
        {
          id: "k",
          sku: "KIT-3",
          nome: "Kit com 3",
          isKit: true,
          custoMedio: null,
          custoEmbalagem: 50,
          componentes: [{ quantidade: 3, custoMedio: 1000 }],
          anuncios: [
            {
              mlItemId: "MLB1",
              mlStatus: "active",
              mlPrice: 4990,
              mlTarifaVenda: 600,
              mlCustoFrete: 4500,
              mlFreeShipping: true,
              mlListingType: "gold_special",
            },
          ],
        },
      ],
      fretes,
      0.06,
      true
    );
    expect(margem.margemHoje).toBe(4990 - 600 - 4500 - 1000);
    expect(margem.custoRecalculado).toBe(3050);
    expect(margem.imposto).toBe(Math.round((4990 + 2000) * 0.06));
    expect(margem.margemRecalculada).toBe(4990 - 600 - 0 - Math.round(6990 * 0.06) - 3050);
  });
});

describe("impacto por mês", () => {
  it("aplica a média da amostra por faixa e logística às vendas do mês", () => {
    const a = amostra();
    const [mes] = impactoPorMes(
      [
        {
          competencia: "2026-11",
          vendas: 10,
          faturamento: 49900,
          margemHoje: 1000,
          freteCompradorValidas: 20000,
          vendasPorBalde: { "DE_19_A_78|COLETA_AGENCIA": 10 },
          cobrancasDescartadas: {},
        },
      ],
      [analisarVenda(a)],
      [a],
      0.06
    );
    expect(mes.freteDoComprador).toBe(20000);
    expect(mes.impostoSobreFrete).toBe(1200);
    expect(mes.margemCorrigida).toBe(1000 + 20000 - 1200);
  });
});

describe("gabarito", () => {
  it("escolhe as vendas que cobrem mais casos primeiro", () => {
    const escolhidas = escolherGabarito(
      [
        { indice: 0, categorias: ["ABAIXO_19"] },
        { indice: 1, categorias: ["ABAIXO_19", "FULL", "KIT"] },
        { indice: 2, categorias: ["FULL"] },
        { indice: 3, categorias: ["CANCELADA"] },
      ],
      2
    );
    expect(escolhidas.map((e) => e.indice)).toEqual([1, 3]);
  });

  it("depois de cobrir os casos completa com combinações ainda não escolhidas", () => {
    const escolhidas = escolherGabarito(
      [
        { indice: 0, categorias: ["ABAIXO_19", "FULL"] },
        { indice: 1, categorias: ["ABAIXO_19", "FULL"] },
        { indice: 2, categorias: ["FULL", "ABAIXO_19"] },
        { indice: 3, categorias: ["FULL"] },
      ],
      3
    );
    expect(escolhidas.map((e) => e.indice)).toEqual([0, 3, 1]);
  });

  it("calcula o esperado só das fontes primárias", () => {
    const esperado = calcularEsperado(
      amostra({
        pagamento: pagamento([
          ["ml_sale_fee", "fee", "collector", 5],
          ["mp_processing_fee", "fee", "collector", 1],
          ["ml_fixed_fee", "fee", "collector", 6.25],
          ["shp_cross_docking", "shipping", "collector", 20],
        ]),
      }),
      ["DE_19_A_78"],
      0.06
    );
    expect(esperado).toMatchObject({
      faturamento: 4990,
      freteComprador: 2000,
      freteVendedor: 0,
      subsidioMl: 0,
      tarifaTotal: 600,
      cobrancasExtras: { ml_fixed_fee: 625 },
      imposto: { base: 6990, valor: 419 },
      custo: 2000,
      totalNota: 6990,
    });
    expect(esperado.margemContribuicao).toBe(4990 - 419 - 600 - 0 - 625 - 2000);
  });
});

describe("relatório", () => {
  it("avisa no topo quando uma hipótese é refutada e não tem travessão", () => {
    const a = amostra({ gravada: gravada({ freteVendedor: 0 }) });
    const linhas = [analisarVenda(a)];
    const texto = montarRelatorio({
      geradoEm: new Date("2026-11-22T12:00:00Z"),
      conta: "LOJA",
      vendasAnalisadas: 1,
      vendasComErro: 0,
      errosFrequentes: [],
      aliquota: 0.06,
      hipotese1: hipotese1(linhas),
      hipotese3: hipotese3([a]),
      hipotese5: hipotese5(linhas),
      cobrancas: tabelaDeCobrancas([a]),
      fretePorFaixa: totaisDeFrete(linhas, (l) => l.faixa),
      fretePorLogistica: totaisDeFrete(linhas, (l) => l.logistica),
      descartadas: [],
      margens: [],
      listCost: [],
      ads: [{ nome: "Anunciante", caminho: "/advertising/advertisers?product_id=PADS", apiVersion: "1", status: 200, chaves: ["advertisers"], amostra: "{}" }],
      impacto: [],
    });
    expect(texto).toContain("**Refutado:** Hipótese 1");
    expect(texto).not.toMatch(/[—–]/);
    expect(montarGabaritoParaConferir([calcularEsperado(a, ["FULL"], 0.06)], new Date())).toContain("2000000000000001");
  });
});

describe("segredos no texto", () => {
  it("tira o token que o Mercado Livre devolve dentro da mensagem de erro", () => {
    const corpo = {
      error: "not_found",
      message: "No static resource for request 'https://api.mercadolibre.com/x?access_token=APP_USR-1234567890123456-112219-abcdef0123456789abcdef0123456789-123456789&advertiser_id=1'.",
    };
    const limpo = JSON.stringify(removerChavesSensiveis(corpo));
    expect(limpo).not.toContain("APP_USR-1234567890123456");
    expect(limpo).toContain("access_token=[removido]");
    expect(removerSegredosDoTexto("Authorization: Bearer abc.def-123 e TG-5f2a9c1e0b3d4a0001abc-99")).toBe("Authorization: Bearer [removido] e [token removido]");
  });
});
