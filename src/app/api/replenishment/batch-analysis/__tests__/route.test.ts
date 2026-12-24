import { describe, it, expect, vi, beforeEach } from "vitest";

const { verifyUserMock, calcularReposicaoContaMock } = vi.hoisted(() => ({
  verifyUserMock: vi.fn(),
  calcularReposicaoContaMock: vi.fn(),
}));
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));
vi.mock("@/services/reposicaoService", () => ({
  calcularReposicaoConta: calcularReposicaoContaMock,
}));
vi.mock("@/modules/reposicao/envios", () => ({
  enviosAbertosPorProduto: vi.fn(async () => new Map([["p2", { id: "envio-1", numero: 3, situacao: "A_AGENDAR" }]])),
}));

function criarRequest() {
  return new Request("http://localhost/api/replenishment/batch-analysis");
}

function sugestaoCritica() {
  return {
    produtoId: "p1",
    nome: "Produto 1",
    sku: "SKU1",
    custoMedio: 1000,
    estoqueLocal: 0,
    estoqueFullDisponivel: 0,
    estoqueFullEmTransito: 0,
    estoqueFullIndisponivel: 0,
    temAnuncioFull: false,
    demandaDiaria: 1,
    coberturaDiasLocal: 0,
    coberturaDiasFull: null,
    dataRupturaPrevista: "2026-10-20",
    quantidadeSugeridaCompraUnidades: 20,
    quantidadeSugeridaEnvioFull: 0,
    custoTotalCompra: 20000,
    custoIndefinido: false,
    fornecedorPrincipalId: "f1",
    fornecedorPrincipalNome: "Fornecedor 1",
    status: "critico",
  };
}

const { GET } = await import("../route");

beforeEach(() => {
  verifyUserMock.mockReset();
  calcularReposicaoContaMock.mockReset();
  calcularReposicaoContaMock.mockResolvedValue({ sugestoes: [sugestaoCritica()], parcial: false });
});

describe("GET /api/replenishment/batch-analysis", () => {
  it("esconde custoMedio e custoTotal para papel sem VER_CUSTO", async () => {
    verifyUserMock.mockResolvedValue({ contaId: "conta-1", role: "ESTOQUE" });

    const response = await GET(criarRequest() as never);
    const body = await response.json();

    expect(body.results[0].custoMedio).toBe(0);
    expect(body.results[0].custoTotalReposicao).toBe(0);
    expect(body.results[0].reposicaoLocal.custoTotal).toBe(0);
    expect(body.summary.custoTotalGeral).toBe(0);
  });

  it("mostra custoMedio e custoTotal para ADMIN", async () => {
    verifyUserMock.mockResolvedValue({ contaId: "conta-1", role: "ADMIN" });

    const response = await GET(criarRequest() as never);
    const body = await response.json();

    expect(body.results[0].custoMedio).toBe(1000);
    expect(body.results[0].custoTotalReposicao).toBe(200);
    expect(body.summary.custoTotalGeral).toBe(200);
  });

  it("mostra custoMedio e custoTotal para COMPRAS", async () => {
    verifyUserMock.mockResolvedValue({ contaId: "conta-1", role: "COMPRAS" });

    const response = await GET(criarRequest() as never);
    const body = await response.json();

    expect(body.results[0].custoMedio).toBe(1000);
  });

  it("produto em dia no ponto de pedido mas com data limite entra na lista, na frente, com a data por extenso e a consequência", async () => {
    verifyUserMock.mockResolvedValue({ contaId: "conta-1", role: "ADMIN" });
    const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    const dia = (n: number) => new Date(new Date(`${hoje}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);
    calcularReposicaoContaMock.mockResolvedValue({
      sugestoes: [
        sugestaoCritica(),
        {
          ...sugestaoCritica(),
          produtoId: "p2",
          nome: "Produto 2",
          status: "ok",
          temAnuncioFull: true,
          quantidadeSugeridaCompraUnidades: 0,
          vendaDiaFull: 12,
          vendaDiaGalpao: 0,
          prazo: {
            vendaDiaFull: 12,
            vendaDiaGalpao: 0,
            rupturaFull: dia(9),
            rupturaGalpao: null,
            envio: { ruptura: dia(9), disponivelAte: dia(7), despacharAte: dia(3), agendarAte: dia(1), chegadaPrevista: dia(7), necessidade: 300, quantidade: 300, faltaNoGalpao: 0, situacao: "AGIR_HOJE", confianca: "FIRME", atraso: null },
            compra: null,
            acao: "AGENDAR_ENVIO",
            agirAte: dia(1),
            situacao: "AGIR_HOJE",
            confianca: "FIRME",
            motivoDaConfianca: null,
            linhaDoTempo: [{ ponto: "HOJE", dia: hoje }, { ponto: "AGENDAR_ATE", dia: dia(1) }, { ponto: "ACABA", dia: dia(9) }],
          },
        },
        { ...sugestaoCritica(), produtoId: "p3", status: "ok", prazo: null },
      ],
      parcial: false,
    });

    const body = await (await GET(criarRequest() as never)).json();

    expect(body.results.map((r: { produtoId: string }) => r.produtoId)).toEqual(["p2", "p1"]);
    expect(body.results[0].prazo).toMatchObject({ acao: "AGENDAR_ENVIO", acaoTexto: "agendar envio", agirAte: dia(1), situacao: "AGIR_HOJE", situacaoTexto: "Agir hoje", aproximada: false });
    expect(body.results[0].prazo.agirAteTexto).toMatch(/^até amanhã, /);
    expect(body.results[0].prazo.consequencia).toMatch(/^Senão zera no Full a partir de /);
    expect(body.results[0].prazo.linhaDoTempo.map((p: { rotulo: string }) => p.rotulo)).toEqual(["Hoje", "Agendar até", "Acaba"]);
    expect(body.results[0].envioAberto).toEqual({ id: "envio-1", numero: 3, situacao: "A_AGENDAR" });
    expect(body.results[1].prazo).toBeNull();
    expect(body.summary).toMatchObject({ total: 2, agirHoje: 1 });
    expect(body.hoje).toBe(hoje);
  });
});
