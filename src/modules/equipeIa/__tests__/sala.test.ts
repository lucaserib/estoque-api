import { describe, expect, it } from "vitest";
import type { PropostaEquipeIa } from "@prisma/client";
import { propostaPublica } from "../sala";

const BASE: PropostaEquipeIa = {
  id: "p1",
  contaId: "c1",
  trabalhoId: "t1",
  agente: "nina",
  tipoAcao: "RESPONDER_PERGUNTA",
  titulo: "Tem na cor azul?",
  antes: null,
  grupoId: null,
  depois: { texto: "Olá! Temos sim.", pergunta: "Tem na cor azul?", custoUnitario: 1840, limite: 2000 },
  memoria: [
    { rotulo: "Fato usado", valor: "variação Azul" },
    { rotulo: "Margem depois", valor: "19,4%" },
  ],
  motivo: "Ficha do anúncio",
  risco: null,
  referenciaTipo: "PERGUNTA_ML",
  referenciaId: "q1",
  expiraEm: new Date("2026-12-11T12:00:00.000Z"),
  status: "ABERTA",
  decididaPorId: null,
  decididaEm: null,
  motivoRecusa: null,
  valorAjustado: null,
  versaoPrompt: "nina",
  modelo: "claude-haiku-5-5",
  executadaEm: null,
  desfazerAte: null,
  desfeitaEm: null,
  erro: null,
  createdAt: new Date("2026-12-08T12:00:00.000Z"),
  updatedAt: new Date("2026-12-08T12:00:00.000Z"),
};

describe("proposta como a tela recebe", () => {
  it("quem não tem VER_CUSTO não recebe custo nem margem, nem pela memória", () => {
    const publica = propostaPublica(BASE, { nina: "Bia" }, "VENDAS", false);
    expect(JSON.stringify(publica)).not.toMatch(/1840|19,4|Margem/);
    expect(publica.memoria).toEqual([{ rotulo: "Fato usado", valor: "variação Azul" }]);
    expect(publica.agenteNome).toBe("Bia");
  });

  it("VENDAS aprova resposta; LEITURA e ESTOQUE não", () => {
    expect(propostaPublica(BASE, {}, "VENDAS", false).podeAprovar).toBe(true);
    expect(propostaPublica(BASE, {}, "LEITURA", false).podeAprovar).toBe(false);
    expect(propostaPublica(BASE, {}, "ESTOQUE", false).podeAprovar).toBe(false);
  });

  it("resposta avisa que não tem desfazer", () => {
    expect(propostaPublica(BASE, {}, "ADMIN", true).semDesfazer).toBe(true);
  });

  it("o pedido para a pessoa leva o caminho interno do envio, com ou sem VER_CUSTO", () => {
    const pedido: PropostaEquipeIa = { ...BASE, agente: "beto", tipoAcao: "PEDIDO_PARA_PESSOA", depois: { texto: null, href: "/reposicao/envios/e1" } };
    expect(propostaPublica(pedido, {}, "ADMIN", true).href).toBe("/reposicao/envios/e1");
    expect(propostaPublica(pedido, {}, "VENDAS", false).href).toBe("/reposicao/envios/e1");
    expect(propostaPublica(BASE, {}, "ADMIN", true).href).toBeNull();
  });

  it("endereço de fora, com duas barras ou que não é texto nunca vira link", () => {
    for (const href of ["https://fora.example/x", "//fora.example/x", "/\\fora.example/x", "reposicao/envios/e1", "javascript:alert(1)", "", 7, null, { caminho: "/x" }]) {
      expect(propostaPublica({ ...BASE, depois: { texto: null, href } }, {}, "ADMIN", true).href).toBeNull();
    }
  });
});
