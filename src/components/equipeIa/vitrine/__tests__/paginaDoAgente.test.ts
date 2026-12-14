import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OFERTA_PADRAO } from "@/modules/equipeIa/oferta";
import { AGENTES_PUBLICOS, paginaPublicaDoAgente } from "@/modules/equipeIa/vitrine";
import { PaginaPublicaDoAgente } from "../PaginaPublicaDoAgente";

describe("páginas públicas dos agentes", () => {
  it("são seis, uma por especialista", () => {
    expect(AGENTES_PUBLICOS).toEqual(["nina", "caio", "duda", "teo", "lia", "beto"]);
  });

  it("cada página diz o que o agente faz, o que nunca faz, em qual plano vem e leva ao cadastro com a origem", () => {
    const dados = paginaPublicaDoAgente(OFERTA_PADRAO, "caio")!;
    expect(dados).toMatchObject({ nome: "Caio", planoQueInclui: "Profissional" });
    const html = renderToStaticMarkup(createElement(PaginaPublicaDoAgente, { dados, destino: "/register?utm_source=google" }));
    expect(html).toMatch(/nunca: reembolsar/i);
    expect(html).toContain("Profissional");
    expect(html).toContain('href="/register?utm_source=google"');
    expect(html).toContain('href="/planos/equipe-ia"');
    expect(html).not.toMatch(/[—–]/);
  });

  it("agente que não existe não tem página", () => {
    expect(paginaPublicaDoAgente(OFERTA_PADRAO, "kubo")).toBeNull();
    expect(paginaPublicaDoAgente(OFERTA_PADRAO, "zeca")).toBeNull();
  });
});
