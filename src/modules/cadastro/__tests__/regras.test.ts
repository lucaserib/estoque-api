import { describe, expect, it } from "vitest";
import { gtinValido } from "@/lib/gtin";
import { categoriaDaDespesa, aliquotaValida, prazoPadraoValido } from "../conta";
import { dadosDeCustoManual } from "../produtos";
import { cnpjSomenteDigitos } from "../fornecedores";

describe("regras dos serviços de cadastro", () => {
  it("valida GTIN-8, 12, 13 e 14 pelo dígito verificador", () => {
    expect(gtinValido("7891234567895")).toBe(true);
    expect(gtinValido("7891234567890")).toBe(false);
    expect(gtinValido("96385074")).toBe(true);
    expect(gtinValido("036000291452")).toBe(true);
    expect(gtinValido("17891234567892")).toBe(true);
    expect(gtinValido("0000000000000")).toBe(false);
    expect(gtinValido("12345")).toBe(false);
  });

  it("escolhe a categoria da despesa pelo nome", () => {
    expect(categoriaDaDespesa("Aluguel do galpão")).toBe("Ocupação");
    expect(categoriaDaDespesa("Salário da ajudante")).toBe("Pessoal");
    expect(categoriaDaDespesa("Mensalidade do Bling")).toBe("Software e assinaturas");
    expect(categoriaDaDespesa("Contador")).toBe("Contabilidade e jurídico");
    expect(categoriaDaDespesa("Café")).toBe("Administrativas");
  });

  it("valida alíquota, prazo padrão, custo e CNPJ", () => {
    expect(aliquotaValida(0.06)).toBe(0.06);
    expect(() => aliquotaValida(6)).toThrow(/entre 0 e 1/);
    expect(prazoPadraoValido(15)).toBe(15);
    expect(() => prazoPadraoValido(400)).toThrow();
    expect(dadosDeCustoManual(1240.4)).toMatchObject({ custoMedio: 1240, custoOrigem: "MANUAL" });
    expect(() => dadosDeCustoManual(-1)).toThrow();
    expect(cnpjSomenteDigitos("12.345.678/0001-95")).toBe("12345678000195");
    expect(cnpjSomenteDigitos("123")).toBeNull();
  });
});
