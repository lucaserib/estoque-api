import { describe, expect, it } from "vitest";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import type { EventoPublico } from "@/modules/equipeIa/eventos";
import type { EstadoAgente } from "@/modules/equipeIa/sala";
import { ATIVIDADE, BALCAO, CASA, SAIDA, VISITA } from "../planta";
import { FILA_MAXIMA, balcaoDesejado, filaDeMovimentos, movimentoDoEvento, passosDoMovimento, posicoesDePartida, textoDoBalao, type ContextoDoMovimento, type PropostaNoBalcao } from "../movimentos";

const AGORA = Date.parse("2026-12-20T15:00:00.000Z");

function agentes(estados: Partial<Record<IdAgente, EstadoAgente>> = {}) {
  const base: Record<IdAgente, EstadoAgente> = { kubo: "LIVRE", nina: "LIVRE", caio: "LIVRE", duda: "LIVRE", teo: "LIVRE", lia: "LIVRE", beto: "LIVRE", ...estados };
  return (Object.keys(base) as IdAgente[]).map((id) => ({ id, estado: base[id] }));
}

function proposta(agente: IdAgente, titulo: string, horas: number | null): PropostaNoBalcao {
  return { agente, titulo, expiraEm: horas === null ? null : new Date(AGORA + horas * 3_600_000).toISOString() };
}

let seq = 100;
function evento(agente: string, tipo: string, texto: string, extra: Partial<EventoPublico> = {}): EventoPublico {
  seq += 1;
  return { seq: String(seq), agente, tipo, texto, trabalhoId: null, propostaId: null, dados: null, em: new Date(AGORA - 10_000).toISOString(), ...extra };
}

function contexto(parcial: Partial<ContextoDoMovimento> = {}): ContextoDoMovimento {
  return { agentes: agentes(), balcao: [], trabalhosVistos: new Set(), agora: AGORA, ...parcial };
}

describe("quem fica no balcão ao carregar", () => {
  it("sem ninguém esperando, todo mundo fica na mesa e não há balão fixo", () => {
    const partida = posicoesDePartida(agentes(), []);
    expect(partida.balcao).toEqual([]);
    expect(partida.lugares.nina).toEqual(CASA.nina);
    expect(partida.balaoFixo).toBeNull();
  });

  it("com um esperando, ele vai ao primeiro lugar do balcão e mostra o título da proposta", () => {
    const partida = posicoesDePartida(agentes({ caio: "ESPERANDO" }), [proposta("caio", "Responder a reclamação de atraso", 20)]);
    expect(partida.balcao).toEqual(["caio"]);
    expect(partida.lugares.caio).toEqual(BALCAO[0]);
    expect(partida.balaoFixo).toEqual({ agente: "caio", texto: "Responder a reclamação de atraso" });
  });

  it("com três, a ordem é o prazo mais próximo, e sem prazo vai para o fim", () => {
    const esperando = [proposta("lia", "Descrição nova", null), proposta("duda", "Baixar o organizador", 9), proposta("caio", "Reclamação 4182", 2)];
    const partida = posicoesDePartida(agentes({ caio: "ESPERANDO", lia: "ESPERANDO", duda: "ESPERANDO" }), esperando);
    expect(partida.balcao).toEqual(["caio", "duda", "lia"]);
    expect([partida.lugares.caio, partida.lugares.duda, partida.lugares.lia]).toEqual([BALCAO[0], BALCAO[1], BALCAO[2]]);
  });

  it("com cinco esperando, só três cabem; os outros ficam na mesa", () => {
    const esperando = [proposta("nina", "a", 5), proposta("caio", "b", 1), proposta("duda", "c", 4), proposta("lia", "d", 2), proposta("beto", "e", 3)];
    const lista = agentes({ nina: "ESPERANDO", caio: "ESPERANDO", duda: "ESPERANDO", lia: "ESPERANDO", beto: "ESPERANDO" });
    expect(balcaoDesejado(lista, esperando)).toEqual(["caio", "lia", "beto"]);
    const partida = posicoesDePartida(lista, esperando);
    expect(partida.lugares.duda).toEqual(CASA.duda);
    expect(partida.lugares.nina).toEqual(CASA.nina);
  });

  it("quem tem proposta aberta mas segue trabalhando fica na mesa; duas propostas do mesmo agente ocupam um lugar só", () => {
    const esperando = [proposta("nina", "Tem estoque?", 1), proposta("caio", "Reclamação", 2), proposta("caio", "Outra reclamação", 3)];
    expect(balcaoDesejado(agentes({ nina: "TRABALHANDO", caio: "ESPERANDO" }), esperando)).toEqual(["caio"]);
  });

  it("agente desligado ou fora do plano nunca vai ao balcão", () => {
    const esperando = [proposta("duda", "a", 1), proposta("lia", "b", 2)];
    expect(balcaoDesejado(agentes({ duda: "FORA_DO_PLANO", lia: "DESLIGADO" }), esperando)).toEqual([]);
  });
});

describe("evento vira movimento", () => {
  it("TRABALHANDO leva ao canto de atividade uma vez por trabalho", () => {
    const primeiro = evento("nina", "TRABALHANDO", "está lendo a pergunta: cabe no porta-copo?", { trabalhoId: "t1" });
    const fila = filaDeMovimentos([primeiro], contexto());
    expect(fila.movimentos).toEqual([{ tipo: "atividade", agente: "nina", texto: "Está lendo a pergunta: cabe no porta-copo?", seq: primeiro.seq }]);
    const repetido = filaDeMovimentos([evento("nina", "TRABALHANDO", "ainda lendo", { trabalhoId: "t1" })], contexto({ trabalhosVistos: fila.trabalhosVistos }));
    expect(repetido.movimentos).toEqual([]);
  });

  it("o Kubo trabalhando só fala, porque não tem canto de atividade", () => {
    expect(movimentoDoEvento(evento("kubo", "TRABALHANDO", "montando o resumo", { trabalhoId: "k1" }), contexto())).toMatchObject({ tipo: "fala", agente: "kubo" });
  });

  it("TRABALHO_CRIADO com quem pediu em dados vira visita; sem a origem, ninguém anda", () => {
    expect(movimentoDoEvento(evento("duda", "TRABALHO_CRIADO", "recebeu do Kubo: conferir o organizador", { dados: { de: "kubo" } }), contexto())).toMatchObject({ tipo: "visita", agente: "kubo", para: "duda" });
    expect(movimentoDoEvento(evento("duda", "TRABALHO_CRIADO", "recebeu do Kubo: conferir o organizador"), contexto())).toMatchObject({ tipo: "fala", agente: "duda" });
    expect(movimentoDoEvento(evento("duda", "TRABALHO_CRIADO", "recebeu", { dados: { de: "alguem" } }), contexto())).toMatchObject({ tipo: "fala" });
  });

  it("PROPOSTA e ESPERANDO_PESSOA levam ao balcão só se a regra der lugar", () => {
    const ctx = contexto({ agentes: agentes({ lia: "ESPERANDO" }), esperando: [proposta("lia", "Descrição nova", 4)] });
    expect(movimentoDoEvento(evento("lia", "PROPOSTA", "deixou uma descrição para aprovar"), ctx)).toMatchObject({ tipo: "balcao", agente: "lia" });
    expect(movimentoDoEvento(evento("nina", "ESPERANDO_PESSOA", "deixou um pedido para você"), ctx)).toBeNull();
  });

  it("EXECUTADO sai do balcão para a saída; SIMULADO faz o mesmo com o selo e o texto do evento", () => {
    const ctx = contexto({ balcao: ["caio"] });
    expect(movimentoDoEvento(evento("caio", "EXECUTADO", "respondeu na reclamação: atraso 4182"), ctx)).toEqual({ tipo: "saida", agente: "caio", texto: "Respondeu na reclamação: atraso 4182", simulacao: false, doBalcao: true, seq: String(seq) });
    const simulado = evento("nina", "SIMULADO", "deixou a resposta pronta, sem enviar (a escrita no Mercado Livre está desligada): Tem estoque?");
    const movimento = movimentoDoEvento(simulado, ctx);
    expect(movimento).toMatchObject({ tipo: "saida", simulacao: true, doBalcao: false });
    expect(movimento && "texto" in movimento ? movimento.texto : "").toBe(textoDoBalao(simulado.texto));
    expect(movimento && "texto" in movimento ? movimento.texto : "").not.toMatch(/publicad|publicou/i);
  });

  it("RECUSADO e EXPIROU voltam do balcão para a mesa; DESFEITO vai à saída e volta", () => {
    expect(movimentoDoEvento(evento("lia", "RECUSADO", "anotou a recusa"), contexto({ balcao: ["lia"] }))).toMatchObject({ tipo: "volta", agente: "lia" });
    expect(movimentoDoEvento(evento("nina", "EXPIROU", "deixou de lado"), contexto())).toMatchObject({ tipo: "volta", agente: "nina" });
    expect(movimentoDoEvento(evento("lia", "DESFEITO", "voltou a descrição de antes"), contexto())).toMatchObject({ tipo: "saida", simulacao: false });
  });

  it("PRONTO e RESUMO só falam; FALHOU, NIVEL, CONFIGURACAO e SEM_CREDITO não fazem nada", () => {
    expect(movimentoDoEvento(evento("kubo", "PRONTO", "respondeu seu pedido."), contexto())).toMatchObject({ tipo: "fala" });
    expect(movimentoDoEvento(evento("beto", "RESUMO", "abriu uma tarefa"), contexto())).toMatchObject({ tipo: "fala" });
    for (const tipo of ["FALHOU", "NIVEL", "CONFIGURACAO", "SEM_CREDITO"]) expect(movimentoDoEvento(evento("nina", tipo, "x"), contexto())).toBeNull();
  });

  it("evento com mais de 2 minutos é descartado", () => {
    const velho = evento("nina", "RESUMO", "respondeu 3 perguntas", { em: new Date(AGORA - 121_000).toISOString() });
    expect(movimentoDoEvento(velho, contexto())).toBeNull();
    expect(movimentoDoEvento({ ...velho, em: new Date(AGORA - 119_000).toISOString() }, contexto())).not.toBeNull();
  });

  it("agente desligado ou fora do plano não anda nem fala, nem como quem pede", () => {
    const ctx = contexto({ agentes: agentes({ duda: "FORA_DO_PLANO", lia: "DESLIGADO", kubo: "FORA_DO_PLANO" }) });
    expect(movimentoDoEvento(evento("duda", "TRABALHANDO", "lendo preços", { trabalhoId: "d1" }), ctx)).toBeNull();
    expect(movimentoDoEvento(evento("lia", "EXECUTADO", "publicou"), ctx)).toBeNull();
    expect(movimentoDoEvento(evento("nina", "TRABALHO_CRIADO", "recebeu", { dados: { de: "kubo" } }), ctx)).toMatchObject({ tipo: "fala", agente: "nina" });
  });

  it("a fila guarda no máximo 6, um por agente, ficando com o mais novo", () => {
    const eventos = [
      evento("nina", "RESUMO", "primeiro da nina"),
      evento("caio", "RESUMO", "caio"),
      evento("duda", "RESUMO", "duda"),
      evento("teo", "RESUMO", "teo"),
      evento("lia", "RESUMO", "lia"),
      evento("beto", "RESUMO", "beto"),
      evento("kubo", "RESUMO", "kubo"),
      evento("nina", "RESUMO", "último da nina"),
    ];
    const { movimentos } = filaDeMovimentos(eventos, contexto());
    expect(movimentos).toHaveLength(FILA_MAXIMA);
    expect(FILA_MAXIMA).toBe(6);
    expect(new Set(movimentos.map((m) => m.agente)).size).toBe(6);
    expect(movimentos.find((m) => m.agente === "nina")).toMatchObject({ texto: "Último da nina" });
    expect(movimentos.some((m) => m.agente === "caio")).toBe(false);
  });

  it("o balão corta o texto em 80 caracteres", () => {
    const longo = "respondeu ".concat("a".repeat(120));
    expect(textoDoBalao(longo)).toHaveLength(80);
    expect(textoDoBalao(longo).endsWith("…")).toBe(true);
    expect(textoDoBalao("respondeu.")).toBe("Respondeu.");
  });
});

describe("passos de cada movimento", () => {
  it("atividade: ida em L, balão, espera e volta em L", () => {
    const passos = passosDoMovimento({ tipo: "atividade", agente: "beto", texto: "Contando", seq: "1" });
    expect(passos.map((p) => p.tipo)).toEqual(["andar", "falar", "esperar", "andar"]);
    expect(passos[0]).toMatchObject({ destino: ATIVIDADE.beto, modo: "y" });
    expect(passos[3]).toMatchObject({ destino: CASA.beto, modo: "x" });
  });

  it("saída: deixa o balcão, vai à saída, fala, mostra o selo se for simulação e volta para a mesa", () => {
    const passos = passosDoMovimento({ tipo: "saida", agente: "caio", texto: "Simulou", simulacao: true, doBalcao: true, seq: "2" });
    expect(passos.map((p) => p.tipo)).toEqual(["sair-do-balcao", "andar", "selo", "falar", "esperar", "andar"]);
    expect(passos[1]).toMatchObject({ destino: SAIDA });
    expect(passos.at(-1)).toMatchObject({ destino: CASA.caio });
    expect(passosDoMovimento({ tipo: "saida", agente: "caio", texto: "x", simulacao: false, doBalcao: false, seq: "3" }).map((p) => p.tipo)).toEqual(["andar", "falar", "esperar", "andar"]);
  });

  it("visita: quem pede vai até quem recebe, fala e volta", () => {
    const passos = passosDoMovimento({ tipo: "visita", agente: "kubo", para: "beto", texto: "Beto, confere o estoque?", seq: "4" });
    expect(passos.map((p) => p.tipo)).toEqual(["andar", "falar", "esperar", "andar"]);
    expect(passos[0]).toMatchObject({ destino: VISITA.beto });
    expect(passos.at(-1)).toMatchObject({ destino: CASA.kubo });
  });

  it("volta e balcão", () => {
    expect(passosDoMovimento({ tipo: "volta", agente: "lia", texto: "Anotado", seq: "5" }).map((p) => p.tipo)).toEqual(["sair-do-balcao", "falar", "andar"]);
    expect(passosDoMovimento({ tipo: "balcao", agente: "lia", seq: "6" }).map((p) => p.tipo)).toEqual(["entrar-no-balcao"]);
    expect(passosDoMovimento({ tipo: "fala", agente: "kubo", texto: "Pronto", seq: "7" }).map((p) => p.tipo)).toEqual(["falar"]);
  });
});
