import { describe, expect, it } from "vitest";
import { decidirConflito, posicaoDaDuda, posicaoDoTeo } from "../conflitos";

describe("conflito entre Duda e Téo no mesmo anúncio", () => {
  it("cada sugestão tem uma direção e um motivo", () => {
    expect(posicaoDaDuda("TESTAR_ALTA")).toEqual({ direcao: "SEGURAR_VENDA", motivo: "RUPTURA" });
    expect(posicaoDaDuda("SUBIR_ABAIXO_DO_CUSTO")).toEqual({ direcao: "SEGURAR_VENDA", motivo: "MARGEM" });
    expect(posicaoDaDuda("TESTAR_BAIXA")).toEqual({ direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" });
    expect(posicaoDaDuda("PRECO_DE_SAIDA")).toEqual({ direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" });
    expect(posicaoDaDuda("MANTER")).toBeNull();
    expect(posicaoDoTeo("PAUSAR_ATE_REPOR")).toEqual({ direcao: "SEGURAR_VENDA", motivo: "RUPTURA" });
    expect(posicaoDoTeo("TIRAR_DA_CAMPANHA")).toEqual({ direcao: "SEGURAR_VENDA", motivo: "MARGEM" });
    expect(posicaoDoTeo("ANUNCIAR")).toEqual({ direcao: "PUXAR_VENDA", motivo: "CRESCIMENTO" });
    expect(posicaoDoTeo("SEM_DADOS")).toBeNull();
  });

  it("mesma direção não é conflito", () => {
    expect(decidirConflito({ agente: "duda", direcao: "SEGURAR_VENDA", motivo: "RUPTURA" }, { agente: "teo", direcao: "SEGURAR_VENDA", motivo: "MARGEM" })).toBeNull();
  });

  it("ruptura vence crescimento, margem vence crescimento", () => {
    const duda = { agente: "duda" as const, direcao: "PUXAR_VENDA" as const, motivo: "CRESCIMENTO" as const };
    const teo = { agente: "teo" as const, direcao: "SEGURAR_VENDA" as const, motivo: "RUPTURA" as const };
    expect(decidirConflito(duda, teo)).toEqual({ vence: teo, perde: duda });
    const anunciar = { agente: "teo" as const, direcao: "PUXAR_VENDA" as const, motivo: "CRESCIMENTO" as const };
    const subir = { agente: "duda" as const, direcao: "SEGURAR_VENDA" as const, motivo: "MARGEM" as const };
    expect(decidirConflito(anunciar, subir)).toEqual({ vence: subir, perde: anunciar });
  });

  it("empate de motivo: vence quem protege o dinheiro (segurar a venda)", () => {
    const puxar = { agente: "duda" as const, direcao: "PUXAR_VENDA" as const, motivo: "MARGEM" as const };
    const segurar = { agente: "teo" as const, direcao: "SEGURAR_VENDA" as const, motivo: "MARGEM" as const };
    expect(decidirConflito(puxar, segurar)?.vence).toBe(segurar);
  });
});
