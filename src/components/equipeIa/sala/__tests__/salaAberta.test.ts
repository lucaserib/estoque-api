import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AGENTES } from "@/modules/equipeIa/agentes";
import type { AgenteNaSala, EstadoDaSala, PropostaPublica } from "@/modules/equipeIa/sala";
import { CICLO_DE_EXEMPLO } from "@/modules/equipeIa/vitrine";
import { Cena } from "../../cena/Cena";
import { movimentoDoEvento } from "../../cena/movimentos";
import { PainelAgente, linhaDoAgora } from "../../PainelAgente";
import { resumoDaSala, saudacao } from "../../SalaDeComando";
import { eventoDoCiclo } from "../../vitrine/useCicloDaVitrine";
import { abertasPorAgente } from "../usePropostasAbertas";

const nina: AgenteNaSala = {
  id: "nina",
  nome: "Nina",
  papel: "Atendimento",
  faz: AGENTES.nina.faz,
  nunca: AGENTES.nina.nunca,
  cor: AGENTES.nina.cor,
  corEscura: AGENTES.nina.corEscura,
  estado: "TRABALHANDO",
  ligado: true,
  nivel: "SUGERE",
  nivelMaximo: "FAZ_COM_LIMITE",
  ofereceFazComLimite: false,
  hoje: "3 trabalhos concluídos hoje.",
  trabalhoAtual: "Responder pergunta do anúncio",
};

function proposta(id: string, agente: string, titulo: string): PropostaPublica {
  return { id, agente, agenteNome: agente, tipoAcao: "RESPONDER_PERGUNTA", titulo, texto: "Temos sim.", pergunta: null, anuncio: null, limite: null, memoria: [], motivo: "", risco: null, status: "ABERTA", expiraEm: null, criadaEm: "2026-12-20T10:00:00.000Z", decididaEm: null, motivoRecusa: null, podeAprovar: true, semDesfazer: true, antes: null, desfazerAte: null, href: null };
}

const painel = (props: Partial<Parameters<typeof PainelAgente>[0]> = {}) => renderToStaticMarkup(createElement(PainelAgente, { agente: nina, podeConfigurar: false, aoFechar: () => undefined, ...props }));

describe("painel do agente na Sala aberta", () => {
  it("abre com a linha Agora, as propostas abertas só daquele agente e Falar com", () => {
    const html = painel({ propostas: [proposta("p1", "nina", "Tem estoque?"), proposta("p2", "caio", "Reclamação 4182")], aoFalar: () => undefined });
    expect(html).toMatch(/data-agora[\s\S]*Agora:[\s\S]*Responder pergunta do anúncio/);
    expect(html).toContain('data-proposta="p1"');
    expect(html).not.toContain('data-proposta="p2"');
    expect(html).toMatch(/> ?Aprovar<\/button>/);
    expect(html).toContain("Falar com Nina");
    expect(html).not.toContain("Chamar ao balcão");
  });

  it("sem proposta diz que não há nada esperando; com erro mostra o caminho para resolver", () => {
    expect(painel({ propostas: [] })).toContain("Nada de Nina esperando você agora.");
    const html = painel({ agente: { ...nina, estado: "ERRO", trabalhoAtual: null }, propostas: [], caminho: { texto: "Reconectar o Mercado Livre", href: "/integracoes" } });
    expect(html).toContain('href="/integracoes"');
    expect(html).toContain("Reconectar o Mercado Livre");
  });

  it("a linha Agora usa o trabalho atual, o balcão ou o texto do estado", () => {
    expect(linhaDoAgora({ estado: "TRABALHANDO", trabalhoAtual: null }, false)).toBe("trabalhando");
    expect(linhaDoAgora({ estado: "ESPERANDO", trabalhoAtual: null }, true)).toBe("no balcão, esperando você");
    expect(linhaDoAgora({ estado: "PAUSADO", trabalhoAtual: null }, false)).toBe("em pausa");
  });
});

describe("cabeçalho da Sala", () => {
  const estado = (n: number) =>
    ({
      config: { pausada: false, pausadaPeloAdmin: false },
      primeiraVisita: { ninaLigada: true },
      creditos: { saldo: 10 },
      agentes: [nina],
      totalEsperando: n,
    }) as unknown as EstadoDaSala;

  it("cumprimenta pelo primeiro nome e pela hora", () => {
    expect(saudacao(15, "Lucas Ribeiro")).toBe("Boa tarde, Lucas.");
    expect(saudacao(8, null)).toBe("Bom dia.");
    expect(saudacao(22, "Ana")).toBe("Boa noite, Ana.");
  });

  it("o resumo diz quantas decisões esperam e quem está no balcão", () => {
    expect(resumoDaSala(estado(4), ["Caio", "Lia"])).toBe("4 decisões esperam por você. Caio e Lia estão no balcão.");
    expect(resumoDaSala(estado(1), ["Caio"])).toBe("1 decisão espera por você. Caio está no balcão.");
    expect(resumoDaSala(estado(0), [])).toBe("Nina está trabalhando agora. Nenhuma decisão esperando você.");
  });

  it("a contagem de abertas é por agente", () => {
    expect(abertasPorAgente([{ agente: "caio" }, { agente: "caio" }, { agente: "lia" }])).toEqual({ caio: 2, lia: 1 });
  });
});

describe("placa da loja e vitrine", () => {
  const agentes = [{ id: "kubo" as const, nome: "Kubo", papel: "Gerente", cor: "#5B3DF5", corEscura: "#3F25CC", estado: "LIVRE" as const }];

  it("a placa vira botão para Personalizar só quando pode personalizar", () => {
    const base = { agentes, tema: "claro" as const, ambiente: "DIA", corLoja: null, loja: { nome: "Aurora", logoUrl: null } };
    expect(renderToStaticMarkup(createElement(Cena, { ...base, aoPersonalizar: () => undefined }))).toContain('aria-label="Personalizar o escritório: letreiro da loja Aurora"');
    expect(renderToStaticMarkup(createElement(Cena, base))).not.toContain("data-placa-botao");
  });

  it("o ciclo de exemplo usa só eventos que a cena já entende, com visita do Kubo", () => {
    const agora = Date.parse("2026-12-20T15:00:00.000Z");
    const ctx = { agentes: (["kubo", "nina", "caio", "duda", "teo", "lia", "beto"] as const).map((id) => ({ id, estado: "LIVRE" as const })), balcao: [], trabalhosVistos: new Set<string>(), agora };
    const movimentos = CICLO_DE_EXEMPLO.map((_, i) => movimentoDoEvento(eventoDoCiclo(i, agora), ctx));
    expect(movimentos.every(Boolean)).toBe(true);
    expect(movimentos.some((m) => m?.tipo === "visita" && m.agente === "kubo")).toBe(true);
    expect(movimentos.some((m) => m?.tipo === "atividade")).toBe(true);
    expect(eventoDoCiclo(CICLO_DE_EXEMPLO.length, agora).agente).toBe(CICLO_DE_EXEMPLO[0].agente);
  });
});
