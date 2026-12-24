import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { SugestaoReposicao } from "@/services/reposicaoService";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { reposicaoMock } = vi.hoisted(() => ({ reposicaoMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/services/reposicaoService", () => ({ calcularReposicaoConta: reposicaoMock }));

describe.skipIf(!URL_BANCO)("Beto, estoque e compras", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let beto: typeof import("../processadores");
  let decisoes: typeof import("../../decisoes");
  let configuracao: typeof import("../../configuracao");
  let assinatura: typeof import("../../assinatura");
  const sufixo = Date.now();
  const contaId = `teste-beto-${sufixo}`;
  const contaSemTeste = `teste-beto-essencial-${sufixo}`;
  let produtoId = "";
  let fornecedorId = "";
  const sugestao = (parcial: Partial<SugestaoReposicao>): SugestaoReposicao =>
    ({
      produtoId,
      nome: "Garrafa térmica inox",
      sku: `GAR-${sufixo}`,
      custoMedio: 3120,
      estoqueLocal: 6,
      estoqueFullDisponivel: 0,
      estoqueFullEmTransito: 0,
      estoqueFullIndisponivel: 0,
      pedidosEmAbertoUnidades: 0,
      estoqueEmKitsUnidades: 0,
      temAnuncioFull: false,
      ehKit: false,
      demandaDiaria: 2,
      leadTimeDias: 12,
      estoqueDisponivel: 6,
      pontoPedido: 30,
      coberturaDias: 3,
      coberturaDiasLocal: 3,
      coberturaDiasFull: null,
      dataRupturaPrevista: null,
      quantidadeSugeridaCompraUnidades: 40,
      quantidadeSugeridaCompraCaixas: 40,
      quantidadeSugeridaEnvioFull: 0,
      custoTotalCompra: 124800,
      custoIndefinido: false,
      fornecedorPrincipalId: fornecedorId,
      fornecedorPrincipalNome: "Aurora Importados",
      status: "critico",
      ...parcial,
    }) as SugestaoReposicao;
  const novoTrabalho = async (chave: string) =>
    prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "beto", tipo: "estoque_e_full", origem: "ROTINA", chaveIdempotencia: `${chave}-${sufixo}`, titulo: "Estoque e Full", status: "EM_ANDAMENTO" } });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, EQUIPE_IA: "1", EQUIPE_IA_CONTAS_LIBERADAS: `${contaId},${contaSemTeste}`, EMAIL_PROVEDOR: "console", RATE_LIMIT_BANCO: "0", IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1", IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5", IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01", IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    beto = await import("../processadores");
    decisoes = await import("../../decisoes");
    configuracao = await import("../../configuracao");
    assinatura = await import("../../assinatura");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    for (const id of [contaId, contaSemTeste]) {
      await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
      await prisma.configuracaoEquipeIa.create({ data: { contaId: id, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    }
    await assinatura.concederTesteDaEquipe(contaId);
    fornecedorId = (await prisma.fornecedor.create({ data: { nome: "Aurora Importados", userId: contaId } })).id;
    produtoId = (await prisma.produto.create({ data: { userId: contaId, nome: "Garrafa térmica inox", sku: `GAR-${sufixo}` } })).id;
    const contaMl = await prisma.mercadoLivreAccount.create({
      data: { userId: contaId, mlUserId: `ml-beto-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMl.id, mlItemId: `MLB${sufixo}`, mlTitle: "Garrafa", mlPrice: 7990, mlAvailableQuantity: 6, mlStatus: "active", produtoId } });
  });

  afterAll(async () => {
    const contas = [contaId, contaSemTeste];
    await prisma.notification.deleteMany({ where: { userId: { in: contas } } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.passoRastro.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.sinalLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.compraPlanejada.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.envioFull.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.tarefa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.quadroTarefas.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.etiquetaTarefa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.sequenciaConta.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.configuracaoGeral.deleteMany({ where: { userId: { in: contas } } });
    await prisma.pedidoProduto.deleteMany({ where: { pedido: { userId: contaId } } });
    await prisma.pedidoCompra.deleteMany({ where: { userId: contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccount: { userId: contaId } } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.produto.deleteMany({ where: { userId: contaId } });
    await prisma.fornecedor.deleteMany({ where: { userId: contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.agenteLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("no plano Essencial o Beto não liga; no teste grátis liga", async () => {
    await expect(configuracao.ligarAgente(contaSemTeste, "beto", true, contaSemTeste)).rejects.toMatchObject({ code: "PLANO_NAO_INCLUI" });
    await configuracao.ligarAgente(contaId, "beto", true, contaId);
    expect((await configuracao.agentesDaLoja(contaId)).find((a) => a.agente === "beto")?.ligado).toBe(true);
  });

  it("ruptura em 5 dias gera o rascunho de compra, o sinal e os dois pedidos", async () => {
    reposicaoMock.mockResolvedValue({ sugestoes: [sugestao({})], parcial: false });
    const trabalho = await novoTrabalho("ruptura");
    const resultado = await beto.processarEstoque(trabalho);
    expect(resultado.status).toBe("ESPERANDO_PESSOA");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "beto", tipoAcao: "RASCUNHO_PEDIDO_COMPRA" } });
    expect(proposta.titulo).toContain("Aurora Importados");
    const pedidos = await prisma.pedidoEntreAgentes.findMany({ where: { contaId, de: "beto" }, orderBy: { tipo: "asc" } });
    expect(pedidos.map((p) => `${p.tipo}>${p.para}`)).toEqual(["NAO_BAIXAR_PRECO>duda", "PAUSAR_ADS_POR_RUPTURA>teo"]);
    expect(await prisma.sinalLoja.count({ where: { contaId, tipo: "COBERTURA_CURTA" } })).toBe(1);
  });

  it("aprovar o rascunho cria o pedido de compra pendente e nunca envia nada ao fornecedor", async () => {
    const fetchEspiao = vi.spyOn(globalThis, "fetch");
    const proposta = await prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, agente: "beto", tipoAcao: "RASCUNHO_PEDIDO_COMPRA", status: "ABERTA" } });
    const resultado = await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: { id: contaId, role: "ADMIN" } });
    expect(resultado.status).toBe("EXECUTADA");
    const pedido = await prisma.pedidoCompra.findFirstOrThrow({ where: { userId: contaId, fornecedorId }, include: { produtos: true } });
    expect(pedido.status).toBe("pendente");
    expect(pedido.produtos).toHaveLength(1);
    expect(fetchEspiao).not.toHaveBeenCalled();
    expect(await prisma.emailEnviado.count({ where: { userId: contaId } })).toBe(0);
    expect((await decisoes.aprovar({ contaId, propostaId: proposta.id, autor: { id: contaId, role: "ADMIN" } })).status).toBe("REPETIDA");
    expect(await prisma.pedidoCompra.count({ where: { userId: contaId } })).toBe(1);
    fetchEspiao.mockRestore();
  });

  it("o envio ao Full vira um cartão por envio no quadro Reposição e envios, com a data limite, e não se repete a cada dia", async () => {
    const { diaDe, somarDias, diaCurto } = await import("@/modules/reposicao/dominio/dias");
    const hoje = diaDe(new Date());
    const agendarAte = somarDias(hoje, 1);
    const contaMl = await prisma.mercadoLivreAccount.findFirstOrThrow({ where: { userId: contaId } });
    const comPrazo = sugestao({
      status: "ok",
      coberturaDias: 40,
      quantidadeSugeridaCompraUnidades: 0,
      temAnuncioFull: true,
      quantidadeSugeridaEnvioFull: 12,
      estoqueFullDisponivel: 10,
      vendaDiaFull: 2,
      contaMlId: contaMl.id,
      inventoryIds: [`INV${sufixo}`],
      prazo: {
        vendaDiaFull: 2,
        vendaDiaGalpao: 0,
        rupturaFull: somarDias(hoje, 9),
        rupturaGalpao: null,
        envio: { ruptura: somarDias(hoje, 9), disponivelAte: somarDias(hoje, 7), despacharAte: somarDias(hoje, 3), agendarAte, chegadaPrevista: somarDias(hoje, 7), necessidade: 12, quantidade: 12, faltaNoGalpao: 0, situacao: "AGIR_HOJE", confianca: "FIRME", atraso: null },
        compra: null,
        acao: "AGENDAR_ENVIO",
        agirAte: agendarAte,
        situacao: "AGIR_HOJE",
        confianca: "FIRME",
        motivoDaConfianca: null,
        linhaDoTempo: [],
      },
    });
    reposicaoMock.mockResolvedValue({ sugestoes: [comPrazo], parcial: false });
    await prisma.tarefa.deleteMany({ where: { contaId, chaveOrigem: { startsWith: "equipe:beto:sem-fornecedor" } } });
    await beto.processarEstoque(await novoTrabalho("full-1"));
    await beto.processarEstoque(await novoTrabalho("full-2"));

    const quadro = await prisma.quadroTarefas.findFirstOrThrow({ where: { contaId, nome: "Reposição e envios" }, include: { colunas: { orderBy: { posicao: "asc" } } } });
    expect(quadro.colunas.map((c) => c.nome)).toEqual(["Para fazer", "Marcado", "A caminho", "Chegou"]);
    const cartoes = await prisma.tarefa.findMany({ where: { contaId, chaveOrigem: { startsWith: "equipe:beto:envio:" } }, include: { checklist: true } });
    expect(cartoes).toHaveLength(1);
    expect(cartoes[0]).toMatchObject({ agenteEquipe: "beto", origem: "EQUIPE_IA", quadroId: quadro.id, titulo: `Agendar envio ao Full até ${diaCurto(agendarAte)}: 1 produto, 12 un.` });
    expect(cartoes[0].checklist.map((c) => c.texto)).toEqual([`Garrafa térmica inox (GAR-${sufixo}): 12 un.`]);
    expect(await prisma.tarefa.count({ where: { contaId, chaveOrigem: { startsWith: "equipe:beto:full:" } } })).toBe(0);

    const envio = await prisma.envioFull.findFirstOrThrow({ where: { contaId } });
    const prazos = await prisma.propostaEquipeIa.findMany({ where: { contaId, agente: "beto", tipoAcao: "PEDIDO_PARA_PESSOA", referenciaTipo: "ENVIO_FULL", referenciaId: envio.id } });
    expect(prazos).toHaveLength(1);
    expect(prazos[0]).toMatchObject({ status: "ABERTA", titulo: expect.stringContaining("Agendar o envio ao Full até amanhã") });
    const sala = await import("../../sala");
    const estados = await sala.estadosDosAgentes(contaId, await configuracao.agentesDaLoja(contaId), false, new Date());
    expect(estados.beto.estado).toBe("ESPERANDO");
    const resumo = await prisma.eventoEquipeIa.findFirstOrThrow({ where: { contaId, agente: "beto", tipo: "RESUMO" }, orderBy: { id: "desc" } });
    expect(resumo.texto).toContain("1 envio ao Full para agendar, 1 prazo vence até amanhã");

    const envios = await import("@/modules/reposicao/envios");
    await envios.agendarEnvio(contaId, envio.id, { dataAgendada: somarDias(hoje, 1) }, { id: contaId, nome: "Lucas" });
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: prazos[0].id } })).status).toBe("APROVADA");
  });

  it("o pedido do Caio sobre o fornecedor vira tarefa do Beto, sem falar com o fornecedor", async () => {
    const { pedirAoAgente } = await import("../../quadro/pedidos");
    const resultado = await pedirAoAgente({ contaId, de: "caio", para: "beto", tipo: "FORNECEDOR_COM_PROBLEMA", dados: { produtoId, motivo: "Chegou com defeito", reclamacoes: 3 }, motivo: "3 reclamações em 30 dias", profundidade: 1, chave: `fornecedor-${sufixo}` });
    expect(resultado.status).toBe("ACEITO");
    const trabalho = await prisma.trabalhoEquipeIa.findFirstOrThrow({ where: { contaId, agente: "beto", tipo: "fornecedor_com_problema" } });
    expect((await beto.processarPedidoDoFornecedor(trabalho)).status).toBe("CONCLUIDO");
    const tarefa = await prisma.tarefa.findFirstOrThrow({ where: { contaId, agenteEquipe: "beto", titulo: { startsWith: "Conferir o fornecedor" } } });
    expect(tarefa.titulo).toContain("Garrafa térmica inox");
    expect(tarefa.descricao).toContain("Chegou com defeito");
    expect(await prisma.pedidoCompra.count({ where: { userId: contaId, status: "enviado" } })).toBe(0);
  });
});
