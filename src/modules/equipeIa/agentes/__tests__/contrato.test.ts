import { describe, expect, it } from "vitest";
import { AGENTES_DISPONIVEIS } from "../../agentes";
import { TIPOS_PEDIDO, TIPOS_SINAL } from "../../quadro/catalogo";
import { implementacaoDe, processadoresDaEquipe } from "../registro";

describe("contrato dos agentes", () => {
  it("todo agente disponível implementa o contrato inteiro", () => {
    for (const id of AGENTES_DISPONIVEIS) {
      const agente = implementacaoDe(id);
      expect(agente, id).toBeDefined();
      if (!agente) continue;
      expect(agente.id).toBe(id);
      expect(Object.keys(agente.trabalhos).length, id).toBeGreaterThan(0);
      expect(typeof agente.aoSinal, id).toBe("function");
      expect(typeof agente.aoPedido, id).toBe("function");
      expect(agente.nunca.length, id).toBeGreaterThan(0);
      expect(agente.metricaDeLucro.nome.length, id).toBeGreaterThan(0);
      expect(agente.limitesPadrao, id).toBeTypeOf("object");
      for (const gatilho of agente.gatilhos) expect(TIPOS_SINAL as readonly string[]).toContain(gatilho);
      for (const pedido of agente.pedidosQueAceita) expect(TIPOS_PEDIDO as readonly string[]).toContain(pedido);
      for (const rotina of agente.rotinas) expect(Object.keys(agente.trabalhos), `${id}:${rotina.chave}`).toContain(rotina.tipo);
    }
  });

  it("cada tipo de trabalho tem um dono só e os da Entrega A continuam com processador", () => {
    const donos = new Map<string, string>();
    for (const id of AGENTES_DISPONIVEIS) {
      for (const tipo of Object.keys(implementacaoDe(id)?.trabalhos ?? {})) {
        expect(donos.has(tipo), tipo).toBe(false);
        donos.set(tipo, id);
      }
    }
    expect(Object.keys(processadoresDaEquipe()).sort()).toEqual(expect.arrayContaining(["buscar_perguntas", "responder_mensagem", "responder_pergunta", "resumo_do_dia"]));
  });

  it("as rotinas padrão da seção 1 existem com o horário certo", () => {
    const resumo = implementacaoDe("kubo")?.rotinas.find((r) => r.tipo === "resumo_do_dia");
    expect(resumo?.quando).toEqual({ dias: [0, 1, 2, 3, 4, 5, 6], horaMin: 8 * 60 });
    expect(resumo?.faixa).toBe("NORMAL");
    const varredura = implementacaoDe("nina")?.rotinas.find((r) => r.tipo === "buscar_perguntas");
    expect(varredura?.quando).toEqual({ aCadaMin: 15 });
    expect(varredura?.faixa).toBe("URGENTE");
  });
});
