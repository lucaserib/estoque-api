import { describe, expect, it } from "vitest";
import { encontrariaHoje, posicaoNoTermometro, pontosDoDia, semanasDeTrabalho, serieDoTempo, textoDoHoje } from "../painel";

const inicioDoDia = new Date("2026-12-09T03:00:00Z");

describe("dados da Sala nova", () => {
  it("pontos do dia: feito pela conclusão, esperando você pelo anel, sem varredura de rotina", () => {
    const pontos = pontosDoDia(
      [
        { agente: "nina", tipo: "responder_pergunta", status: "CONCLUIDO", createdAt: new Date("2026-12-09T13:00:00Z"), concluidoEm: new Date("2026-12-09T13:02:00Z") },
        { agente: "nina", tipo: "responder_pergunta", status: "ESPERANDO_PESSOA", createdAt: new Date("2026-12-09T14:00:00Z"), concluidoEm: null },
        { agente: "nina", tipo: "buscar_perguntas", status: "CONCLUIDO", createdAt: new Date("2026-12-09T14:15:00Z"), concluidoEm: new Date("2026-12-09T14:15:01Z") },
        { agente: "kubo", tipo: "resumo_do_dia", status: "CONCLUIDO", createdAt: new Date("2026-12-09T11:00:00Z"), concluidoEm: new Date("2026-12-09T11:00:05Z") },
      ],
      inicioDoDia
    );
    expect(pontos).toEqual([
      { agente: "kubo", hora: 8, esperando: false },
      { agente: "nina", hora: 10 + 2 / 60, esperando: false },
      { agente: "nina", hora: 11, esperando: true },
    ]);
  });

  it("semanas somam o trabalho poupado e o custo, e escondem o custo de quem não vê custo", () => {
    const resumos = [
      { dia: "2026-12-08", perguntasRespondidas: 10, mensagensRespondidas: 2, ordens: 1, custoMicro: BigInt(150_000_000) },
      { dia: "2026-12-09", perguntasRespondidas: 5, mensagensRespondidas: 0, ordens: 0, custoMicro: BigInt(50_000_000) },
      { dia: "2026-12-01", perguntasRespondidas: 4, mensagensRespondidas: 0, ordens: 0, custoMicro: BigInt(10_000_000) },
    ];
    const minutos = { resposta: 4, mensagem: 5, dossie: 20, ordem: 5 };
    const semanas = semanasDeTrabalho(resumos, minutos, true, new Date("2026-12-09T15:00:00Z"), 2);
    expect(semanas).toEqual([
      { inicio: "2026-11-30", minutosPoupados: 16, custoCentavos: 10 },
      { inicio: "2026-12-07", minutosPoupados: 15 * 4 + 2 * 5 + 1 * 5, custoCentavos: 200 },
    ]);
    expect(semanasDeTrabalho(resumos, minutos, false, new Date("2026-12-09T15:00:00Z"), 2).every((s) => s.custoCentavos === null)).toBe(true);
  });

  it("série do tempo tem os 7 dias, com vazio onde não houve resposta", () => {
    const serie = serieDoTempo([{ dia: "2026-12-09", medianaRespostaSeg: 180 }, { dia: "2026-12-07", medianaRespostaSeg: 600 }], new Date("2026-12-09T15:00:00Z"));
    expect(serie).toHaveLength(7);
    expect(serie.at(-1)).toEqual({ dia: "2026-12-09", medianaMin: 3 });
    expect(serie.at(-3)).toEqual({ dia: "2026-12-07", medianaMin: 10 });
    expect(serie.at(-2)).toEqual({ dia: "2026-12-08", medianaMin: null });
  });

  it("o texto de hoje de cada agente vem dos números do dia", () => {
    expect(textoDoHoje("nina", { perguntasRespondidas: 37, mensagensRespondidas: 2, medianaRespostaSeg: 180, ordens: 0, trabalhos: 40 })).toBe("39 respondidas, mediana de 3 min");
    expect(textoDoHoje("nina", { perguntasRespondidas: 0, mensagensRespondidas: 0, medianaRespostaSeg: null, ordens: 0, trabalhos: 0 })).toBe("Nenhuma pergunta respondida ainda hoje");
    expect(textoDoHoje("kubo", { perguntasRespondidas: 0, mensagensRespondidas: 0, medianaRespostaSeg: null, ordens: 2, trabalhos: 3 })).toBe("2 pedidos atendidos hoje");
  });

  it("o que cada agente que ainda vem encontraria hoje, sem reais para quem não vê custo", () => {
    expect(encontrariaHoje("beto", { quantidade: 2 }, true)).toBe("2 produtos para repor");
    expect(encontrariaHoje("beto", { quantidade: 1 }, true)).toBe("1 produto para repor");
    expect(encontrariaHoje("duda", { quantidade: 6 }, true)).toBe("6 anúncios vendendo abaixo do custo");
    expect(encontrariaHoje("lia", { quantidade: 3 }, true)).toBe("3 anúncios pausados, sem estoque ou sem vínculo");
    expect(encontrariaHoje("caio", { quantidade: 1 }, true)).toBe("1 reclamação aberta");
    expect(encontrariaHoje("teo", { quantidade: 4, centavos: 21400 }, true)).toBe("R$ 214,00 de Ads em anúncios sem lucro nos últimos 30 dias");
    expect(encontrariaHoje("teo", { quantidade: 4, centavos: 21400 }, false)).toBe("4 anúncios com Ads sem lucro nos últimos 30 dias");
    expect(encontrariaHoje("duda", { quantidade: 0 }, true)).toBeNull();
  });

  it("termômetro lê a cor do Mercado Livre e não inventa posição", () => {
    expect(posicaoNoTermometro("5_green")).toBe(5);
    expect(posicaoNoTermometro("4_light_green")).toBe(4);
    expect(posicaoNoTermometro("1_red")).toBe(1);
    expect(posicaoNoTermometro(null)).toBeNull();
    expect(posicaoNoTermometro("newbie")).toBeNull();
  });
});
