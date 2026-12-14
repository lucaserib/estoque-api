import { describe, expect, it } from "vitest";
import { conferirFontes } from "../fontes";

const fatos = [
  { id: "anuncio:estoque", rotulo: "Estoque", valor: "14 unidades", fonte: "ESTOQUE" as const },
  { id: "produto:altura", rotulo: "Altura", valor: "28 cm", fonte: "PRODUTO" as const },
  { id: "politica:TROCA", rotulo: "Troca", valor: "Troca em até 7 dias", fonte: "POLITICA" as const },
];

describe("fonte obrigatória", () => {
  it("número citado com fonte passa", () => {
    expect(conferirFontes("Temos 14 unidades e ela tem 28 cm.", fatos, ["anuncio:estoque", "produto:altura"], "")).toEqual({ ok: true, semFonte: [] });
  });

  it("medida fora dos fatos citados é recusada", () => {
    expect(conferirFontes("Ela tem 30 cm de altura.", fatos, ["produto:altura"], "")).toEqual({ ok: false, semFonte: ["30"] });
  });

  it("número que existe nos fatos mas não foi citado também é recusado", () => {
    expect(conferirFontes("A troca é em até 7 dias.", fatos, [], "")).toEqual({ ok: false, semFonte: ["7"] });
  });

  it("número que o próprio comprador escreveu pode ser repetido", () => {
    expect(conferirFontes("Não serve em 110V, só no que está no anúncio.", fatos, [], "Funciona em 110V?")).toEqual({ ok: true, semFonte: [] });
  });

  it("id citado que não existe não conta como fonte", () => {
    expect(conferirFontes("Temos 14 unidades.", fatos, ["inventado"], "")).toEqual({ ok: false, semFonte: ["14"] });
  });
});
