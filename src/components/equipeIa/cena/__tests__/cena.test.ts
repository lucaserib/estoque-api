import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ALTURA_CENA, LARGURA_CENA, facesDaCaixa, porcentagemNaCena, projetar } from "../projetar";
import { AMBIENTES_CENA, contraste, corDoTextoSobre, paletaDaCena } from "../paleta";
import { Cena, type AgenteDaCena, type PropsCena } from "../Cena";

function cena(props: PropsCena): string {
  return renderToStaticMarkup(createElement(Cena, props));
}

const AGENTES: AgenteDaCena[] = [
  { id: "kubo", nome: "Kubo", cor: "#5B3DF5", corEscura: "#3F25CC", estado: "LIVRE", detalhe: "Resumo das 8h enviado" },
  { id: "nina", nome: "Nina", cor: "#F06A8A", corEscura: "#C9405F", estado: "TRABALHANDO", detalhe: "12 respondidas" },
  { id: "caio", nome: "Caio", cor: "#2FBF8F", corEscura: "#1F8F6A", estado: "ESPERANDO", detalhe: null },
  { id: "beto", nome: "Beto", cor: "#F5A524", corEscura: "#C77F0A", estado: "LIVRE", detalhe: null },
  { id: "lia", nome: "Lia", cor: "#3E8BFF", corEscura: "#2462C2", estado: "DESLIGADO", detalhe: null },
  { id: "duda", nome: "Duda", cor: "#E5484D", corEscura: "#B42C31", estado: "FORA_DO_PLANO", detalhe: "Plano Escala" },
  { id: "teo", nome: "Téo", cor: "#8E4EC6", corEscura: "#6A2FA0", estado: "FORA_DO_PLANO", detalhe: "Plano Escala" },
];

const LOJA = { nome: "Aurora Casa", logoUrl: null };

describe("projeção isométrica", () => {
  it("a origem cai no canto de trás do piso e cada passo anda meia diagonal", () => {
    expect(projetar(0, 0, 0)).toEqual({ x: 333.6, y: 180 });
    expect(projetar(14, 0, 0)).toEqual({ x: 830.6, y: 467 });
    expect(projetar(0, 9, 0)).toEqual({ x: 14.1, y: 364.5 });
    expect(projetar(0, 0, 1).y).toBe(139);
  });

  it("a caixa tem três faces visíveis e a de cima fica acima das outras", () => {
    const faces = facesDaCaixa({ x: 2, y: 2, z: 0, w: 1, d: 1, h: 1 });
    expect(faces.topo.split(" ")).toHaveLength(4);
    const alturaTopo = Math.min(...faces.topo.split(" ").map((p) => Number(p.split(",")[1])));
    const alturaFrente = Math.min(...faces.direita.split(" ").map((p) => Number(p.split(",")[1])));
    expect(alturaTopo).toBeLessThanOrEqual(alturaFrente);
  });

  it("posição em porcentagem fica dentro da cena", () => {
    const p = porcentagemNaCena(projetar(6, 4, 1));
    expect(p.left).toBeGreaterThan(0);
    expect(p.left).toBeLessThan(100);
    expect(LARGURA_CENA / ALTURA_CENA).toBeCloseTo(845 / 678);
  });
});

describe("paleta e contraste", () => {
  it("texto sobre fundo escuro é branco e sobre fundo claro é escuro", () => {
    expect(corDoTextoSobre("#16132B")).toBe("#FFFFFF");
    expect(corDoTextoSobre("#F4F1FE")).not.toBe("#FFFFFF");
  });

  it("a cor da loja é ajustada até o letreiro ter contraste de 4,5", () => {
    for (const cor of ["#FFD400", "#7FFFD4", "#C8431D", "#0A0A0A", "#FFFFFF"]) {
      const paleta = paletaDaCena("LOJA", cor);
      expect(contraste(paleta.letreiro, paleta.letreiroTexto)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("cor da loja inválida cai no ambiente Dia", () => {
    expect(paletaDaCena("LOJA", "azul").piso).toBe(AMBIENTES_CENA.DIA.piso);
  });
});

describe("escritório da equipe", () => {
  it("mostra os 7 agentes com nome e estado por texto, não só por cor", () => {
    const html = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA });
    for (const rotulo of ["Kubo, livre", "Nina, trabalhando", "Caio, esperando você", "Lia, desligado", "Duda, fora do plano", "Téo, fora do plano"]) expect(html).toContain(rotulo);
    expect(html).toContain("Aurora Casa");
  });

  it("o uniforme é da cor da loja e o crachá leva a logo", () => {
    const html = cena({ agentes: AGENTES, ambiente: "LOJA", corLoja: "#0E7C66", loja: { nome: "Aurora", logoUrl: "https://exemplo.test/logo.png" } });
    expect(html).toContain('data-uniforme="#0E7C66"');
    const pessoas = (html.match(/data-pessoa=/g) ?? []).length;
    expect(pessoas).toBe(7);
    expect((html.match(/https:\/\/exemplo\.test\/logo\.png/g) ?? []).length).toBe(pessoas + 1);
  });

  it("sem logo, letreiro e crachás usam a inicial da loja", () => {
    const html = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: { nome: "Pinho Norte", logoUrl: null } });
    expect(html).toContain(">P<");
    expect(html).toContain('data-uniforme="#5B3DF5"');
  });

  it("só quem está trabalhando anima; parado, desligado e fora do plano ficam quietos", () => {
    const html = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA });
    expect(html.match(/eq-trabalhando/g)?.length).toBe(1);
  });

  it("fora do plano continua na mesa, apagado, para a loja ver a equipe inteira", () => {
    const html = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA });
    expect(html).toContain('data-mesa="duda" data-estado="FORA_DO_PLANO"');
    expect(html).toMatch(/data-pessoa="duda"[^>]*data-estado="FORA_DO_PLANO"[^>]*style="filter:grayscale\(0.45\)/);
  });

  it("a TV mostra as semanas de trabalho, e sem semanas não desenha barras", () => {
    const com = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA, semanas: [0, 30, 60, 45, 80, 120, 90, 150] });
    expect(com.match(/data-barra=/g)?.length).toBe(8);
    expect(cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA }).match(/data-barra=/g)).toBeNull();
  });

  it("sem crédito a luz de pausa acende", () => {
    const html = cena({ agentes: AGENTES, ambiente: "DIA", corLoja: null, loja: LOJA, semCredito: true });
    expect(html).toContain("eq-luz-pausa");
  });
});
