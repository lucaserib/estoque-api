import { describe, expect, it } from "vitest";
import { agenteResponsavel } from "../responsavel";

describe("quem cuida de cada item da Central", () => {
  it("cada área tem o agente certo e integração fica com a pessoa", () => {
    expect(agenteResponsavel({ area: "estoque" })).toBe("beto");
    expect(agenteResponsavel({ area: "anuncios" })).toBe("lia");
    expect(agenteResponsavel({ area: "financeiro" })).toBe("duda");
    expect(agenteResponsavel({ area: "cadastro" })).toBe("kubo");
    expect(agenteResponsavel({ area: "integracoes" })).toBeNull();
  });
});
