import { describe, expect, it, vi } from "vitest";
import type { PedidoChamada, ResultadoChamada } from "../chamada";
import type { ContextoResposta } from "../nina/contexto";
import { gerarRascunhoDaPergunta } from "../nina/rascunho";

function contexto(loja: string, pergunta: string): ContextoResposta {
  return {
    pergunta,
    anuncio: { titulo: `Garrafa ${loja}`, atributos: [{ nome: "Capacidade", valor: "1 litro" }], descricao: "", variacoes: [], garantia: null, estoqueVendavel: 5, frete: { gratis: true, logistica: null }, disponibilidade: null },
    respondidas: [],
    regrasLoja: `Regras da loja ${loja}`,
    aprendizados: [`Aprendizado da loja ${loja}`],
    tom: "ACOLHEDOR",
    limite: 2000,
    fatos: [{ id: "politica:TROCA", rotulo: "Troca e devolução", valor: `Troca em 7 dias (${loja})`, fonte: "POLITICA" }],
  };
}

async function pedidoDe(ctx: ContextoResposta): Promise<PedidoChamada> {
  const chamar = vi.fn(async (pedido: PedidoChamada): Promise<ResultadoChamada> => {
    void pedido;
    return { ok: true, resposta: { content: [], usage: { input_tokens: 1, output_tokens: 1 } } as never, json: { classe: "OUTRO", resposta: "Olá! Cabe 1 litro.", fatosCitados: ["atributo:0"], faltaInformacao: false, precisaPessoa: false, motivo: "" }, modelo: "rapido", custoMicro: 1, degrau: "RAPIDO" };
  });
  await gerarRascunhoDaPergunta({ contexto: ctx, modelos: [], base: { contaId: "c", agente: "nina", trabalhoId: "t", plano: {} as never }, prefixo: "p", podeUsarIa: true, chamar });
  return chamar.mock.calls[0][0];
}

describe("cache da Nina", () => {
  it("o trecho fixo é idêntico entre lojas e o da loja é idêntico entre perguntas da mesma loja", async () => {
    const a1 = await pedidoDe(contexto("A", "Quantos litros cabem?"));
    const a2 = await pedidoDe(contexto("A", "Qual a capacidade dela?"));
    const b1 = await pedidoDe(contexto("B", "Quantos litros cabem?"));
    expect(a1.sistemaFixo).toBe(b1.sistemaFixo);
    expect(a1.sistemaDaLoja).toBe(a2.sistemaDaLoja);
    expect(a1.sistemaDaLoja).not.toBe(b1.sistemaDaLoja);
    expect(a1.sistemaDaLoja).toContain("politica:TROCA");
    expect(a1.sistemaDaLoja).toContain("Aprendizado da loja A");
  });

  it("nada que muda a cada pergunta entra antes do último ponto de cache", async () => {
    const pedido = await pedidoDe(contexto("A", "Quantos litros cabem?"));
    expect(pedido.sistemaDaLoja).not.toContain("Quantos litros");
    expect(`${pedido.sistemaFixo}${pedido.sistemaDaLoja}`).not.toMatch(/\d{4}-\d{2}-\d{2}|\d{2}:\d{2}/);
    expect(JSON.stringify(pedido.mensagens)).toContain("Quantos litros");
    expect(JSON.stringify(pedido.mensagens)).not.toContain("Aprendizado da loja A");
  });
});
