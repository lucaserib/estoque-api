import { describe, expect, it } from "vitest";
import { equipeIncluida, listaDeNomes } from "../incluido";
import { OFERTA_PADRAO, type OfertaEquipeIa } from "../oferta";

function comIncluido(mudanca: Partial<OfertaEquipeIa["planos"][number]>): Pick<OfertaEquipeIa, "planos"> {
  return { planos: OFERTA_PADRAO.planos.map((p) => (p.incluido ? { ...p, ...mudanca } : p)) };
}

describe("o que vem na assinatura do Skubo", () => {
  it("lê da oferta quem entra e quantos créditos vêm por mês", () => {
    const incluida = equipeIncluida(OFERTA_PADRAO);
    const plano = OFERTA_PADRAO.planos.find((p) => p.incluido)!;
    expect(incluida).not.toBeNull();
    expect(incluida!.plano).toBe(plano.nome);
    expect(incluida!.creditosMes).toBe(plano.creditosMes);
    expect(incluida!.agentes.map((a) => a.nome)).toEqual(["Kubo", "Nina"]);
    expect(incluida!.nomes).toBe("Kubo e Nina");
    expect(incluida!.frase).toBe(`Kubo e Nina incluídos, com ${plano.creditosMes} créditos por mês`);
  });

  it("acompanha a oferta quando o admin troca os agentes e os créditos", () => {
    const incluida = equipeIncluida(comIncluido({ agentes: ["kubo", "nina", "caio"], creditosMes: 1200 }));
    expect(incluida!.nomes).toBe("Kubo, Nina e Caio");
    expect(incluida!.frase).toBe("Kubo, Nina e Caio incluídos, com 1.200 créditos por mês");
    expect(incluida!.foraDoIncluido).toBe(4);
  });

  it("um agente e um crédito ficam no singular", () => {
    const incluida = equipeIncluida(comIncluido({ agentes: ["kubo"], creditosMes: 1 }));
    expect(incluida!.frase).toBe("Kubo incluído, com 1 crédito por mês");
  });

  it("sem plano incluído ativo, ou sem crédito, não há o que anunciar", () => {
    expect(equipeIncluida(comIncluido({ ativo: false }))).toBeNull();
    expect(equipeIncluida(comIncluido({ creditosMes: 0 }))).toBeNull();
    expect(equipeIncluida({ planos: OFERTA_PADRAO.planos.filter((p) => !p.incluido) })).toBeNull();
  });

  it("junta nomes com vírgula e e", () => {
    expect(listaDeNomes([])).toBe("");
    expect(listaDeNomes(["Kubo"])).toBe("Kubo");
    expect(listaDeNomes(["Kubo", "Nina"])).toBe("Kubo e Nina");
    expect(listaDeNomes(["Kubo", "Nina", "Caio"])).toBe("Kubo, Nina e Caio");
  });
});
