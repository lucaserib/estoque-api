import { describe, expect, it } from "vitest";
import {
  baseDoImposto,
  calcularImposto,
  competenciaAnterior,
  competenciaDe,
  lerAliquotasPorTributo,
  resolverAliquota,
  somarTributos,
} from "../imposto";
import { aliquotaEfetivaAnexoI, faixaDoRbt12 } from "../simplesNacional";

const TABELA = {
  padrao: 0.04,
  porCompetencia: {
    "2026-09": { aliquota: 0.061, origem: "CONTADOR" as const },
    "2026-10": { aliquota: 0.0625, origem: "CONTADOR" as const },
  },
};

describe("alíquota por competência", () => {
  it("usa a informada do mês", () => {
    expect(resolverAliquota("2026-10", TABELA)).toMatchObject({ aliquota: 0.0625, origem: "CONTADOR", estimada: false });
  });

  it("sem alíquota do mês, usa a do último mês informado e marca como estimada", () => {
    expect(resolverAliquota("2026-11", TABELA)).toMatchObject({
      aliquota: 0.0625,
      origem: "MES_ANTERIOR",
      competenciaFonte: "2026-10",
      estimada: true,
    });
  });

  it("antes de qualquer mês informado, cai na alíquota da configuração", () => {
    expect(resolverAliquota("2026-08", TABELA)).toMatchObject({ aliquota: 0.04, origem: "CONFIGURACAO", estimada: true });
  });

  it("competência pelo fuso de São Paulo", () => {
    expect(competenciaDe(new Date("2026-12-01T02:30:00.000Z"))).toBe("2026-11");
    expect(competenciaAnterior("2026-01")).toBe("2025-12");
    expect(competenciaAnterior("2026-11", 12)).toBe("2025-11");
  });
});

describe("base do imposto", () => {
  it("leva o frete do comprador quando a nota leva o frete", () => {
    expect(baseDoImposto(4990, 1995, true)).toBe(6985);
    expect(baseDoImposto(4990, 1995, false)).toBe(4990);
    const memoria = calcularImposto(4990, 1995, true, resolverAliquota("2026-10", TABELA));
    expect(memoria.valor).toBe(Math.round(6985 * 0.0625));
  });
});

describe("Simples Nacional, Anexo I (LC 155/2016)", () => {
  it("alíquota efetiva = (RBT12 × nominal − parcela) ÷ RBT12", () => {
    const r = aliquotaEfetivaAnexoI(50_000_000);
    expect(r?.faixa.ordem).toBe(3);
    expect(r?.aliquota).toBeCloseTo((500000 * 0.095 - 13860) / 500000, 6);
  });

  it("primeira faixa é 4% e acima de R$ 4,8 milhões não há faixa", () => {
    expect(aliquotaEfetivaAnexoI(10_000_000)?.aliquota).toBe(0.04);
    expect(faixaDoRbt12(480_000_001)).toBeNull();
    expect(faixaDoRbt12(18_000_001)?.ordem).toBe(2);
  });
});

describe("Lucro Presumido e Real", () => {
  it("soma os tributos informados pelo contador e ignora valores inválidos", () => {
    const aliquotas = lerAliquotasPorTributo({ pis: 0.0065, cofins: 0.03, icms: 0.18, irpj: "x", csll: -1 });
    expect(aliquotas).toEqual({ pis: 0.0065, cofins: 0.03, icms: 0.18 });
    expect(somarTributos(aliquotas)).toBe(0.2165);
  });
});
