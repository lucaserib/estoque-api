import { describe, expect, it } from "vitest";
import { cicloDoMes, degrauDoConsumo, limiteParaNivel, nivelDoDisjuntor } from "../orcamento";

const TETO = 1_000;

describe("degraus do teto por conta", () => {
  it("até 80% o modelo principal vale; de 80% a 100% só o rápido; em 100% só código", () => {
    expect(degrauDoConsumo({ usadoMicro: 0, tetoMicro: TETO, temCreditoPago: false, disjuntorDesligado: false })).toBe("PRINCIPAL");
    expect(degrauDoConsumo({ usadoMicro: 799, tetoMicro: TETO, temCreditoPago: false, disjuntorDesligado: false })).toBe("PRINCIPAL");
    expect(degrauDoConsumo({ usadoMicro: 800, tetoMicro: TETO, temCreditoPago: false, disjuntorDesligado: false })).toBe("RAPIDO");
    expect(degrauDoConsumo({ usadoMicro: 1_000, tetoMicro: TETO, temCreditoPago: false, disjuntorDesligado: false })).toBe("SO_CODIGO");
  });

  it("crédito pago e não usado segue no rápido com folga de 10% do teto", () => {
    expect(degrauDoConsumo({ usadoMicro: 1_050, tetoMicro: TETO, temCreditoPago: true, disjuntorDesligado: false })).toBe("FOLGA");
    expect(degrauDoConsumo({ usadoMicro: 1_100, tetoMicro: TETO, temCreditoPago: true, disjuntorDesligado: false })).toBe("SO_CODIGO");
  });

  it("disjuntor da plataforma desarmado leva toda conta para só código", () => {
    expect(degrauDoConsumo({ usadoMicro: 0, tetoMicro: TETO, temCreditoPago: true, disjuntorDesligado: true })).toBe("SO_CODIGO");
  });

  it("limite de cada nível de modelo dentro do teto", () => {
    expect(limiteParaNivel("PRINCIPAL", TETO, false)).toBe(800);
    expect(limiteParaNivel("RAPIDO", TETO, false)).toBe(1_000);
    expect(limiteParaNivel("RAPIDO", TETO, true)).toBe(1_100);
  });

  it("teto zero nunca libera chamada", () => {
    expect(degrauDoConsumo({ usadoMicro: 0, tetoMicro: 0, temCreditoPago: true, disjuntorDesligado: false })).toBe("SO_CODIGO");
  });
});

describe("disjuntor da plataforma", () => {
  it("avisa em 50, 80 e 100% do teto", () => {
    expect(nivelDoDisjuntor(49, 100)).toBe(0);
    expect(nivelDoDisjuntor(50, 100)).toBe(50);
    expect(nivelDoDisjuntor(85, 100)).toBe(80);
    expect(nivelDoDisjuntor(100, 100)).toBe(100);
    expect(nivelDoDisjuntor(1, 0)).toBe(0);
  });
});

describe("ciclo do orçamento", () => {
  it("usa o mês de São Paulo quando a conta não tem período de plano", () => {
    const ciclo = cicloDoMes(new Date("2026-12-01T02:00:00.000Z"));
    expect(ciclo.chave).toBe("mes:2026-11");
    expect(ciclo.inicio.toISOString()).toBe("2026-11-01T03:00:00.000Z");
    expect(ciclo.fim.toISOString()).toBe("2026-12-01T03:00:00.000Z");
  });
});
