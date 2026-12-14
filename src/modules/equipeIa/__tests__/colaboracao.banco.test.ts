import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SugestaoReposicao } from "@/services/reposicaoService";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { reposicaoMock, margensMock, estadosMock, desempenhoMock } = vi.hoisted(() => ({ reposicaoMock: vi.fn(), margensMock: vi.fn(), estadosMock: vi.fn(), desempenhoMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/services/reposicaoService", () => ({ calcularReposicaoConta: reposicaoMock }));
vi.mock("@/modules/financeiro/margemAnuncios", () => ({ calcularMargensDosAnuncios: margensMock }));
vi.mock("@/modules/catalogo/cicloDeVida", () => ({ calcularEstadosDaConta: estadosMock }));
vi.mock("@/modules/anuncios/desempenho", () => ({ calcularDesempenhoAnuncios: desempenhoMock }));

describe.skipIf(!URL_BANCO)("colaboração entre os agentes, pela fila", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let fila: typeof import("../fila");
  let processadores: typeof import("../processadores");
  const sufixo = Date.now();
  const contaId = `teste-colab-${sufixo}`;
  const mlItemId = `MLB${sufixo}`;
  let contaMlId = "";
  let produtoId = "";
  const agora = new Date();

  const rodar = () => fila.processarFila({ processadores: processadores.PROCESSADORES, contas: [contaId], orcamentoMs: 30_000, paralelo: 3 });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "1",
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
    fila = await import("../fila");
    processadores = await import("../processadores");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora } });
    await (await import("../assinatura")).concederTesteDaEquipe(contaId);
    contaMlId = (await prisma.mercadoLivreAccount.create({ data: { userId: contaId, mlUserId: `999-colab-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } })).id;
    const fornecedor = await prisma.fornecedor.create({ data: { userId: contaId, nome: "Aurora Importados" } });
    produtoId = (await prisma.produto.create({ data: { userId: contaId, nome: "Garrafa térmica inox", sku: `GAR-${sufixo}`, fornecedores: { create: { fornecedorId: fornecedor.id, principal: true, preco: 3120, multiplicador: 1 } } } })).id;
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMlId, mlItemId, mlTitle: "Garrafa térmica inox 1 litro com tampa", mlPrice: 10000, mlAvailableQuantity: 6, mlStatus: "active", produtoId } });

    reposicaoMock.mockResolvedValue({
      sugestoes: [
        { produtoId, nome: "Garrafa térmica inox", sku: `GAR-${sufixo}`, custoMedio: 3120, estoqueLocal: 6, estoqueFullDisponivel: 0, estoqueFullEmTransito: 0, estoqueFullIndisponivel: 0, pedidosEmAbertoUnidades: 0, estoqueEmKitsUnidades: 0, temAnuncioFull: false, ehKit: false, demandaDiaria: 2, leadTimeDias: 12, estoqueDisponivel: 6, pontoPedido: 30, coberturaDias: 3, coberturaDiasLocal: 3, coberturaDiasFull: null, dataRupturaPrevista: null, quantidadeSugeridaCompraUnidades: 40, quantidadeSugeridaCompraCaixas: 40, quantidadeSugeridaEnvioFull: 0, custoTotalCompra: 124800, custoIndefinido: false, fornecedorPrincipalId: fornecedor.id, fornecedorPrincipalNome: "Aurora Importados", status: "critico" } as unknown as SugestaoReposicao,
      ],
      parcial: false,
    });
    margensMock.mockResolvedValue({ porProduto: new Map(), porAnuncio: new Map([[mlItemId, { mlItemId, produtoId, mlStatus: "active", vendasNaMedia: 10, tipo: null, preco: 10000, margemAntesAdsPercentual: 0.3, completo: true, faltando: [] }]]) });
    estadosMock.mockResolvedValue(new Map());
    desempenhoMock.mockResolvedValue({
      resumo: { gasto: 0, vendasPorAds: 0, faturamento: 0, roas: null, acos: null, tacos: null, lucroDepoisDeAds: 0 },
      anuncios: [{ mlItemId, titulo: "Garrafa térmica inox", gasto: 4200, roas: 3.1, coberturaDias: 3, lucroPorVendaDepoisDeAds: 900, recomendacao: { tipo: "OK", mensagem: "Dentro do lucro esperado.", roasEquilibrio: 2.8, roasAlvoSugerido: 3.6, roasReal: 3.1 } }],
      campanhas: [],
      regras: {},
      erroLeitura: null,
      ultimaLeituraEm: null,
    });
    const configuracao = await import("../configuracao");
    for (const agente of ["beto", "teo", "duda", "caio", "lia"]) await configuracao.ligarAgente(contaId, agente as "beto", true, contaId);
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.execucaoMl.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId } });
    await prisma.sinalLoja.deleteMany({ where: { contaId } });
    await prisma.tarefa.deleteMany({ where: { contaId } });
    await prisma.reclamacaoMl.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.produtoFornecedor.deleteMany({ where: { produtoId } });
    await prisma.produto.deleteMany({ where: { userId: contaId } });
    await prisma.fornecedor.deleteMany({ where: { userId: contaId } });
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

  it("ruptura em 3 dias: o Beto pede, o Téo sugere pausar o Ads e a Duda anota para não baixar o preço", async () => {
    await fila.enfileirar({ contaId, agente: "beto", tipo: "estoque_e_full", origem: "ROTINA", chave: `estoque-${sufixo}`, titulo: "Estoque e Full" });
    await rodar();
    const pedidos = await prisma.pedidoEntreAgentes.findMany({ where: { contaId, de: "beto" } });
    expect(pedidos.map((p) => `${p.para}:${p.tipo}:${p.status}`).sort()).toEqual(["duda:NAO_BAIXAR_PRECO:ACEITO", "teo:PAUSAR_ADS_POR_RUPTURA:ACEITO"]);
    const ads = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "teo", tipoAcao: "SUGESTAO_ADS" } });
    expect(ads.titulo).toContain("pausar até repor");
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId, agente: "duda", status: "CONCLUIDO" } })).toBeGreaterThanOrEqual(1);
    expect(await prisma.propostaEquipeIa.count({ where: { contaId, agente: "beto", tipoAcao: "RASCUNHO_PEDIDO_COMPRA" } })).toBe(1);
    expect(await prisma.execucaoMl.count({ where: { contaId } })).toBe(0);
  });

  it("três reclamações iguais: o Caio pede à Lia e ao Beto, a Lia põe o aviso na descrição e o Beto abre a tarefa do fornecedor", async () => {
    const prazo = new Date(agora.getTime() + 60 * 3_600_000).toISOString();
    for (const n of [1, 2, 3]) {
      const id = `${n}${sufixo}`.slice(0, 15);
      const bruto = {
        id,
        resource: "order",
        resource_id: `20000${id}`,
        status: "opened",
        stage: "claim",
        reason_id: "PDD9939",
        date_created: agora.toISOString(),
        players: [
          { role: "complainant", type: "buyer", user_id: 111, available_actions: [] },
          { role: "respondent", type: "seller", user_id: 999, available_actions: [{ action: "send_message_to_complainant", due_date: prazo, mandatory: true }] },
        ],
      };
      const reclamacao = await prisma.reclamacaoMl.create({
        data: {
          contaId,
          mercadoLivreAccountId: contaMlId,
          claimId: id,
          pedidoId: `20000${id}`,
          status: "opened",
          motivo: "PDD9939",
          prazoEm: new Date(prazo),
          dados: { bruto, mensagens: [{ sender_role: "complainant", message: "Chegou amassada", date_created: agora.toISOString() }], resolucoes: [], produtoId, produtoNome: "Garrafa térmica inox", mlItemId },
          textoApagarEm: new Date(agora.getTime() + 90 * 86_400_000),
        },
      });
      await fila.enfileirar({ contaId, agente: "caio", tipo: "dossie_reclamacao", origem: "AVISO_ML", chave: `reclamacao-${id}`, titulo: "Reclamação", referenciaTipo: "RECLAMACAO_ML", referenciaId: reclamacao.id, faixa: "URGENTE" });
    }
    await rodar();
    await rodar();
    expect(await prisma.propostaEquipeIa.count({ where: { contaId, agente: "caio", tipoAcao: "RESPONDER_RECLAMACAO" } })).toBe(3);
    const pedidos = await prisma.pedidoEntreAgentes.findMany({ where: { contaId, de: "caio" } });
    expect(pedidos.map((p) => `${p.para}:${p.status}`).sort()).toEqual(["beto:ACEITO", "lia:ACEITO"]);
    const descricao = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "lia", tipoAcao: "ATUALIZAR_DESCRICAO" } });
    expect(descricao.motivo).toContain("O Caio pediu um aviso");
    expect(await prisma.tarefa.count({ where: { contaId, agenteEquipe: "beto", titulo: { startsWith: "Conferir o fornecedor" } } })).toBe(1);
    expect(await prisma.execucaoMl.count({ where: { contaId } })).toBe(0);
  });
});
