import { describe, expect, it } from "vitest";
import { custoUnitarioParaMedia, custosEfetivosDasLinhas, lerCustosDaNota } from "../custoEfetivo";

describe("custo unitário efetivo do pedido de compra", () => {
  it("rateia frete, IPI, ST, seguro e outras pelo valor de cada linha e tira o desconto", () => {
    const [a, b] = custosEfetivosDasLinhas(
      [
        { custo: 1000, quantidade: 2, multiplicador: 12 },
        { custo: 500, quantidade: 10, multiplicador: 1 },
      ],
      { freteCompra: 2900, ipi: 1450, icmsSt: 0, seguro: 0, outrasDespesas: 290, desconto: 1450 }
    );
    expect(a.valorDaLinha).toBe(24000);
    expect(b.valorDaLinha).toBe(5000);
    expect(a.freteCompra + b.freteCompra).toBe(2900);
    expect(a.freteCompra).toBe(2400);
    expect(a.total).toBe(24000 + 2400 + 1200 + 240 - 1200);
    expect(a.custoUnitarioEfetivo).toBe(Math.round(26640 / 24));
    expect(b.custoUnitarioEfetivo).toBe(Math.round((5000 + 500 + 250 + 50 - 250) / 10));
  });

  it("sem custos na nota o efetivo é o próprio custo", () => {
    const [linha] = custosEfetivosDasLinhas([{ custo: 731, quantidade: 3, multiplicador: 1 }], lerCustosDaNota({}));
    expect(linha.custoUnitarioEfetivo).toBe(731);
  });

  it("linha sem unidades não tem custo efetivo e a média usa o custo quando não há efetivo", () => {
    expect(custosEfetivosDasLinhas([{ custo: 100, quantidade: 0, multiplicador: 1 }], lerCustosDaNota({}))[0].custoUnitarioEfetivo).toBeNull();
    expect(custoUnitarioParaMedia({ custo: 100, custoUnitarioEfetivo: null })).toBe(100);
    expect(custoUnitarioParaMedia({ custo: 100, custoUnitarioEfetivo: 120 })).toBe(120);
  });

  it("recusa valor negativo ou quebrado", () => {
    expect(() => lerCustosDaNota({ ipi: -1 })).toThrow("ipi");
    expect(() => lerCustosDaNota({ freteCompra: 10.5 })).toThrow("freteCompra");
  });
});
