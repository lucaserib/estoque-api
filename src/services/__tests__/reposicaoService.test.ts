import { describe, it, expect } from "vitest";
import {
  calcularSugestaoReposicao,
  explodirDemandaKits,
  calcularCapitalParado,
  DadosProdutoReposicao,
} from "@/services/reposicaoService";

function dadosBase(
  overrides: Partial<DadosProdutoReposicao> = {}
): DadosProdutoReposicao {
  return {
    produtoId: "p1",
    nome: "Produto Teste",
    sku: "SKU1",
    custoMedio: 1000,
    vendas30Dias: 30,
    vendasPeriodoAnteriorDias: 60,
    estoqueLocal: 10,
    estoqueFullDisponivel: 0,
    estoqueFullEmTransito: 0,
    estoqueFullIndisponivel: 0,
    pedidosEmAbertoUnidades: 0,
    temAnuncioFull: false,
    fornecedorPrincipal: null,
    config: {
      avgDeliveryDays: 7,
      fullReleaseDays: 3,
      safetyStock: 10,
      minCoverageDays: 30,
      analysisPeriodDays: 90,
    },
    ...overrides,
  };
}

describe("calcularSugestaoReposicao", () => {
  it("pedido em aberto reduz a quantidade sugerida", () => {
    const semPedido = calcularSugestaoReposicao(dadosBase());
    const comPedido = calcularSugestaoReposicao(
      dadosBase({ pedidosEmAbertoUnidades: 50 })
    );

    expect(semPedido.quantidadeSugeridaCompraUnidades).toBeGreaterThan(0);
    expect(comPedido.quantidadeSugeridaCompraUnidades).toBeLessThan(
      semPedido.quantidadeSugeridaCompraUnidades
    );
    expect(comPedido.estoqueDisponivel).toBe(
      semPedido.estoqueDisponivel + 50
    );
  });

  it("arredonda a sugestão para o múltiplo de caixa do fornecedor", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        estoqueLocal: 0,
        fornecedorPrincipal: {
          fornecedorId: "f1",
          fornecedorNome: "Fornecedor X",
          prazoEntregaDias: 7,
          quantidadeMinima: null,
          multiplicador: 12,
        },
      })
    );

    expect(resultado.quantidadeSugeridaCompraUnidades % 12).toBe(0);
    expect(resultado.quantidadeSugeridaCompraUnidades).toBeGreaterThan(0);
  });

  it("respeita a quantidadeMinima do fornecedor mesmo quando a necessidade é menor", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        vendas30Dias: 1,
        vendasPeriodoAnteriorDias: 1,
        estoqueLocal: 9,
        config: {
          avgDeliveryDays: 7,
          fullReleaseDays: 3,
          safetyStock: 10,
          minCoverageDays: 30,
          analysisPeriodDays: 90,
        },
        fornecedorPrincipal: {
          fornecedorId: "f1",
          fornecedorNome: "Fornecedor X",
          prazoEntregaDias: 7,
          quantidadeMinima: 500,
          multiplicador: 1,
        },
      })
    );

    expect(resultado.quantidadeSugeridaCompraUnidades).toBe(500);
  });

  it("produto sem custo médio aparece com custoTotalCompra nulo", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ custoMedio: null, estoqueLocal: 0 })
    );

    expect(resultado.custoIndefinido).toBe(true);
    expect(resultado.custoTotalCompra).toBeNull();
    expect(resultado.quantidadeSugeridaCompraUnidades).toBeGreaterThan(0);
  });

  it("produto com custo médio calcula custoTotalCompra", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ custoMedio: 500, estoqueLocal: 0 })
    );

    expect(resultado.custoIndefinido).toBe(false);
    expect(resultado.custoTotalCompra).toBe(
      resultado.quantidadeSugeridaCompraUnidades * 500
    );
  });

  it("estoque bem acima do ponto de pedido não sugere compra", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ estoqueLocal: 10000 })
    );

    expect(resultado.quantidadeSugeridaCompraUnidades).toBe(0);
    expect(resultado.status).toBe("ok");
  });

  it("estoque zerado marca status crítico", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ estoqueLocal: 0, vendas30Dias: 0, vendasPeriodoAnteriorDias: 0 })
    );

    expect(resultado.status).toBe("critico");
  });

  it("lead time soma fullReleaseDays quando o produto vende pelo Full", () => {
    const semFull = calcularSugestaoReposicao(dadosBase({ temAnuncioFull: false }));
    const comFull = calcularSugestaoReposicao(dadosBase({ temAnuncioFull: true }));

    expect(comFull.leadTimeDias).toBe(semFull.leadTimeDias + 3);
  });

  it("sugere envio ao Full quando o Full está abaixo do necessário e há sobra local", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        temAnuncioFull: true,
        estoqueLocal: 100,
        estoqueFullDisponivel: 0,
        estoqueFullEmTransito: 0,
      })
    );

    expect(resultado.quantidadeSugeridaEnvioFull).toBeGreaterThan(0);
  });

  it("não sugere envio ao Full quando não vende por lá", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ temAnuncioFull: false, estoqueLocal: 100 })
    );

    expect(resultado.quantidadeSugeridaEnvioFull).toBe(0);
  });

  it("janela de 30 dias usa só vendas30Dias na demanda diária", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        vendas30Dias: 30,
        vendasPeriodoAnteriorDias: 0,
        config: {
          avgDeliveryDays: 7,
          fullReleaseDays: 3,
          safetyStock: 10,
          minCoverageDays: 30,
          analysisPeriodDays: 30,
        },
      })
    );

    expect(resultado.demandaDiaria).toBe(1);
  });

  it("janela de 60 dias pesa vendasPeriodoAnteriorDias sobre 30 dias restantes", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        vendas30Dias: 30,
        vendasPeriodoAnteriorDias: 15,
        config: {
          avgDeliveryDays: 7,
          fullReleaseDays: 3,
          safetyStock: 10,
          minCoverageDays: 30,
          analysisPeriodDays: 60,
        },
      })
    );

    expect(resultado.demandaDiaria).toBeCloseTo(1 * 0.7 + 0.5 * 0.3);
  });

  it("janela de 90 dias pesa vendasPeriodoAnteriorDias sobre 60 dias restantes", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({
        vendas30Dias: 30,
        vendasPeriodoAnteriorDias: 60,
        config: {
          avgDeliveryDays: 7,
          fullReleaseDays: 3,
          safetyStock: 10,
          minCoverageDays: 30,
          analysisPeriodDays: 90,
        },
      })
    );

    expect(resultado.demandaDiaria).toBeCloseTo(1 * 0.7 + 1 * 0.3);
  });
});

describe("explodirDemandaKits", () => {
  it("kit vendido gera demanda nos componentes", () => {
    const vendas = new Map([["kit-1", { v30: 10, v90: 20 }]]);
    const componentes = new Map([
      [
        "kit-1",
        [
          { produtoId: "componente-a", quantidade: 2 },
          { produtoId: "componente-b", quantidade: 1 },
        ],
      ],
    ]);

    const resultado = explodirDemandaKits(vendas, componentes);

    expect(resultado.get("componente-a")).toEqual({ v30: 20, v90: 40 });
    expect(resultado.get("componente-b")).toEqual({ v30: 10, v90: 20 });
    expect(resultado.get("kit-1")).toEqual({ v30: 10, v90: 20 });
  });

  it("soma a demanda explodida com a demanda direta já existente do componente", () => {
    const vendas = new Map([
      ["kit-1", { v30: 5, v90: 0 }],
      ["componente-a", { v30: 3, v90: 0 }],
    ]);
    const componentes = new Map([
      ["kit-1", [{ produtoId: "componente-a", quantidade: 1 }]],
    ]);

    const resultado = explodirDemandaKits(vendas, componentes);

    expect(resultado.get("componente-a")).toEqual({ v30: 8, v90: 0 });
  });

  it("produto sem kits associados não é alterado", () => {
    const vendas = new Map([["p1", { v30: 5, v90: 5 }]]);
    const resultado = explodirDemandaKits(vendas, new Map());

    expect(resultado.get("p1")).toEqual({ v30: 5, v90: 5 });
  });
});

describe("calcularCapitalParado", () => {
  const agora = new Date("2026-10-19T12:00:00Z");

  it("produto sem venda há mais do que o limite entra na lista, valorizado pelo custo", () => {
    const resultado = calcularCapitalParado(
      [{ id: "p1", nome: "Produto 1", sku: "SKU1", estoqueLocal: 10, custoMedio: 500 }],
      new Map([["p1", new Date("2026-06-01T00:00:00Z")]]),
      60,
      agora
    );

    expect(resultado).toHaveLength(1);
    expect(resultado[0].valorParado).toBe(5000);
    expect(resultado[0].diasSemVenda).toBeGreaterThanOrEqual(60);
  });

  it("produto vendido dentro do limite não entra na lista", () => {
    const resultado = calcularCapitalParado(
      [{ id: "p1", nome: "Produto 1", sku: "SKU1", estoqueLocal: 10, custoMedio: 500 }],
      new Map([["p1", new Date("2026-10-01T00:00:00Z")]]),
      60,
      agora
    );

    expect(resultado).toHaveLength(0);
  });

  it("produto nunca vendido entra na lista com diasSemVenda nulo", () => {
    const resultado = calcularCapitalParado(
      [{ id: "p1", nome: "Produto 1", sku: "SKU1", estoqueLocal: 5, custoMedio: 200 }],
      new Map(),
      60,
      agora
    );

    expect(resultado).toHaveLength(1);
    expect(resultado[0].diasSemVenda).toBeNull();
    expect(resultado[0].ultimaVenda).toBeNull();
  });

  it("produto sem estoque local não entra na lista mesmo sem venda recente", () => {
    const resultado = calcularCapitalParado(
      [{ id: "p1", nome: "Produto 1", sku: "SKU1", estoqueLocal: 0, custoMedio: 200 }],
      new Map(),
      60,
      agora
    );

    expect(resultado).toHaveLength(0);
  });

  it("produto sem custo médio entra na lista com valorParado nulo, nunca parcial", () => {
    const resultado = calcularCapitalParado(
      [{ id: "p1", nome: "Produto 1", sku: "SKU1", estoqueLocal: 10, custoMedio: null }],
      new Map(),
      60,
      agora
    );

    expect(resultado[0].valorParado).toBeNull();
  });
});

describe("calcularSugestaoReposicao — kits (Ciclo 12)", () => {
  const base = {
    produtoId: "p",
    nome: "P",
    sku: "P",
    custoMedio: 1000,
    vendas30Dias: 60,
    vendasPeriodoAnteriorDias: 0,
    estoqueLocal: 0,
    estoqueFullDisponivel: 0,
    estoqueFullEmTransito: 0,
    estoqueFullIndisponivel: 0,
    pedidosEmAbertoUnidades: 0,
    temAnuncioFull: false,
    fornecedorPrincipal: null,
    config: { avgDeliveryDays: 7, fullReleaseDays: 3, safetyStock: 10, minCoverageDays: 30, analysisPeriodDays: 30 },
  };

  it("kit nunca gera sugestão de compra (é montado, não comprado)", () => {
    const s = calcularSugestaoReposicao({ ...base, ehKit: true });
    expect(s.quantidadeSugeridaCompraUnidades).toBe(0);
    expect(s.ehKit).toBe(true);
  });

  it("unidades dentro de kits no Full contam como estoque do componente", () => {
    const sem = calcularSugestaoReposicao({ ...base });
    const com = calcularSugestaoReposicao({ ...base, estoqueEmKitsUnidades: 40 });
    expect(com.estoqueDisponivel).toBe(sem.estoqueDisponivel + 40);
    expect(com.quantidadeSugeridaCompraUnidades).toBeLessThan(sem.quantidadeSugeridaCompraUnidades);
  });
});

describe("calcularSugestaoReposicao, data limite (Ciclo 27)", () => {
  const janelaDe30 = { avgDeliveryDays: 7, fullReleaseDays: 3, safetyStock: 0, minCoverageDays: 30, analysisPeriodDays: 30 };

  it("a cobertura do Full divide o estoque do Full pela venda do Full, não pela venda total", () => {
    const resultado = calcularSugestaoReposicao(
      dadosBase({ temAnuncioFull: true, estoqueFullDisponivel: 60, vendas30Dias: 300, vendasPeriodoAnteriorDias: 0, vendaDiaFull: 2, config: janelaDe30 })
    );
    expect(resultado.demandaDiaria).toBe(10);
    expect(resultado.coberturaDiasFull).toBe(30);
  });

  it("a ruptura prevista sai do dia recebido e respeita a data de cada chegada", () => {
    const dados = dadosBase({ estoqueLocal: 100, vendas30Dias: 300, vendasPeriodoAnteriorDias: 0, config: janelaDe30 });
    expect(calcularSugestaoReposicao({ ...dados, hoje: "2026-12-22" }).dataRupturaPrevista).toBe("2027-01-01");
    expect(calcularSugestaoReposicao({ ...dados, hoje: "2026-12-22", chegadas: [{ dia: "2026-12-28", unidades: 50 }] }).dataRupturaPrevista).toBe("2027-01-06");
    expect(calcularSugestaoReposicao(dados).dataRupturaPrevista).toBeNull();
  });

  it("o alvo de cobertura do Full não é mais o tempo de liberação", () => {
    const dados = dadosBase({ temAnuncioFull: true, estoqueLocal: 1000, vendas30Dias: 300, vendasPeriodoAnteriorDias: 0, config: janelaDe30 });
    expect(calcularSugestaoReposicao(dados).quantidadeSugeridaEnvioFull).toBe(300);
    expect(calcularSugestaoReposicao({ ...dados, coberturaFullDias: 45 }).quantidadeSugeridaEnvioFull).toBe(450);
  });

  it("com a data limite calculada, a quantidade do envio vem dela", () => {
    const dados = dadosBase({ temAnuncioFull: true, estoqueLocal: 1000, vendas30Dias: 300, vendasPeriodoAnteriorDias: 0, config: janelaDe30 });
    expect(calcularSugestaoReposicao({ ...dados, prazo: null }).quantidadeSugeridaEnvioFull).toBe(0);
  });

  it("compra com data limite nesta semana vira sugestão e atenção, mesmo acima do ponto de pedido de antes", () => {
    const dados = dadosBase({ estoqueLocal: 100, vendas30Dias: 300, vendasPeriodoAnteriorDias: 0, config: { ...janelaDe30, safetyStock: 10 } });
    const semPrazo = calcularSugestaoReposicao(dados);
    expect(semPrazo).toMatchObject({ pontoPedido: 80, quantidadeSugeridaCompraUnidades: 0, status: "ok" });

    const compra = { comprarAte: "2026-12-23", motivo: "RUPTURA_NO_GALPAO" as const, ruptura: "2027-01-01", unidadesEmFalta: 0, situacao: "AGIR_HOJE" as const, confianca: "FIRME" as const, atraso: null };
    const prazo = { vendaDiaFull: 0, vendaDiaGalpao: 10, rupturaFull: null, rupturaGalpao: "2027-01-01", envio: null, compra, acao: "COMPRAR" as const, agirAte: "2026-12-23", situacao: "AGIR_HOJE" as const, confianca: "FIRME" as const, motivoDaConfianca: null, linhaDoTempo: [] };
    expect(calcularSugestaoReposicao({ ...dados, prazo })).toMatchObject({ quantidadeSugeridaCompraUnidades: 210, status: "atencao" });
    expect(calcularSugestaoReposicao({ ...dados, prazo: { ...prazo, compra: { ...compra, motivo: "ENVIO_AO_FULL", unidadesEmFalta: 336 } } }).quantidadeSugeridaCompraUnidades).toBe(336);
    expect(calcularSugestaoReposicao({ ...dados, prazo: { ...prazo, compra: { ...compra, situacao: "EM_DIA" } } })).toMatchObject({ quantidadeSugeridaCompraUnidades: 0, status: "ok" });
    expect(calcularSugestaoReposicao({ ...dados, prazo: { ...prazo, compra: { ...compra, confianca: "APROXIMADA", situacao: "ESTA_SEMANA" } } })).toMatchObject({ quantidadeSugeridaCompraUnidades: 0, status: "ok" });
  });
});
