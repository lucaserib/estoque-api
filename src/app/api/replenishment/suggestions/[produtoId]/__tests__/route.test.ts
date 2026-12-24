import { beforeEach, describe, expect, it, vi } from "vitest";

const { verifyUserMock, reposicaoMock, prismaMock } = vi.hoisted(() => ({
  verifyUserMock: vi.fn(),
  reposicaoMock: vi.fn(),
  prismaMock: {
    produto: { findFirst: vi.fn() },
    stockReplenishmentConfig: { findFirst: vi.fn() },
    configuracaoGeral: { findUnique: vi.fn() },
  },
}));
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/services/reposicaoService", () => ({ calcularReposicaoConta: reposicaoMock }));

const { GET } = await import("../route");

const hoje = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
const dia = (n: number) => new Date(new Date(`${hoje}T12:00:00Z`).getTime() + n * 86_400_000).toISOString().slice(0, 10);

function sugestao(parcial: Record<string, unknown> = {}) {
  return {
    produtoId: "p1",
    nome: "Garrafa",
    sku: "GAR",
    custoMedio: 1000,
    estoqueLocal: 500,
    estoqueFullDisponivel: 100,
    estoqueFullEmTransito: 20,
    estoqueFullIndisponivel: 0,
    pedidosEmAbertoUnidades: 0,
    estoqueEmKitsUnidades: 0,
    temAnuncioFull: true,
    ehKit: false,
    demandaDiaria: 12,
    leadTimeDias: 10,
    estoqueDisponivel: 620,
    pontoPedido: 130,
    coberturaDias: 51,
    coberturaDiasLocal: 41.6,
    coberturaDiasFull: 10,
    dataRupturaPrevista: null,
    quantidadeSugeridaCompraUnidades: 0,
    quantidadeSugeridaCompraCaixas: 0,
    quantidadeSugeridaEnvioFull: 330,
    custoTotalCompra: 0,
    custoIndefinido: false,
    fornecedorPrincipalId: null,
    fornecedorPrincipalNome: null,
    status: "ok",
    vendaDiaFull: 12,
    vendaDiaGalpao: 0,
    prazo: {
      envio: { ruptura: dia(10), disponivelAte: dia(8), despacharAte: dia(4), agendarAte: dia(2), chegadaPrevista: dia(8), necessidade: 330, quantidade: 330, faltaNoGalpao: 0, situacao: "ESTA_SEMANA", confianca: "FIRME", atraso: null },
      compra: null,
    },
    ...parcial,
  };
}

const pedir = async (produtoId = "p1") => {
  const resposta = await GET(new Request(`http://localhost/api/replenishment/suggestions/${produtoId}`) as never, { params: Promise.resolve({ produtoId }) });
  return { status: resposta.status, corpo: await resposta.json() };
};

beforeEach(() => {
  verifyUserMock.mockResolvedValue({ id: "u1", contaId: "conta-1", role: "ADMIN" });
  prismaMock.produto.findFirst.mockResolvedValue({ id: "p1", estoques: [{ quantidade: 500 }] });
  prismaMock.stockReplenishmentConfig.findFirst.mockResolvedValue(null);
  prismaMock.configuracaoGeral.findUnique.mockResolvedValue(null);
  reposicaoMock.mockResolvedValue({ sugestoes: [sugestao()], parcial: false });
});

describe("GET /api/replenishment/suggestions/[produtoId]", () => {
  it("o envio ao Full vem da mesma conta da lista: quantidade da data limite e alvo de 30 dias, não o tempo de liberação", async () => {
    const { corpo } = await pedir();
    expect(corpo.suggestion).toMatchObject({ tipoAnuncio: "ambos", estoqueLocal: 500, estoqueFull: 120, estoqueTotal: 620, mediaDiaria: 12, statusGeral: "atencao" });
    expect(corpo.suggestion.reposicaoFull).toMatchObject({ necessaria: true, pontoReposicao: 360, diasRestantes: 10, quantidadeSugerida: 330, temEstoqueLocal: true, status: "atencao", acaoRecomendada: "transferir" });
    expect(corpo.suggestion.reposicaoFull.mensagem).toMatch(/^Enviar 330 un\. ao Full\. Agendar até /);
    expect(corpo.suggestion.acoesPrioritarias).toEqual([expect.objectContaining({ tipo: "transferir_full", quantidade: 330, destino: "Mercado Envios Full", prioridade: "media" })]);
    expect(corpo.config).toMatchObject({ fullReleaseDays: 3, analysisPeriodDays: 90 });
  });

  it("a cobertura alvo da loja muda o ponto de reposição do Full", async () => {
    prismaMock.configuracaoGeral.findUnique.mockResolvedValue({ reposicaoCoberturaFullDias: 45 });
    expect((await pedir()).corpo.suggestion.reposicaoFull.pontoReposicao).toBe(540);
  });

  it("galpão sem o que mandar: aguardar a compra, com a data de comprar e a parte que vai para o Full", async () => {
    reposicaoMock.mockResolvedValue({
      sugestoes: [
        sugestao({
          estoqueLocal: 0,
          status: "critico",
          quantidadeSugeridaCompraUnidades: 400,
          prazo: {
            envio: { ruptura: dia(10), disponivelAte: dia(8), despacharAte: dia(4), agendarAte: dia(2), chegadaPrevista: dia(8), necessidade: 330, quantidade: 0, faltaNoGalpao: 330, situacao: "ESTA_SEMANA", confianca: "FIRME", atraso: null },
            compra: { comprarAte: dia(-5), motivo: "ENVIO_AO_FULL", ruptura: dia(10), unidadesEmFalta: 330, situacao: "ATRASADO", confianca: "FIRME", atraso: null },
          },
        }),
      ],
      parcial: false,
    });
    const { corpo } = await pedir();
    expect(corpo.suggestion.tipoAnuncio).toBe("full");
    expect(corpo.suggestion.reposicaoFull).toMatchObject({ temEstoqueLocal: false, acaoRecomendada: "aguardar_compra", quantidadeSugerida: 330 });
    expect(corpo.suggestion.reposicaoLocal).toMatchObject({ necessaria: true, quantidadeSugerida: 400, quantidadeParaFull: 330, quantidadeParaLocal: 70, acaoRecomendada: "comprar" });
    expect(corpo.suggestion.reposicaoLocal.mensagem).toMatch(/^Comprar 400 un\. venceu .*, 330 delas para o envio ao Full\.$/);
    expect(corpo.suggestion.acoesPrioritarias).toEqual([expect.objectContaining({ tipo: "comprar_local", quantidade: 400, destino: "Galpão e depois Full", prioridade: "alta" })]);
  });

  it("produto só do galpão não tem bloco do Full", async () => {
    reposicaoMock.mockResolvedValue({ sugestoes: [sugestao({ temAnuncioFull: false, estoqueFullDisponivel: 0, estoqueFullEmTransito: 0, coberturaDiasFull: null, prazo: null })], parcial: false });
    const { corpo } = await pedir();
    expect(corpo.suggestion).toMatchObject({ tipoAnuncio: "local", reposicaoFull: null, statusGeral: "ok", acoesPrioritarias: [] });
  });

  it("produto inativo responde sem sugestão em vez de erro, e produto de outra conta dá 404", async () => {
    reposicaoMock.mockResolvedValue({ sugestoes: [], parcial: false });
    const inativo = await pedir();
    expect(inativo.status).toBe(200);
    expect(inativo.corpo.suggestion).toMatchObject({ estoqueLocal: 500, reposicaoFull: null, acoesPrioritarias: [] });
    prismaMock.produto.findFirst.mockResolvedValue(null);
    expect((await pedir("de-outra-conta")).status).toBe(404);
    expect(prismaMock.produto.findFirst).toHaveBeenLastCalledWith(expect.objectContaining({ where: { id: "de-outra-conta", userId: "conta-1" } }));
  });
});
