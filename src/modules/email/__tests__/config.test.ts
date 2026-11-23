import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mailtoDescadastro, remetenteEmail } from "../config";

const VARIAVEIS = ["EMAIL_REMETENTE", "EMAIL_RESPONDER_PARA"];
const guardadas: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const nome of VARIAVEIS) {
    guardadas[nome] = process.env[nome];
    delete process.env[nome];
  }
});

afterEach(() => {
  for (const nome of VARIAVEIS) {
    if (guardadas[nome] === undefined) delete process.env[nome];
    else process.env[nome] = guardadas[nome];
  }
});

describe("e-mail da empresa", () => {
  it("sem EMAIL_REMETENTE, o remetente é o contato da empresa no domínio skuboapp.com", () => {
    expect(remetenteEmail()).toBe("Skubo <contato@skuboapp.com>");
    expect(mailtoDescadastro()).toBe("mailto:contato@skuboapp.com?subject=descadastro");
  });

  it("EMAIL_REMETENTE e EMAIL_RESPONDER_PARA continuam mandando quando definidos", () => {
    process.env.EMAIL_REMETENTE = "Skubo <avisos@skuboapp.com>";
    expect(remetenteEmail()).toBe("Skubo <avisos@skuboapp.com>");
    process.env.EMAIL_RESPONDER_PARA = "suporte@skuboapp.com";
    expect(mailtoDescadastro()).toBe("mailto:suporte@skuboapp.com?subject=descadastro");
  });
});
