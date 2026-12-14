import { describe, expect, it } from "vitest";
import { decidirRotina, fimDoSilencio, proximoSlot } from "../agenda";

const TODO_DIA = [0, 1, 2, 3, 4, 5, 6];

describe("agenda das rotinas (horário de São Paulo)", () => {
  it("a rotina das 8h cai às 8h do mesmo dia ou do dia seguinte", () => {
    expect(proximoSlot({ dias: TODO_DIA, horaMin: 480 }, new Date("2026-12-09T10:00:00Z")).toISOString()).toBe("2026-12-09T11:00:00.000Z");
    expect(proximoSlot({ dias: TODO_DIA, horaMin: 480 }, new Date("2026-12-09T11:00:00Z")).toISOString()).toBe("2026-12-10T11:00:00.000Z");
  });

  it("a rotina de segunda às 7h, vista numa quarta, cai na segunda seguinte", () => {
    expect(proximoSlot({ dias: [1], horaMin: 420 }, new Date("2026-12-09T15:00:00Z")).toISOString()).toBe("2026-12-14T10:00:00.000Z");
  });

  it("a rotina de 15 em 15 minutos cai no próximo quarto de hora", () => {
    expect(proximoSlot({ aCadaMin: 15 }, new Date("2026-12-09T10:07:00Z")).toISOString()).toBe("2026-12-09T10:15:00.000Z");
    expect(proximoSlot({ aCadaMin: 15 }, new Date("2026-12-09T10:15:00Z")).toISOString()).toBe("2026-12-09T10:30:00.000Z");
  });

  it("o fim do silêncio que passa da meia-noite é na manhã seguinte", () => {
    const silencio = { silencioInicioMin: 22 * 60, silencioFimMin: 7 * 60 };
    expect(fimDoSilencio(silencio, new Date("2026-12-10T02:00:00Z"))?.toISOString()).toBe("2026-12-10T10:00:00.000Z");
    expect(fimDoSilencio(silencio, new Date("2026-12-10T15:00:00Z"))).toBeNull();
    expect(fimDoSilencio({ silencioInicioMin: null, silencioFimMin: null }, new Date("2026-12-10T02:00:00Z"))).toBeNull();
  });

  it("o silêncio adia a rotina normal e não adia a urgente", () => {
    const silencio = { silencioInicioMin: 22 * 60, silencioFimMin: 7 * 60 };
    const agora = new Date("2026-12-10T02:00:00Z");
    expect(decidirRotina({ urgente: false }, agora, silencio)).toEqual({ acao: "ADIAR", ate: new Date("2026-12-10T10:00:00Z") });
    expect(decidirRotina({ urgente: true }, agora, silencio)).toEqual({ acao: "ENFILEIRAR" });
    expect(decidirRotina({ urgente: false }, new Date("2026-12-10T15:00:00Z"), silencio)).toEqual({ acao: "ENFILEIRAR" });
  });
});
