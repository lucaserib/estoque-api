import { describe, expect, it } from "vitest";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { CORES_DO_SINAL, ESTADOS_NA_CENA, aparenciaNaCena, caminhoDoErro, prazoCurto, rotuloDoAgente } from "../estados";

const TODOS: EstadoAgente[] = ["TRABALHANDO", "ESPERANDO", "LIVRE", "PAUSADO", "ERRO", "DESLIGADO", "FORA_DO_PLANO"];

const base = { id: "nina" as const, nome: "Nina", papel: "Atendimento", detalhe: null, abertas: 0, plano: null, encontraria: null, caminho: null };

describe("tabela de estados da cena", () => {
  it("cobre os 7 estados com pose, sinal, tela e texto", () => {
    expect(Object.keys(ESTADOS_NA_CENA).sort()).toEqual([...TODOS].sort());
    for (const estado of TODOS) expect(ESTADOS_NA_CENA[estado].texto.length).toBeGreaterThan(0);
  });

  it("trabalhando: pose de trabalho, monitor piscando, anel verde e barra de progresso", () => {
    const a = aparenciaNaCena({ ...base, estado: "TRABALHANDO" });
    expect(a).toMatchObject({ pose: "trabalhando", tela: "piscando", anel: CORES_DO_SINAL.verde, progresso: true, animado: true });
  });

  it("esperando: anel e etiqueta âmbar com a contagem de propostas abertas, e pode ir ao balcão", () => {
    const a = aparenciaNaCena({ ...base, estado: "ESPERANDO", abertas: 2 });
    expect(a).toMatchObject({ pose: "parado", anel: CORES_DO_SINAL.ambar, borda: "ambar", contagem: 2, podeIrAoBalcao: true });
  });

  it("quem segue trabalhando com proposta aberta fica com a etiqueta âmbar e não vai ao balcão", () => {
    const a = aparenciaNaCena({ ...base, estado: "TRABALHANDO", abertas: 1 });
    expect(a).toMatchObject({ borda: "ambar", contagem: 1, podeIrAoBalcao: false });
  });

  it("livre respira, pausado fica quieto e diz pausado", () => {
    expect(aparenciaNaCena({ ...base, estado: "LIVRE" })).toMatchObject({ pose: "parado", anel: null, animado: true, extra: null });
    expect(aparenciaNaCena({ ...base, estado: "PAUSADO" })).toMatchObject({ pose: "quieto", animado: false, extra: "pausado" });
  });

  it("erro: cabeça baixa, sinal vermelho e o caminho para resolver", () => {
    const a = aparenciaNaCena({ ...base, estado: "ERRO", caminho: { texto: "Reconectar o Mercado Livre", href: "/integracoes" } });
    expect(a).toMatchObject({ pose: "cabisbaixo", anel: CORES_DO_SINAL.vermelho, borda: "vermelha", extra: "Reconectar o Mercado Livre" });
  });

  it("desligado deixa o lugar vazio e o monitor apagado; fora do plano fica apagado com o plano", () => {
    expect(aparenciaNaCena({ ...base, estado: "DESLIGADO" })).toMatchObject({ pose: "vazio", tela: "apagada", anel: null });
    expect(aparenciaNaCena({ ...base, estado: "FORA_DO_PLANO", plano: "Escala", encontraria: "6 anúncios abaixo do custo" })).toMatchObject({
      pose: "apagado",
      tela: "apagada",
      extra: "no plano Escala",
      segundaLinha: "Encontraria hoje: 6 anúncios abaixo do custo",
    });
  });

  it("sem crédito a cena perde saturação, mas a pose continua vindo do estado real", () => {
    for (const estado of TODOS) {
      const a = aparenciaNaCena({ ...base, estado }, { semCredito: true });
      expect(a.desbotado).toBe(true);
      expect(a.pose).toBe(aparenciaNaCena({ ...base, estado }).pose);
    }
    expect(aparenciaNaCena({ ...base, estado: "LIVRE" }).desbotado).toBe(false);
  });

  it("o selecionado ganha o anel roxo", () => {
    expect(aparenciaNaCena({ ...base, estado: "TRABALHANDO" }, { selecionado: true }).anel).toBe(CORES_DO_SINAL.selecionado);
  });
});

describe("nome acessível do agente", () => {
  it("segue o formato nome, papel, estado: o que faz agora", () => {
    expect(rotuloDoAgente({ ...base, estado: "TRABALHANDO", detalhe: "respondendo 2 perguntas" })).toBe("Nina, atendimento, trabalhando: respondendo 2 perguntas");
    expect(rotuloDoAgente({ ...base, id: "teo", nome: "Téo", papel: "Mercado Ads", estado: "LIVRE" })).toBe("Téo, Mercado Ads, livre");
    expect(rotuloDoAgente({ ...base, estado: "ESPERANDO", abertas: 2 })).toBe("Nina, atendimento, esperando você: 2 propostas abertas");
    expect(rotuloDoAgente({ ...base, estado: "FORA_DO_PLANO", plano: "Escala", encontraria: "3 perguntas sem resposta" })).toBe("Nina, atendimento, fora do plano: no plano Escala, encontraria hoje 3 perguntas sem resposta");
  });
});

describe("caminho para resolver o erro", () => {
  const evento = (agente: string, tipo: string, texto: string, seq: string) => ({ seq, agente, tipo, texto, trabalhoId: null, propostaId: null, dados: null, em: "2026-12-20T10:00:00.000Z" });

  it("acesso recusado pelo Mercado Livre leva a Integrações; outro erro leva à página do agente", () => {
    expect(caminhoDoErro("caio", [evento("caio", "FALHOU", "parou: o Mercado Livre recusou o acesso da conta. Reconecte o Mercado Livre em Integrações.", "9")])).toEqual({ texto: "Reconectar o Mercado Livre", href: "/integracoes" });
    expect(caminhoDoErro("nina", [evento("nina", "FALHOU", "não conseguiu responder.", "4")])).toEqual({ texto: "Ver o erro", href: "/equipe-ia/agentes/nina" });
    expect(caminhoDoErro("nina", [])).toEqual({ texto: "Ver o erro", href: "/equipe-ia/agentes/nina" });
  });

  it("vale a falha mais recente do próprio agente", () => {
    const eventos = [evento("caio", "FALHOU", "Reconecte o Mercado Livre em Integrações.", "3"), evento("caio", "FALHOU", "não abriu o dossiê.", "7"), evento("nina", "FALHOU", "Reconecte o Mercado Livre", "8")];
    expect(caminhoDoErro("caio", eventos).href).toBe("/equipe-ia/agentes/caio");
  });
});

describe("relógio do prazo do Caio", () => {
  const agora = Date.parse("2026-12-20T15:00:00.000Z");
  it("mostra as horas até o prazo mais próximo, em dias depois de 48 h, e nada sem prazo", () => {
    expect(prazoCurto([new Date(agora + 22.5 * 3_600_000).toISOString(), new Date(agora + 30 * 3_600_000).toISOString()], agora)).toBe("23 h");
    expect(prazoCurto([new Date(agora + 72 * 3_600_000).toISOString()], agora)).toBe("3 d");
    expect(prazoCurto([null, new Date(agora - 1000).toISOString()], agora)).toBeNull();
    expect(prazoCurto([], agora)).toBeNull();
  });
});
