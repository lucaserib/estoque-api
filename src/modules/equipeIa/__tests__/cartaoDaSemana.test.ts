import { describe, expect, it } from "vitest";
import { textoDoCartao } from "../cartaoDaSemana";
import type { DadosDaReuniao } from "../reuniao";

const reuniao: DadosDaReuniao = {
  semana: "2026-12-07",
  ate: "2026-12-13",
  geradaEm: "2026-12-11T20:00:00.000Z",
  feito: [
    { agente: "nina", nome: "Nina", feitos: 48, aprovadas: 40, minutosPoupados: 160, link: "/equipe-ia/agentes/nina" },
    { agente: "caio", nome: "Caio", feitos: 3, aprovadas: 2, minutosPoupados: 40, link: "/equipe-ia/agentes/caio" },
  ],
  decisoes: { aprovadas: 42, ajustadas: 3, recusadas: 2, juntadas: 0, motivos: ["Prefiro responder eu"], link: "/equipe-ia/aprovacoes" },
  lucro: { semanaCentavos: 182_000, anteriorCentavos: 150_000, faturamentoCentavos: 900_000, link: "/financeiro" },
  falhas: { total: 0, itens: [], link: "/equipe-ia" },
  proximas: [{ texto: "Decidir: Reclamação do pedido 999", link: "/equipe-ia/aprovacoes" }],
};

describe("cartão da semana para compartilhar", () => {
  it("leva a loja, os agentes e o que fizeram, o tempo poupado e o link de indicação", () => {
    const cartao = textoDoCartao(reuniao, "Aurora Casa", "https://www.skuboapp.com/r/AURORA");
    expect(cartao.titulo).toBe("A semana da Aurora Casa");
    expect(cartao.linhas).toEqual(["Nina: 48 trabalhos", "Caio: 3 trabalhos"]);
    expect(cartao.destaque).toBe("3 h 20 min de trabalho poupado");
    expect(cartao.rodape).toContain("skuboapp.com/r/AURORA");
  });

  it("nunca leva faturamento, lucro, custo, motivo de recusa nem dado de comprador", () => {
    const tudo = JSON.stringify(textoDoCartao(reuniao, "Aurora Casa", null));
    expect(tudo).not.toMatch(/R\$|182000|lucro|faturamento|Prefiro responder|pedido 999/i);
  });
});
