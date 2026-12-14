import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { exigirVazaoMock, reservarOrcamentoMock, tokenMock } = vi.hoisted(() => ({
  exigirVazaoMock: vi.fn(),
  reservarOrcamentoMock: vi.fn(),
  tokenMock: vi.fn(),
}));

vi.mock("../vazao", async (original) => ({ ...(await original<typeof import("../vazao")>()), exigirVazao: exigirVazaoMock }));
vi.mock("../orcamento", async (original) => ({ ...(await original<typeof import("../orcamento")>()), reservarOrcamento: reservarOrcamentoMock }));
vi.mock("../configuracao", async (original) => ({
  ...(await original<typeof import("../configuracao")>()),
  limitesDeVazao: async () => ({ anthropicPorMinuto: 50, mlAppPorSegundo: 10, mlVendedorPorSegundo: 2 }),
}));
vi.mock("@/modules/ia/precos", async (original) => ({
  ...(await original<typeof import("@/modules/ia/precos")>()),
  obterTabelaPrecos: async () => ({ precos: {} }),
  custoMaximoEmMicroCentavos: () => 100,
}));
vi.mock("@/services/mercadoLivreService", () => ({ MercadoLivreService: { getValidToken: tokenMock } }));

import { LimiteDeVazaoError, lerVazao } from "../vazao";
import { chamarModelo } from "../chamada";
import { obterClienteMl } from "../clienteMl";

const pedido = {
  contaId: "c1",
  agente: "nina" as const,
  trabalhoId: "t1",
  chave: "k1",
  recurso: "EQUIPE_RESPOSTA" as const,
  nivel: "RAPIDO" as const,
  plano: { ciclo: { chave: "x", inicio: new Date(), fim: new Date() }, tetoMicro: 1_000_000, temCreditoPago: false } as never,
  sistemaFixo: "s",
  mensagens: [{ role: "user" as const, content: "oi" }],
  maxTokens: 100,
  versaoPrompt: "v1",
};

describe("vazão nas chamadas", () => {
  beforeEach(() => {
    delete process.env.ML_PROVEDOR_FALSO;
    exigirVazaoMock.mockReset();
    reservarOrcamentoMock.mockReset();
    tokenMock.mockResolvedValue("token");
  });
  afterEach(() => vi.unstubAllGlobals());

  it("chamada da fila sem vaga de vazão para antes de reservar orçamento", async () => {
    exigirVazaoMock.mockRejectedValue(new LimiteDeVazaoError(12_000));
    await expect(chamarModelo(pedido)).rejects.toBeInstanceOf(LimiteDeVazaoError);
    expect(exigirVazaoMock).toHaveBeenCalledWith(expect.stringMatching(/^anthropic:/), 50, 60_000);
    expect(reservarOrcamentoMock).not.toHaveBeenCalled();
  });

  it("chamada interativa e teste do admin não passam pela vazão da fila", async () => {
    reservarOrcamentoMock.mockResolvedValue({ ok: false, motivo: "TETO", degrau: "SO_CODIGO" });
    await chamarModelo({ ...pedido, interativa: true });
    expect(exigirVazaoMock).not.toHaveBeenCalled();
  });

  it("429 do ML vira espera pelo retry-after, sem dormir", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429, headers: { "retry-after": "7" } })));
    const inicio = Date.now();
    const erro = await obterClienteMl().lerPergunta("conta-ml", "123").catch((e) => e);
    expect(erro).toBeInstanceOf(LimiteDeVazaoError);
    expect((erro as LimiteDeVazaoError).esperaMs).toBe(7_000);
    expect(Date.now() - inicio).toBeLessThan(1_000);
    expect(exigirVazaoMock).toHaveBeenCalledWith("ml:app", 10, 1_000);
    expect(exigirVazaoMock).toHaveBeenCalledWith("ml:vendedor:conta-ml", 2, 1_000);
  });

  it("os limites salvos são lidos com o padrão no que faltar e recusam valor absurdo", () => {
    expect(lerVazao({})).toEqual({ anthropicPorMinuto: 50, mlAppPorSegundo: 10, mlVendedorPorSegundo: 2 });
    expect(lerVazao({ anthropicPorMinuto: 200 })).toEqual({ anthropicPorMinuto: 200, mlAppPorSegundo: 10, mlVendedorPorSegundo: 2 });
    expect(lerVazao({ anthropicPorMinuto: -1 })).toEqual({ anthropicPorMinuto: 50, mlAppPorSegundo: 10, mlVendedorPorSegundo: 2 });
  });
});
