import { describe, expect, it } from "vitest";
import type { AnuncioNoMl } from "../../clienteMl";
import { descricaoPorFatos, problemasDaFicha } from "../analise";

const anuncio = (parcial: Partial<AnuncioNoMl> = {}): AnuncioNoMl => ({
  itemId: "MLB1",
  titulo: "Garrafa térmica inox 1 litro com tampa",
  atributos: [
    { nome: "Marca", valor: "Aurora" },
    { nome: "Capacidade", valor: "1 L" },
    { nome: "Material", valor: "Aço inox" },
  ],
  descricao: "",
  variacoes: [],
  garantia: "Garantia do vendedor: 90 dias",
  estoqueVendavel: 12,
  frete: { gratis: true, logistica: "Full" },
  disponibilidade: null,
  status: "active",
  fotos: 5,
  ...parcial,
});

describe("o que a Lia encontra na ficha", () => {
  it("descrição curta, poucas fotos e título curto, cada um por código", () => {
    expect(problemasDaFicha(anuncio())).toEqual({ descricaoCurta: true, poucasFotos: false, tituloCurto: false });
    expect(problemasDaFicha(anuncio({ descricao: "x".repeat(400), fotos: 2, titulo: "Garrafa" }))).toEqual({ descricaoCurta: false, poucasFotos: true, tituloCurto: true });
  });

  it("a descrição nova só reorganiza fatos: ficha técnica, garantia, respostas aprovadas e o aviso pedido", () => {
    const texto = descricaoPorFatos(anuncio(), [{ pergunta: "Mantém quente por quanto tempo?", resposta: "Mantém quente por até 12 horas." }], "Confira a voltagem antes de comprar.");
    expect(texto).toContain("Marca: Aurora");
    expect(texto).toContain("Capacidade: 1 L");
    expect(texto).toContain("Garantia do vendedor: 90 dias");
    expect(texto).toContain("Mantém quente por quanto tempo?");
    expect(texto).toContain("Confira a voltagem antes de comprar.");
    expect(texto).not.toMatch(/[—–]/);
    expect(texto.length).toBeLessThanOrEqual(5000);
  });

  it("com descrição existente, o aviso entra no começo e o resto fica como estava", () => {
    const atual = "Garrafa térmica de aço inox com tampa rosqueável. Ideal para café e chá.";
    const texto = descricaoPorFatos(anuncio({ descricao: atual }), [], "Não vai ao micro-ondas.");
    expect(texto.startsWith("Não vai ao micro-ondas.")).toBe(true);
    expect(texto).toContain(atual);
  });

  it("sem fatos novos e sem aviso, não há o que propor", () => {
    expect(descricaoPorFatos(anuncio({ atributos: [], garantia: null, descricao: "" }), [], null)).toBe("");
  });
});
