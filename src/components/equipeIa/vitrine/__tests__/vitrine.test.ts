import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OFERTA_PADRAO } from "@/modules/equipeIa/oferta";
import { LOJAS_DE_DEMONSTRACAO, montarVitrine } from "@/modules/equipeIa/vitrine";
import { Vitrine } from "../Vitrine";

describe("vitrine pública da Equipe IA", () => {
  it("apresenta os 7 agentes com o que fazem e o que nunca fazem", () => {
    const vitrine = montarVitrine(OFERTA_PADRAO, true);
    expect(vitrine.agentes.map((a) => a.nome)).toEqual(["Kubo", "Nina", "Caio", "Duda", "Téo", "Lia", "Beto"]);
    expect(vitrine.agentes.find((a) => a.id === "caio")?.nunca).toContain("Reembolsar");
    expect(vitrine.agentes.find((a) => a.id === "duda")?.soSugere).toBe(true);
  });

  it("os planos pagos vêm com a equipe de cada um, e o teste diz dias e créditos", () => {
    const vitrine = montarVitrine(OFERTA_PADRAO, true);
    expect(vitrine.planos.map((p) => p.id)).toEqual(["essencial", "profissional", "escala"]);
    expect(vitrine.planos[1].equipe.map((m) => m.nome)).toEqual(["Kubo", "Nina", "Caio", "Lia", "Beto"]);
    expect(vitrine.teste).toEqual({ dias: 7, creditos: 60 });
  });

  it("cada loja de demonstração tem nome, cor válida e logo em SVG", () => {
    expect(LOJAS_DE_DEMONSTRACAO.length).toBeGreaterThanOrEqual(3);
    for (const loja of LOJAS_DE_DEMONSTRACAO) {
      expect(loja.cor).toMatch(/^#[0-9A-F]{6}$/i);
      expect(loja.logoUrl.startsWith("data:image/svg+xml,")).toBe(true);
    }
  });

  it("a página mostra o escritório da loja de demonstração, os agentes, os planos e leva ao cadastro com a origem", () => {
    const pagina = renderToStaticMarkup(createElement(Vitrine, { vitrine: montarVitrine(OFERTA_PADRAO, true), destino: "/register?utm_source=instagram" }));
    expect(pagina).toContain(`Letreiro da loja ${LOJAS_DE_DEMONSTRACAO[0].nome}`);
    for (const nome of ["Kubo", "Nina", "Caio", "Duda", "Téo", "Lia", "Beto"]) expect(pagina).toContain(nome);
    expect(pagina).toContain("Nunca");
    expect(pagina).toContain('href="/register?utm_source=instagram"');
    expect(pagina).toContain("Equipe do plano Profissional");
    expect(pagina).not.toContain("liberada aos poucos");
    expect(pagina).not.toMatch(/[—–]/);
  });

  it("com a Equipe IA ainda fechada para todos, a página avisa que a liberação é aos poucos", () => {
    const pagina = renderToStaticMarkup(createElement(Vitrine, { vitrine: montarVitrine(OFERTA_PADRAO, false), destino: "/register" }));
    expect(pagina).toContain("liberada aos poucos");
  });
});
