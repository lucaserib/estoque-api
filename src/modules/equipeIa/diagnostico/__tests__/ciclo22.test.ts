import { describe, expect, it } from "vitest";
import { resumirCapacidades, resumirLimitesDeVazao, resumirReputacao, urlUsaPool } from "../ciclo22";

describe("prova do Ciclo 22", () => {
  it("resume a reputação do vendedor sem dado de comprador", () => {
    const corpo = {
      id: 123,
      nickname: "LOJA",
      seller_reputation: {
        level_id: "5_green",
        power_seller_status: "platinum",
        transactions: { total: 900 },
        metrics: {
          claims: { rate: 0.012, value: 3 },
          delayed_handling_time: { rate: 0.05, value: 12 },
          cancellations: { rate: 0, value: 0 },
        },
      },
    };
    expect(resumirReputacao(corpo)).toEqual({ cor: "5_green", nivel: "platinum", taxas: { reclamacoes: 0.012, atrasos: 0.05, cancelamentos: 0 } });
  });

  it("reputação ausente vira null em vez de zero", () => {
    expect(resumirReputacao({ seller_reputation: { level_id: null, metrics: {} } })).toEqual({
      cor: null,
      nivel: null,
      taxas: { reclamacoes: null, atrasos: null, cancelamentos: null },
    });
    expect(resumirReputacao({ nickname: "x" })).toBeNull();
    expect(resumirReputacao(null)).toBeNull();
  });

  it("reconhece a URL do banco que passa pelo pool", () => {
    expect(urlUsaPool("postgresql://u:p@ep-x-pooler.sa-east-1.aws.neon.tech/db?sslmode=require")).toBe(true);
    expect(urlUsaPool("postgresql://u:p@host/db?pgbouncer=true")).toBe(true);
    expect(urlUsaPool("postgresql://u:p@ep-x.sa-east-1.aws.neon.tech/db?sslmode=require")).toBe(false);
    expect(urlUsaPool("não é url")).toBe(false);
  });

  it("resume as capacidades do modelo que o plano usa", () => {
    const modelo = {
      id: "claude-haiku-5-5",
      capabilities: {
        batch: { supported: true },
        effort: { supported: true, low: { supported: true }, medium: { supported: true }, high: { supported: true } },
        structured_outputs: { supported: true },
      },
    };
    expect(resumirCapacidades(modelo)).toEqual({ id: "claude-haiku-5-5", lote: true, esforco: true, saidaEstruturada: true });
    expect(resumirCapacidades({ id: "x", capabilities: null })).toEqual({ id: "x", lote: null, esforco: null, saidaEstruturada: null });
  });

  it("lê os cabeçalhos de limite sem guardar nada além dos números", () => {
    const cabecalhos = new Headers({ "x-ratelimit-limit": "1500", "x-ratelimit-remaining": "1499", "retry-after": "3", "set-cookie": "segredo" });
    expect(resumirLimitesDeVazao(cabecalhos)).toEqual({ "retry-after": "3", "x-ratelimit-limit": "1500", "x-ratelimit-remaining": "1499" });
  });
});
