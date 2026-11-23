import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NfeInvalidaError, lerNfe, multiplicadorDoItem } from "../nfe";

const pasta = path.join(__dirname, "fixtures");
const ler = (nome: string) => fs.readFileSync(path.join(pasta, nome), "utf8");

describe("leitura da NF-e de compra", () => {
  it("lê emitente, chave e itens com custo por unidade e embalagem", () => {
    const nota = lerNfe(ler("nfe-3-itens.xml"));
    expect(nota.chave).toBe("35261112345678000195550010000012341000012345");
    expect(nota.numero).toBe("1234");
    expect(nota.emitente).toEqual({ cnpj: "12345678000195", nome: "DISTRIBUIDORA EXEMPLO LTDA" });
    expect(nota.itens).toHaveLength(3);
    expect(nota.itens[0]).toMatchObject({ codigo: "A-100", ean: "7891234567895", multiplicador: 1, custoUnitarioCentavos: 1240 });
    expect(nota.itens[1]).toMatchObject({ codigo: "B-200", ean: null, unidade: "CX", multiplicador: 12, custoUnitarioCentavos: 500 });
    expect(nota.itens[2]).toMatchObject({ descricao: "PORTA COPOS BAMBU & CORTICA", custoUnitarioCentavos: 800 });
  });

  it("recusa NFC-e e outros modelos", () => {
    expect(() => lerNfe(ler("nfce-modelo-65.xml"))).toThrow(/modelo 55/);
  });

  it("recusa DTD e entidade externa sem resolver nada", () => {
    expect(() => lerNfe(ler("nfe-com-entidade.xml"))).toThrow(NfeInvalidaError);
    expect(() => lerNfe(ler("nfe-com-entidade.xml"))).toThrow(/DTD ou entidade/);
  });

  it("recusa arquivo que não é NF-e", () => {
    expect(() => lerNfe("<html><body>oi</body></html>")).toThrow(/não é o XML de uma NF-e/);
    expect(() => lerNfe("")).toThrow(NfeInvalidaError);
  });

  it("descobre a quantidade por embalagem pela unidade tributável ou pela descrição", () => {
    expect(multiplicadorDoItem({ unidade: "CX", quantidade: 3, unidadeTributavel: "UN", quantidadeTributavel: 36, descricao: "X" })).toBe(12);
    expect(multiplicadorDoItem({ unidade: "CX", quantidade: 3, unidadeTributavel: "CX", quantidadeTributavel: 3, descricao: "COPO CX C/24" })).toBe(24);
    expect(multiplicadorDoItem({ unidade: "DZ", quantidade: 1, unidadeTributavel: "DZ", quantidadeTributavel: 1, descricao: "COPO" })).toBe(12);
    expect(multiplicadorDoItem({ unidade: "UN", quantidade: 5, unidadeTributavel: "UN", quantidadeTributavel: 5, descricao: "COPO C/12" })).toBe(1);
  });
});

describe("custo da NF-e com frete, seguro, outras, desconto, IPI e ST (Ciclo 19)", () => {
  it("soma tudo o que a nota cobrou no item e divide pelas unidades", async () => {
    const { lerNfe } = await import("../nfe");
    const nota = lerNfe(ler("nfe-com-ipi-st.xml"));
    const [copo, tampa] = nota.itens;
    expect(copo.composicao).toEqual({
      produtos: 12400,
      frete: 800,
      seguro: 100,
      outras: 50,
      desconto: 400,
      ipi: 620,
      icmsSt: 612,
      total: 12400 + 800 + 100 + 50 - 400 + 620 + 612,
    });
    expect(copo.custoUnitarioCentavos).toBe(Math.round(14182 / 10));
    expect(tampa.multiplicador).toBe(12);
    expect(tampa.composicao).toMatchObject({ produtos: 12000, frete: 720, ipi: 0, icmsSt: 0, total: 12720 });
    expect(tampa.custoUnitarioCentavos).toBe(Math.round(12720 / 24));
  });

  it("nota sem custos extras mantém o custo do produto", async () => {
    const { lerNfe, temCustosAlemDoProduto } = await import("../nfe");
    const [item] = lerNfe(ler("nfe-3-itens.xml")).itens;
    expect(item.custoUnitarioCentavos).toBe(1240);
    expect(temCustosAlemDoProduto(item.composicao)).toBe(false);
  });

  it("a prévia mostra a composição do custo", async () => {
    const { lerNfe } = await import("../nfe");
    const { textoDaComposicao } = await import("../notaDeCompra");
    const [copo] = lerNfe(ler("nfe-com-ipi-st.xml")).itens;
    const texto = textoDaComposicao(copo);
    expect(texto).toContain("de IPI");
    expect(texto).toContain("de ICMS ST");
    expect(texto).toContain("menos");
    expect(texto).not.toMatch(/[—–]/);
  });
});
