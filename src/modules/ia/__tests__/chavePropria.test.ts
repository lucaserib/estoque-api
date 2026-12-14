import { describe, expect, it } from "vitest";
import { conferirFormatoDaChave } from "../chavePropria";

describe("formato da chave própria", () => {
  it("aceita só chave de API do Console", () => {
    expect(conferirFormatoDaChave(`sk-ant-api03-${"a".repeat(80)}`)).toEqual({ ok: true });
  });

  it("recusa token de assinatura ou de login da Claude, explicando a diferença", () => {
    const resultado = conferirFormatoDaChave(`sk-ant-oat01-${"b".repeat(80)}`);
    expect(resultado.ok).toBe(false);
    expect(resultado.ok ? "" : resultado.motivo).toMatch(/assinatura da Claude.*Console/);
  });

  it("recusa vazio, curto, com espaço ou de outro provedor, sem repetir a chave na mensagem", () => {
    for (const chave of ["", "sk-ant-api03-curta", `sk-ant-api03-${"c".repeat(40)} ${"d".repeat(40)}`, `sk-proj-${"e".repeat(80)}`]) {
      const resultado = conferirFormatoDaChave(chave);
      expect(resultado.ok).toBe(false);
      expect(resultado.ok ? "" : resultado.motivo).not.toContain("ccccc");
    }
  });
});
