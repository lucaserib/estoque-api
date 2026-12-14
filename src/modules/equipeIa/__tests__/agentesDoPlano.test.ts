import { describe, expect, it } from "vitest";
import { agentesDoPlanoId, equipeDoPlano, planoQueInclui } from "../agentesDoPlano";
import { OFERTA_PADRAO } from "../oferta";

describe("agentes de cada plano", () => {
  it("Degustação e Essencial têm Kubo e Nina; Profissional soma Caio, Beto e Lia; Escala tem todos", () => {
    expect(agentesDoPlanoId(OFERTA_PADRAO, "degustacao")).toEqual(["kubo", "nina"]);
    expect(agentesDoPlanoId(OFERTA_PADRAO, "essencial")).toEqual(["kubo", "nina"]);
    expect(agentesDoPlanoId(OFERTA_PADRAO, "profissional")).toEqual(["kubo", "nina", "caio", "lia", "beto"]);
    expect(agentesDoPlanoId(OFERTA_PADRAO, "escala")).toEqual(["kubo", "nina", "caio", "duda", "teo", "lia", "beto"]);
  });

  it("o teste grátis mostra a equipe inteira, e sem plano não há agente", () => {
    expect(agentesDoPlanoId(OFERTA_PADRAO, "teste")).toHaveLength(7);
    expect(agentesDoPlanoId(OFERTA_PADRAO, "nenhum")).toEqual([]);
  });

  it("a configuração comercial pode mudar quem vem no plano, e o Kubo vem sempre", () => {
    const oferta = { ...OFERTA_PADRAO, planos: OFERTA_PADRAO.planos.map((p) => (p.id === "essencial" ? { ...p, agentes: ["nina" as const, "beto" as const] } : p)) };
    expect(agentesDoPlanoId(oferta, "essencial")).toEqual(["kubo", "nina", "beto"]);
  });

  it("a página de planos recebe nome, papel e cor de quem vem em cada plano", () => {
    const equipe = equipeDoPlano(OFERTA_PADRAO, "profissional");
    expect(equipe.map((m) => m.nome)).toEqual(["Kubo", "Nina", "Caio", "Lia", "Beto"]);
    expect(equipe[2]).toEqual({ id: "caio", nome: "Caio", papel: "Reclamações e pedidos", cor: "#2FBF8F" });
  });

  it("diz o primeiro plano à venda que traz o agente", () => {
    expect(planoQueInclui(OFERTA_PADRAO, "caio")).toBe("Profissional");
    expect(planoQueInclui(OFERTA_PADRAO, "duda")).toBe("Escala");
    expect(planoQueInclui(OFERTA_PADRAO, "nina")).toBe("Degustação");
    const semEscala = { ...OFERTA_PADRAO, planos: OFERTA_PADRAO.planos.map((p) => (p.id === "escala" ? { ...p, ativo: false } : p)) };
    expect(planoQueInclui(semEscala, "duda")).toBeNull();
  });
});
