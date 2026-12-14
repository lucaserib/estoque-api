import { afterEach, describe, expect, it } from "vitest";
import {
  MICRO_POR_CENTAVO,
  custoEmMicroCentavos,
  custoMaximoEmMicroCentavos,
  estimarTokensDeEntrada,
  microParaCentavos,
  tabelaDoAmbiente,
  validarTabelaPrecos,
  type TabelaPrecos,
} from "../precos";

const TABELA: TabelaPrecos = {
  versao: 1,
  cotacaoDolar: 5.5,
  transcricaoDolarPorMinuto: 0.006,
  modelos: {
    "claude-haiku-5-5": {
      entrada: 0.1,
      saida: 0.5,
      cacheLeitura: 0.01,
      cacheEscrita: 0.125,
      longo: { acimaDeTokens: 100_000, entrada: 0.5, saida: 2.5, cacheLeitura: 0.05, cacheEscrita: 0.625 },
    },
    "claude-sonnet-5-5": { entrada: 2, saida: 10, cacheLeitura: 0.1, cacheEscrita: 2.5 },
  },
};

describe("preços dos modelos em micro centavos", () => {
  const ambienteOriginal = { ...process.env };
  afterEach(() => {
    process.env = { ...ambienteOriginal };
  });

  it("uma resposta no Haiku custa fração de centavo e mil delas somam R$ 4,00 sem arredondar cada uma", () => {
    const uso = { input_tokens: 4_000, output_tokens: 655, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
    const micro = custoEmMicroCentavos(TABELA, "claude-haiku-5-5", uso)!;
    expect(micro).toBeGreaterThan(0);
    expect(micro).toBeLessThan(MICRO_POR_CENTAVO);
    const quatroDecimos = 0.4 * MICRO_POR_CENTAVO;
    const total = Array.from({ length: 1000 }, () => quatroDecimos).reduce((a, b) => a + b, 0);
    expect(microParaCentavos(total)).toBe(400);
  });

  it("prompt do Haiku acima de 100 mil tokens, contando o cache, paga a faixa longa", () => {
    const curto = custoEmMicroCentavos(TABELA, "claude-haiku-5-5", { input_tokens: 99_000, output_tokens: 0 })!;
    const longo = custoEmMicroCentavos(TABELA, "claude-haiku-5-5", {
      input_tokens: 1_000,
      output_tokens: 0,
      cache_read_input_tokens: 100_000,
    })!;
    expect(curto).toBeCloseTo(99_000 * 0.1 * 5.5 * 100 * MICRO_POR_CENTAVO / 1_000_000, 0);
    expect(longo).toBeCloseTo((1_000 * 0.5 + 100_000 * 0.05) * 5.5 * 100 * MICRO_POR_CENTAVO / 1_000_000, 0);
  });

  it("modelo sem preço devolve nulo, nunca zero", () => {
    expect(custoEmMicroCentavos(TABELA, "claude-desconhecido", { input_tokens: 10, output_tokens: 10 })).toBeNull();
  });

  it("custo máximo soma a entrada estimada no preço mais caro (escrita de cache) e max_tokens no preço de saída", () => {
    const maximo = custoMaximoEmMicroCentavos(TABELA, "claude-sonnet-5-5", 1_000, 500)!;
    expect(maximo).toBe(Math.round(((1_000 * 2.5 + 500 * 10) / 1_000_000) * 5.5 * 100 * MICRO_POR_CENTAVO));
  });

  it("estimativa de tokens de entrada fica acima da conta real (metade do número de caracteres)", () => {
    expect(estimarTokensDeEntrada(["abcd", "ef"])).toBe(3);
  });

  it("a tabela inicial vem das variáveis IA_PRECO_* e fica vazia sem elas", () => {
    for (const chave of Object.keys(process.env)) if (chave.startsWith("IA_PRECO_")) delete process.env[chave];
    expect(Object.keys(tabelaDoAmbiente().modelos)).toEqual([]);
    process.env.IA_PRECO_ENTRADA_MTOK = "2";
    process.env.IA_PRECO_SAIDA_MTOK = "10";
    process.env.IA_PRECO_CACHE_LEITURA_MTOK = "0.1";
    process.env.IA_PRECO_CACHE_ESCRITA_MTOK = "2.5";
    process.env.IA_PRECO_RAPIDO_ENTRADA_MTOK = "0.1";
    process.env.IA_PRECO_RAPIDO_SAIDA_MTOK = "0.5";
    process.env.IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK = "0.01";
    process.env.IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK = "0.125";
    const tabela = tabelaDoAmbiente();
    expect(tabela.versao).toBe(0);
    expect(tabela.modelos["claude-sonnet-5-5"]?.entrada).toBe(2);
    expect(tabela.modelos["claude-haiku-5-5"]?.saida).toBe(0.5);
  });

  it("recusa tabela com preço negativo ou faixa longa sem limite", () => {
    expect(() => validarTabelaPrecos({ ...TABELA, modelos: { x: { entrada: -1, saida: 1, cacheLeitura: 0, cacheEscrita: 0 } } })).toThrow();
    expect(() => validarTabelaPrecos({ ...TABELA, cotacaoDolar: 0 })).toThrow();
    expect(validarTabelaPrecos(TABELA).modelos["claude-haiku-5-5"].longo?.acimaDeTokens).toBe(100_000);
  });
});
