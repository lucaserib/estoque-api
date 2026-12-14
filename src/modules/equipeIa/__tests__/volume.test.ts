import { describe, expect, it } from "vitest";
import { creditosPrevistosNoMes, mediana, resumirVolumePerguntas } from "../diagnostico/volume";

describe("volume da loja para conferir os créditos", () => {
  it("mediana de lista par, ímpar e vazia", () => {
    expect(mediana([])).toBeNull();
    expect(mediana([5, 1, 3])).toBe(3);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
  });

  it("conta perguntas por dia e por hora no fuso de São Paulo e mede o tempo até a resposta", () => {
    const perguntas = [
      { criadaEm: "2026-12-01T13:00:00.000Z", respondidaEm: "2026-12-01T13:10:00.000Z" },
      { criadaEm: "2026-12-01T13:30:00.000Z", respondidaEm: "2026-12-01T15:30:00.000Z" },
      { criadaEm: "2026-12-02T01:00:00.000Z", respondidaEm: null },
      { criadaEm: "2026-12-03T23:59:00.000Z", respondidaEm: "2026-12-04T00:29:00.000Z" },
    ];
    const volume = resumirVolumePerguntas(perguntas, 10);
    expect(volume.total).toBe(4);
    expect(volume.porDia).toBe(0.4);
    expect(volume.porHora[10]).toBe(2);
    expect(volume.porHora[22]).toBe(1);
    expect(volume.porHora[20]).toBe(1);
    expect(volume.semResposta).toBe(1);
    expect(volume.medianaMinutosAteResposta).toBe(30);
    expect(volume.foraDoHorarioComercial).toBe(2);
  });

  it("créditos previstos no mês seguem a tabela de gasto por trabalho", () => {
    const previsto = creditosPrevistosNoMes(
      { perguntasPorDia: 10, mensagensPorDia: 2, reclamacoesPorMes: 4, ordensPorDia: 1 },
      { resposta: 1, ordem: 5, dossie: 5 }
    );
    expect(previsto).toBe(10 * 30 + 2 * 30 + 4 * 5 + 30 * 5);
  });
});
