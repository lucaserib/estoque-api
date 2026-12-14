import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { margensMock, reposicaoMock, estadosMock, desempenhoMock } = vi.hoisted(() => ({ margensMock: vi.fn(), reposicaoMock: vi.fn(), estadosMock: vi.fn(), desempenhoMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/modules/financeiro/margemAnuncios", () => ({ calcularMargensDosAnuncios: margensMock }));
vi.mock("@/services/reposicaoService", () => ({ calcularReposicaoConta: reposicaoMock }));
vi.mock("@/modules/catalogo/cicloDeVida", () => ({ calcularEstadosDaConta: estadosMock }));
vi.mock("@/modules/anuncios/desempenho", () => ({ calcularDesempenhoAnuncios: desempenhoMock }));

describe.skipIf(!URL_BANCO)("Duda e Téo em Observa", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let duda: typeof import("../processadores");
  let teo: typeof import("../../teo/processadores");
  let decisoes: typeof import("../../decisoes");
  let configuracao: typeof import("../../configuracao");
  let pedidos: typeof import("../../quadro/pedidos");
  let sinais: typeof import("../../quadro/sinais");
  const sufixo = Date.now();
  const contaId = `teste-duda-${sufixo}`;
  const itemPrejuizo = `MLBP${sufixo}`;
  const itemCurto = `MLBC${sufixo}`;
  let produtoCurto = "";

  const margem = (mlItemId: string, produtoId: string, percentual: number) => ({ mlItemId, produtoId, mlStatus: "active", vendasNaMedia: 10, tipo: null, preco: 10000, margemAntesAdsPercentual: percentual, completo: true, faltando: [] });
  const trabalho = (agente: string, tipo: string, chave: string) => prisma.trabalhoEquipeIa.create({ data: { contaId, agente, tipo, origem: "ROTINA", chaveIdempotencia: `${chave}-${sufixo}`, titulo: tipo, status: "EM_ANDAMENTO" } });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      ML_PROVEDOR_FALSO: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      EMAIL_PROVEDOR: "console",
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    duda = await import("../processadores");
    teo = await import("../../teo/processadores");
    decisoes = await import("../../decisoes");
    configuracao = await import("../../configuracao");
    pedidos = await import("../../quadro/pedidos");
    sinais = await import("../../quadro/sinais");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await (await import("../../assinatura")).concederTesteDaEquipe(contaId);
    const conta = await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `duda-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } });
    const prejuizo = await prisma.produto.create({ data: { userId: contaId, nome: "Caneca", sku: `CAN-${sufixo}` } });
    produtoCurto = (await prisma.produto.create({ data: { userId: contaId, nome: "Garrafa", sku: `GAR-${sufixo}` } })).id;
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: conta.id, mlItemId: itemPrejuizo, mlTitle: "Caneca de cerâmica", mlPrice: 10000, mlAvailableQuantity: 20, mlStatus: "active", produtoId: prejuizo.id } });
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: conta.id, mlItemId: itemCurto, mlTitle: "Garrafa térmica", mlPrice: 10000, mlAvailableQuantity: 5, mlStatus: "active", produtoId: produtoCurto } });
    margensMock.mockResolvedValue({ porProduto: new Map(), porAnuncio: new Map([[itemPrejuizo, margem(itemPrejuizo, prejuizo.id, -0.08)], [itemCurto, margem(itemCurto, produtoCurto, 0.35)]]) });
    reposicaoMock.mockResolvedValue({ sugestoes: [{ produtoId: prejuizo.id, coberturaDias: 60 }, { produtoId: produtoCurto, coberturaDias: 40 }], parcial: false });
    estadosMock.mockResolvedValue(new Map());
    for (const agente of ["duda", "teo"]) await configuracao.ligarAgente(contaId, agente, true, contaId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
    await prisma.sinalLoja.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccount: { userId: contaId } } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.produto.deleteMany({ where: { userId: contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("Duda e Téo ficam em Observa enquanto o Ciclo 20 não está no código", async () => {
    const agentes = await configuracao.agentesDaLoja(contaId);
    expect(agentes.find((a) => a.agente === "duda")?.nivel).toBe("OBSERVA");
    expect(agentes.find((a) => a.agente === "teo")?.nivel).toBe("OBSERVA");
  });

  it("preço abaixo do custo vira sugestão, e aprovar só anota, sem tocar no Mercado Livre", async () => {
    await sinais.publicarSinal(contaId, { tipo: "COBERTURA_CURTA", origem: "beto", chave: `cobertura:${produtoCurto}`, dados: { produtoId: produtoCurto, coberturaDias: 3 } });
    const resultado = await duda.processarPrecos(await trabalho("duda", "precos_do_dia", "precos"));
    expect(resultado.status).toBe("ESPERANDO_PESSOA");
    const sugestoes = await prisma.propostaEquipeIa.findMany({ where: { contaId, agente: "duda", tipoAcao: "SUGESTAO_PRECO" } });
    expect(sugestoes.map((s) => s.referenciaId)).toEqual([itemPrejuizo]);
    expect(sugestoes[0].titulo).toMatch(/subir para R\$\s105,00/);
    const aprovada = await decisoes.aprovar({ contaId, propostaId: sugestoes[0].id, autor: { id: contaId, role: "ADMIN" } });
    expect(aprovada.status).toBe("FEITO");
    expect(await prisma.execucaoMl.count({ where: { contaId } })).toBe(0);
  });

  it("o pedido de ruptura do Beto vira sugestão do Téo de pausar o Ads até repor", async () => {
    desempenhoMock.mockResolvedValue({
      resumo: { gasto: 0, vendasPorAds: 0, faturamento: 0, roas: null, acos: null, tacos: null, lucroDepoisDeAds: 0 },
      anuncios: [{ mlItemId: itemCurto, titulo: "Garrafa térmica", gasto: 4200, roas: 3.1, coberturaDias: 3, lucroPorVendaDepoisDeAds: 900, recomendacao: { tipo: "OK", mensagem: "Dentro do lucro esperado.", roasEquilibrio: 2.8, roasAlvoSugerido: 3.6, roasReal: 3.1 } }],
      campanhas: [],
      regras: {},
      erroLeitura: null,
      ultimaLeituraEm: null,
    });
    const pedido = await pedidos.pedirAoAgente({ contaId, de: "beto", para: "teo", tipo: "PAUSAR_ADS_POR_RUPTURA", dados: { mlItemId: itemCurto, diasAteRuptura: 3 }, motivo: "acaba em 3 dias", profundidade: 1, chave: `ruptura-${sufixo}` });
    expect(pedido.status).toBe("ACEITO");
    const doPedido = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, agente: "teo", chaveIdempotencia: { startsWith: "pedido:" } } });
    expect((await teo.processarAds(doPedido)).status).toBe("ESPERANDO_PESSOA");
    const sugestao = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "teo", tipoAcao: "SUGESTAO_ADS" } });
    expect(sugestao.titulo).toContain("pausar até repor");
    expect((sugestao.depois as Record<string, unknown>).reduzGasto).toBe(true);
  });
});
