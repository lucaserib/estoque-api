import { afterEach, describe, expect, it } from "vitest";
import {
  cartaoPendente,
  entraNoAvisoDaPrimeiraCobranca,
  fimDoAcessoAoCancelar,
  periodoAoAutorizar,
  primeiraCobrancaPendente,
  testeComCartaoLigado,
} from "../testeComCartao";

const AGORA = new Date("2026-12-22T12:00:00.000Z");
const DIA = 24 * 60 * 60 * 1000;
const FIM_DO_TESTE = new Date(AGORA.getTime() + 5 * DIA);

function assinatura(parcial: Record<string, unknown> = {}) {
  return {
    status: "TRIALING" as const,
    testeComCartao: false,
    billingCyclesCompleted: 0,
    trialEndsAt: FIM_DO_TESTE,
    currentPeriodStart: null as Date | null,
    currentPeriodEnd: null as Date | null,
    ...parcial,
  };
}

const confirmada = (parcial: Record<string, unknown> = {}) =>
  assinatura({ status: "ACTIVE", testeComCartao: true, currentPeriodStart: FIM_DO_TESTE, currentPeriodEnd: FIM_DO_TESTE, ...parcial });

afterEach(() => {
  delete process.env.TESTE_COM_CARTAO;
});

describe("testeComCartaoLigado", () => {
  it("só liga com TESTE_COM_CARTAO=1", () => {
    expect(testeComCartaoLigado()).toBe(false);
    process.env.TESTE_COM_CARTAO = "0";
    expect(testeComCartaoLigado()).toBe(false);
    process.env.TESTE_COM_CARTAO = "1";
    expect(testeComCartaoLigado()).toBe(true);
  });
});

describe("início do teste", () => {
  it("conta criada com a variável ligada espera o cartão", () => {
    expect(cartaoPendente(assinatura({ testeComCartao: true }), true)).toBe(true);
  });

  it("transição: teste começado sem cartão termina sem pedir cartão", () => {
    expect(cartaoPendente(assinatura({ testeComCartao: false }), true)).toBe(false);
  });

  it("variável desligada depois: ninguém fica esperando cartão", () => {
    expect(cartaoPendente(assinatura({ testeComCartao: true }), false)).toBe(false);
  });

  it("cartão confirmado não espera mais", () => {
    expect(cartaoPendente(confirmada(), true)).toBe(false);
  });
});

describe("período ao autorizar o cartão", () => {
  it("durante o teste: nada foi pago, o período termina na data da primeira cobrança", () => {
    expect(periodoAoAutorizar(FIM_DO_TESTE, AGORA, "MONTHLY")).toEqual({ inicio: FIM_DO_TESTE, fim: FIM_DO_TESTE });
  });

  it("depois do teste: a cobrança é agora e o período é de um mês", () => {
    expect(periodoAoAutorizar(null, AGORA, "MONTHLY")).toEqual({ inicio: AGORA, fim: new Date("2027-01-22T12:00:00.000Z") });
  });

  it("anual depois do teste: um ano", () => {
    expect(periodoAoAutorizar(new Date(AGORA.getTime() - DIA), AGORA, "ANNUAL").fim).toEqual(new Date("2027-12-22T12:00:00.000Z"));
  });
});

describe("primeira cobrança pendente", () => {
  it("cartão confirmado no teste: a data é o fim do teste", () => {
    expect(primeiraCobrancaPendente(confirmada(), AGORA)).toEqual(FIM_DO_TESTE);
  });

  it("já cobrada uma vez: não há primeira cobrança pendente", () => {
    expect(primeiraCobrancaPendente(confirmada({ billingCyclesCompleted: 1 }), AGORA)).toBeNull();
  });

  it("início no passado (assinante antigo): não é primeira cobrança", () => {
    expect(primeiraCobrancaPendente(confirmada({ currentPeriodStart: new Date(AGORA.getTime() - 40 * DIA) }), AGORA)).toBeNull();
  });

  it("ainda em teste sem cartão: nada a cobrar", () => {
    expect(primeiraCobrancaPendente(assinatura({ testeComCartao: true }), AGORA)).toBeNull();
  });
});

describe("aviso antes da primeira cobrança", () => {
  it("entra a 2 dias da cobrança", () => {
    expect(entraNoAvisoDaPrimeiraCobranca(confirmada({ currentPeriodStart: new Date(AGORA.getTime() + 2 * DIA) }), AGORA)).toBe(true);
  });

  it("não entra com mais de 2 dias de antecedência", () => {
    expect(entraNoAvisoDaPrimeiraCobranca(confirmada(), AGORA)).toBe(false);
  });

  it("não entra depois de cobrada", () => {
    expect(entraNoAvisoDaPrimeiraCobranca(confirmada({ billingCyclesCompleted: 1, currentPeriodStart: new Date(AGORA.getTime() + DIA) }), AGORA)).toBe(false);
  });
});

describe("cancelamento", () => {
  it("antes da primeira cobrança: usa até o fim do teste, sem mês grátis", () => {
    expect(fimDoAcessoAoCancelar(confirmada({ currentPeriodEnd: new Date(FIM_DO_TESTE.getTime() + 31 * DIA) }), AGORA)).toEqual(FIM_DO_TESTE);
  });

  it("depois de pago: usa até o fim do período pago", () => {
    const fimPago = new Date(AGORA.getTime() + 20 * DIA);
    expect(fimDoAcessoAoCancelar(confirmada({ billingCyclesCompleted: 1, currentPeriodStart: new Date(AGORA.getTime() - 10 * DIA), currentPeriodEnd: fimPago }), AGORA)).toEqual(fimPago);
  });

  it("em teste, sem cartão autorizado: usa até o fim do teste", () => {
    expect(fimDoAcessoAoCancelar(assinatura(), AGORA)).toEqual(FIM_DO_TESTE);
  });
});
