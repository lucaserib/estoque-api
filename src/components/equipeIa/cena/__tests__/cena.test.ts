import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ALTURA_CENA, LARGURA_CENA, facesDaCaixa, porcentagemNaCena, projetar } from "../projetar";
import { AMBIENTES_DA_CENA, CORES_DA_CENA, TOM_MENTA, ambienteDaCena, contraste, corDoTextoSobre, paletaDaCena } from "../paleta";
import { Cena, lugarParado, type AgenteDaCena, type PropsCena } from "../Cena";
import { BALCAO, CASA } from "../planta";

function cena(props: Partial<PropsCena> = {}): string {
  return renderToStaticMarkup(createElement(Cena, { agentes: AGENTES, tema: "claro", ambiente: "DIA", corLoja: null, loja: LOJA, aoEscolher: () => undefined, ...props }));
}

const AGENTES: AgenteDaCena[] = [
  { id: "kubo", nome: "Kubo", papel: "Gerente", cor: "#5B3DF5", corEscura: "#3F25CC", estado: "LIVRE", detalhe: "Resumo das 8h enviado" },
  { id: "nina", nome: "Nina", papel: "Atendimento", cor: "#F06A8A", corEscura: "#C9405F", estado: "TRABALHANDO", detalhe: "12 respondidas" },
  { id: "caio", nome: "Caio", papel: "Reclamações e pedidos", cor: "#2FBF8F", corEscura: "#14936A", estado: "ESPERANDO", detalhe: null },
  { id: "beto", nome: "Beto", papel: "Estoque e compras", cor: "#5A5670", corEscura: "#3B3752", estado: "LIVRE", detalhe: null },
  { id: "lia", nome: "Lia", papel: "Anúncios e catálogo", cor: "#3D8BEB", corEscura: "#1F66BF", estado: "DESLIGADO", detalhe: null },
  { id: "duda", nome: "Duda", papel: "Preço e concorrência", cor: "#F5A524", corEscura: "#C77E0A", estado: "FORA_DO_PLANO", detalhe: "Plano Escala" },
  { id: "teo", nome: "Téo", papel: "Mercado Ads", cor: "#B061D9", corEscura: "#8A3DB3", estado: "FORA_DO_PLANO", detalhe: "Plano Escala" },
];

const LOJA = { nome: "Aurora Casa", logoUrl: null };

function zIndexDe(html: string, atributo: string): number {
  const achado = new RegExp(`${atributo}[^>]*?z-index:(\\d+)`).exec(html);
  if (!achado) throw new Error(`sem z-index para ${atributo}`);
  return Number(achado[1]);
}

describe("projeção isométrica", () => {
  it("usa o viewBox 936 x 674 com origem em (380, 124), passo 29,445 por 17 e altura 34", () => {
    expect([LARGURA_CENA, ALTURA_CENA]).toEqual([936, 674]);
    expect(projetar(0, 0, 0)).toEqual({ x: 380, y: 124 });
    expect(projetar(18, 0, 0)).toEqual({ x: 910, y: 430 });
    expect(projetar(0, 12, 0)).toEqual({ x: 26.7, y: 328 });
    expect(projetar(0, 0, 1).y).toBe(90);
  });

  it("a caixa tem três faces visíveis e a de cima fica acima das outras", () => {
    const faces = facesDaCaixa({ x: 2, y: 2, z: 0, w: 1, d: 1, h: 1 });
    expect(faces.topo.split(" ")).toHaveLength(4);
    const alturaTopo = Math.min(...faces.topo.split(" ").map((p) => Number(p.split(",")[1])));
    const alturaFrente = Math.min(...faces.direita.split(" ").map((p) => Number(p.split(",")[1])));
    expect(alturaTopo).toBeLessThanOrEqual(alturaFrente);
  });

  it("todo ponto do piso cai dentro da cena", () => {
    for (const [x, y] of [[0, 0], [18, 0], [0, 12], [18, 12]] as const) {
      const p = porcentagemNaCena(projetar(x, y, 0));
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.left).toBeLessThanOrEqual(100);
      expect(p.top).toBeGreaterThanOrEqual(0);
      expect(p.top).toBeLessThanOrEqual(100);
    }
  });
});

describe("paleta e contraste", () => {
  it("texto sobre fundo escuro é branco e sobre fundo claro é escuro", () => {
    expect(corDoTextoSobre("#16132B")).toBe("#FFFFFF");
    expect(corDoTextoSobre("#F4F1FE")).not.toBe("#FFFFFF");
  });

  it("a cor da loja é ajustada até o letreiro ter contraste de 4,5", () => {
    for (const tema of ["claro", "escuro"] as const) {
      for (const cor of ["#FFD400", "#7FFFD4", "#C8431D", "#0A0A0A", "#FFFFFF"]) {
        const paleta = paletaDaCena(tema, "LOJA", cor);
        expect(contraste(paleta.letreiro, paleta.letreiroTexto)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("cada ambiente existe nos dois temas e segue o tema, não o ambiente", () => {
    for (const ambiente of AMBIENTES_DA_CENA) {
      const claro = paletaDaCena("claro", ambiente, "#0E7C66");
      const escuro = paletaDaCena("escuro", ambiente, "#0E7C66");
      expect(claro.tema).toBe("claro");
      expect(escuro.tema).toBe("escuro");
      expect(claro.ambiente).toBe(ambiente);
      expect(claro.piso).toBe(CORES_DA_CENA.claro.piso);
      expect(escuro.piso).toBe(CORES_DA_CENA.escuro.piso);
      expect(contraste(claro.piso, "#FFFFFF")).toBeLessThan(1.2);
      expect(contraste(escuro.piso, "#000000")).toBeLessThan(2);
    }
  });

  it("o texto dos quadros tem contraste de 4,5 ou mais sobre o quadro, nos dois temas", () => {
    for (const tema of ["claro", "escuro"] as const) {
      for (const ambiente of AMBIENTES_DA_CENA) {
        const paleta = paletaDaCena(tema, ambiente, "#C8431D");
        expect(contraste(paleta.qtx, paleta.quadro)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(paleta.qmut, paleta.quadro)).toBeGreaterThanOrEqual(4.5);
        expect(contraste(paleta.rotulo, paleta.m2)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("Menta e Cor da loja pintam tapete, zonas e faixa por cima do tema; Padrão não tem faixa", () => {
    expect(paletaDaCena("claro", "DIA", "#0E7C66").faixa).toBeNull();
    expect(paletaDaCena("claro", "MENTA", null).tom).toBe(TOM_MENTA);
    const loja = paletaDaCena("escuro", "LOJA", "#0e7c66");
    expect(loja.tom).toBe("#0E7C66");
    expect(loja.faixa).not.toBeNull();
    expect(loja.tap).not.toBe(CORES_DA_CENA.escuro.tap);
  });

  it("Noite gravado antes é lido como Padrão, e cor da loja inválida também cai no Padrão", () => {
    expect(ambienteDaCena("NOITE")).toBe("DIA");
    expect(paletaDaCena("escuro", "NOITE", null)).toEqual(paletaDaCena("escuro", "DIA", null));
    expect(paletaDaCena("claro", "LOJA", "azul").ambiente).toBe("DIA");
  });
});

describe("escritório em camadas", () => {
  it("o fundo é um SVG e cada peça é um SVG próprio, sem clique, com z-index pela profundidade", () => {
    const html = cena();
    expect(html.match(/data-peca=/g)).toHaveLength(19);
    expect(zIndexDe(html, 'data-peca="mesa-nina"')).toBe(56);
    expect(zIndexDe(html, 'data-peca="mesa-teo"')).toBe(265);
    expect(zIndexDe(html, 'data-peca="balcao"')).toBe(259);
    expect(html).toMatch(/data-peca="balcao"[^>]*class="pointer-events-none absolute inset-0/);
  });

  it("o personagem fica na camada da própria profundidade: na frente da mesa dele, atrás do balcão", () => {
    const html = cena({ lugares: { caio: lugarParado(BALCAO[0]) } });
    expect(zIndexDe(html, 'data-camada="teo"')).toBeGreaterThan(zIndexDe(html, 'data-peca="mesa-teo"'));
    expect(zIndexDe(html, 'data-camada="nina"')).toBeGreaterThan(zIndexDe(html, 'data-peca="mesa-nina"'));
    expect(zIndexDe(html, 'data-camada="caio"')).toBeLessThan(zIndexDe(html, 'data-peca="balcao"'));
    expect(html).toContain(`data-camada="kubo"`);
    expect(CASA.kubo).toEqual([8.7, 6.4]);
  });

  it("nomes ficam numa camada acima de todas e cada agente é um botão com nome acessível", () => {
    const html = cena({ selecionado: "nina" });
    expect(html).toMatch(/z-index:1000/);
    expect(html.match(/<button/g)).toHaveLength(7);
    expect(html).toContain('aria-label="Nina, atendimento, trabalhando: 12 respondidas"');
    expect(html).toMatch(/aria-label="Nina[^"]*" aria-pressed="true"/);
    expect(html).toMatch(/aria-label="Kubo[^"]*" aria-pressed="false"/);
  });

  it("a caminhada mexe só no transform da camada, com a duração do trecho na transição", () => {
    const html = cena({ lugares: { nina: { x: 3.8, y: 3.7, segundos: 0.47, profundidade: 7.5, olhar: "direita", andando: true } } });
    expect(html).toMatch(/data-camada="nina"[^>]*style="transform:translate\(\d+\.\d+%, \d+\.\d+%\);transition-duration:0.47s/);
    expect(html).toMatch(/data-agente="nina" data-pose="andando"/);
    expect(html).toContain("scale(-1 1)");
  });

  it("o uniforme é da cor da loja e o crachá leva a logo; quem está desligado deixa o lugar vazio", () => {
    const html = cena({ ambiente: "LOJA", corLoja: "#0E7C66", loja: { nome: "Aurora", logoUrl: "https://exemplo.test/logo.png" } });
    const uniformes = (html.match(/data-uniforme="#0E7C66"/g) ?? []).length;
    expect(uniformes).toBe(6);
    expect((html.match(/https:\/\/exemplo\.test\/logo\.png/g) ?? []).length).toBe(uniformes + 1);
    expect(html).toMatch(/data-agente="lia" data-pose="vazio"/);
    expect(html).toContain("data-lugar-vazio");
  });

  it("sem logo, placa e crachás usam a inicial da loja", () => {
    const html = cena({ loja: { nome: "Pinho Norte", logoUrl: null } });
    expect(html).toContain(">P<");
    expect(html).toContain('data-uniforme="#5B3DF5"');
    expect(html).toContain("Letreiro da loja Pinho Norte");
  });

  it("cada pose vem do estado: só quem trabalha anima o corpo, fora do plano fica apagado", () => {
    const html = cena();
    expect(html.match(/eq-pose-trabalhando/g)).toHaveLength(1);
    expect(html).toMatch(/data-agente="duda" data-pose="apagado"/);
    expect(html).toMatch(/data-agente="kubo" data-pose="parado"/);
  });

  it("o monitor pisca com trabalho e apaga com o agente desligado", () => {
    const html = cena({ agentes: AGENTES.map((a) => (a.id === "caio" ? { ...a, estado: "DESLIGADO" as const } : a)) });
    expect(html).toMatch(/data-mesa="nina"[\s\S]*?data-monitor="piscando"/);
    expect(html).toMatch(/data-mesa="caio"[\s\S]*?data-monitor="apagada"/);
    expect(html).toMatch(/data-mesa="duda"[\s\S]*?data-monitor="apagada"/);
  });

  it("sem crédito a cena perde saturação", () => {
    expect(cena({ semCredito: true })).toContain("saturate-[.35]");
    expect(cena()).not.toContain("saturate-[.35]");
  });

  it("a etiqueta mostra a forma do estado, o nome, a contagem âmbar e a barra de quem trabalha", () => {
    const html = cena({
      agentes: AGENTES.map((a) =>
        a.id === "caio" ? { ...a, abertas: 2 } : a.id === "duda" ? { ...a, plano: "Escala", encontraria: "6 anúncios abaixo do custo" } : a.id === "beto" ? { ...a, estado: "ERRO" as const, caminho: { texto: "Reconectar o Mercado Livre", href: "/integracoes" } } : a
      ),
    });
    expect(html).toMatch(/data-contagem[^>]*>2</);
    expect(html.match(/eq-progride/g)).toHaveLength(1);
    expect(html).toContain("no plano Escala");
    expect(html).toContain("Encontraria hoje: 6 anúncios abaixo do custo");
    expect(html).toContain("Reconectar o Mercado Livre");
    expect(html).toMatch(/data-agente="beto" data-pose="cabisbaixo"/);
    expect(html).toContain('aria-label="Caio, reclamações e pedidos, esperando você: 2 propostas abertas"');
  });

  it("sem crédito o Kubo mostra o aviso com o botão para os planos, abaixo da cena e sem cobrir nenhum agente", () => {
    const html = cena({ semCredito: true, avisoDoKubo: { texto: "Os créditos da equipe acabaram.", rotulo: "Ver pacotes", href: "/equipe-ia/planos" } });
    expect(html).toMatch(/role="status" data-aviso-do-kubo[\s\S]*Os créditos da equipe acabaram\.[\s\S]*href="\/equipe-ia\/planos"/);
    expect(html.indexOf("data-aviso-do-kubo")).toBeGreaterThan(html.indexOf("data-desbotada"));
    const trecho = html.slice(html.indexOf('class="eq-cena'), html.indexOf("data-aviso-do-kubo"));
    expect((trecho.match(/<div/g) ?? []).length).toBe((trecho.match(/<\/div>/g) ?? []).length);
    expect(html).toMatch(/data-balao="kubo"[\s\S]*?Os créditos acabaram\./);
    expect(cena()).not.toContain("data-aviso-do-kubo");
  });

  it("a cena corta as camadas deslocadas sem virar área rolável", () => {
    expect(cena()).toMatch(/class="eq-cena [^"]*overflow-clip/);
    expect(cena()).not.toMatch(/class="eq-cena [^"]*overflow-(hidden|auto|scroll)/);
  });

  it("tem um resumo em texto para leitor de tela", () => {
    expect(cena()).toContain('<p class="sr-only">Escritório da equipe de IA da loja Aurora Casa: Kubo, livre; Nina, trabalhando;');
  });
});
