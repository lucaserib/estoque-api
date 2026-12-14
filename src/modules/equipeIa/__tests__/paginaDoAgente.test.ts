import { describe, expect, it } from "vitest";
import { progressoParaFazer, resultadoDaDecisao, rotinaEmTexto, serieDoMes } from "../paginaDoAgente";

describe("página do agente", () => {
  it("30 dias com o que o agente fez e a parte aprovada sem mudança", () => {
    const serie = serieDoMes(
      "nina",
      [
        { dia: "2026-12-09", trabalhos: 9, perguntasRespondidas: 8, mensagensRespondidas: 2, ordens: 0, aprovadas: 10, aprovadasSemEdicao: 9 },
        { dia: "2026-12-01", trabalhos: 3, perguntasRespondidas: 3, mensagensRespondidas: 0, ordens: 0, aprovadas: 0, aprovadasSemEdicao: 0 },
      ],
      new Date("2026-12-09T15:00:00Z")
    );
    expect(serie).toHaveLength(30);
    expect(serie[0].dia).toBe("2026-11-10");
    expect(serie.at(-1)).toEqual({ dia: "2026-12-09", feitos: 10, semMudanca: 0.9 });
    expect(serie.find((d) => d.dia === "2026-12-01")).toEqual({ dia: "2026-12-01", feitos: 3, semMudanca: null });
    expect(serie.find((d) => d.dia === "2026-12-02")).toEqual({ dia: "2026-12-02", feitos: 0, semMudanca: null });
    expect(serieDoMes("kubo", [{ dia: "2026-12-09", trabalhos: 2, perguntasRespondidas: 0, mensagensRespondidas: 0, ordens: 3, aprovadas: 0, aprovadasSemEdicao: 0 }], new Date("2026-12-09T15:00:00Z")).at(-1)?.feitos).toBe(5);
  });

  it("progresso até o Faz com limite pela regra de 20 aprovadas com 90% sem mudança", () => {
    const base = { nivel: "SUGERE" as const, aprovadosSeguidos: 0, recusadosSeguidos: 0, correcoesDeFato: [] };
    expect(progressoParaFazer({ ...base, aprovadosTotal: 14, aprovadosSemMudanca: 13 })).toBe("Faz com limite libera com 20 aprovadas e 90% sem mudança. Faltam 6 aprovadas.");
    expect(progressoParaFazer({ ...base, aprovadosTotal: 20, aprovadosSemMudanca: 17 })).toBe("Faz com limite libera com 90% das aprovadas sem mudança. Hoje está em 85%.");
    expect(progressoParaFazer({ ...base, aprovadosTotal: 25, aprovadosSemMudanca: 24 })).toBe("Faz com limite está liberado.");
    expect(progressoParaFazer({ ...base, nivel: "FAZ_COM_LIMITE", aprovadosTotal: 25, aprovadosSemMudanca: 24 })).toBeNull();
  });

  it("rotina em texto", () => {
    expect(rotinaEmTexto({ dias: [], horaMin: null, aCadaMin: 15 })).toBe("a cada 15 min");
    expect(rotinaEmTexto({ dias: [0, 1, 2, 3, 4, 5, 6], horaMin: 8 * 60, aCadaMin: null })).toBe("todo dia às 8h");
    expect(rotinaEmTexto({ dias: [1, 2, 3, 4, 5], horaMin: 9 * 60 + 30, aCadaMin: null })).toBe("de segunda a sexta às 9h30");
    expect(rotinaEmTexto({ dias: [1, 3], horaMin: 18 * 60, aCadaMin: null })).toBe("seg e qua às 18h");
  });

  it("resultado de cada decisão, com ajuste pela marca do valor ajustado", () => {
    expect(resultadoDaDecisao({ status: "EXECUTADA", tipoAcao: "RESPONDER_PERGUNTA", valorAjustado: null })).toEqual({ texto: "aprovada sem mudança", tom: "ok" });
    expect(resultadoDaDecisao({ status: "EXECUTADA", tipoAcao: "RESPONDER_PERGUNTA", valorAjustado: { texto: "x" } })).toEqual({ texto: "aprovada com ajuste", tom: "ajuste" });
    expect(resultadoDaDecisao({ status: "SIMULADA", tipoAcao: "RESPONDER_PERGUNTA", valorAjustado: null })).toEqual({ texto: "aprovada sem mudança, sem envio (simulação)", tom: "ok" });
    expect(resultadoDaDecisao({ status: "RECUSADA", tipoAcao: "RESPONDER_PERGUNTA", valorAjustado: null })).toEqual({ texto: "recusada", tom: "recusa" });
    expect(resultadoDaDecisao({ status: "EXPIRADA", tipoAcao: "RESPONDER_PERGUNTA", valorAjustado: null })).toEqual({ texto: "venceu sem decisão", tom: "recusa" });
    expect(resultadoDaDecisao({ status: "APROVADA", tipoAcao: "PEDIDO_PARA_PESSOA", valorAjustado: null })).toEqual({ texto: "feito por você", tom: "ok" });
    expect(resultadoDaDecisao({ status: "RECUSADA", tipoAcao: "PEDIDO_PARA_PESSOA", valorAjustado: null })).toEqual({ texto: "dispensado", tom: "recusa" });
  });
});
