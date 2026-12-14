import { describe, expect, it } from "vitest";
import { limparResumo } from "../rastro";

describe("resumo do passo do rastro", () => {
  it("tira telefone, e-mail, CPF e números longos e corta em 200 caracteres", () => {
    expect(limparResumo("ligar 11 98765-4321 ou a@b.com, cpf 123.456.789-09, pedido 2000012345678")).toBe("ligar [oculto] ou [oculto], cpf [oculto], pedido [oculto]");
    expect(limparResumo("x".repeat(500))).toHaveLength(200);
  });
});
