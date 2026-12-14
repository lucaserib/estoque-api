import { describe, expect, it } from "vitest";
import { compararPagamentos } from "../comparacao";

describe("comparação de pagamentos do Mercado Pago com o Skubo", () => {
  it("separa o que falta, o valor diferente e a situação diferente; valor vence situação", () => {
    const resultado = compararPagamentos(
      [
        { id: "1", status: "approved", valorCentavos: 3790 },
        { id: "2", status: "approved", valorCentavos: 9000 },
        { id: "3", status: "refunded", valorCentavos: 3790 },
        { id: "4", status: "approved", valorCentavos: 12900 },
        { id: "5", status: "refunded", valorCentavos: 100 },
      ],
      [
        { id: "2", status: "approved", valorCentavos: 10000 },
        { id: "3", status: "approved", valorCentavos: 3790 },
        { id: "4", status: "approved", valorCentavos: 12900 },
        { id: "5", status: "approved", valorCentavos: 200 },
      ]
    );
    expect(resultado).toEqual({ faltaNoSkubo: ["1"], valorDiferente: ["2", "5"], situacaoDiferente: ["3"], iguais: 1 });
  });
});
