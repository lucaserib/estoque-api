import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("data limite e quadro de reposição no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let reposicao: typeof import("@/services/reposicaoService");
  let rotina: typeof import("../rotina");
  let envios: typeof import("../envios");
  let movimento: typeof import("../movimento");
  let acompanhamento: typeof import("../acompanhamento");
  let prazosDaLoja: typeof import("../prazosDaLoja");
  let operacao: typeof import("@/modules/operacao/contexto");
  let clienteMl: typeof import("@/modules/equipeIa/clienteMl");

  const sufixo = Date.now();
  const contaId = `teste-c27-${sufixo}`;
  const contaMlId = `${contaId}-ml`;
  const DIA_MS = 86_400_000;
  const noDia = (texto: string) => new Date(`${texto}T12:00:00-03:00`);
  const AGORA = noDia("2026-12-22");
  const ANTIGO = new Date("2025-01-01T00:00:00Z");
  const autor = { id: contaId, nome: "Lucas" };
  const ids = { full: "", galpao: "", fornecedor: "", armazem: "", envio: "", tarefaEnvio: "", quadro: "" };
  let vendas = 0;
  const consultas: string[] = [];
  const contar = async (acao: () => Promise<unknown>): Promise<number> => {
    consultas.length = 0;
    await acao();
    return consultas.filter((sql) => !/^(BEGIN|COMMIT|ROLLBACK|DEALLOCATE|SET )/i.test(sql)).length;
  };

  async function produto(nome: string, estoqueLocal: number, analysisPeriodDays = 30) {
    const criado = await prisma.produto.create({ data: { userId: contaId, nome, sku: `${nome.replace(/\s/g, "-")}-${sufixo}`, custoMedio: 2000, createdAt: ANTIGO } });
    await prisma.estoque.create({ data: { produtoId: criado.id, armazemId: ids.armazem, quantidade: estoqueLocal } });
    await prisma.stockReplenishmentConfig.create({ data: { userId: contaId, produtoId: criado.id, analysisPeriodDays, safetyStock: 10 } });
    return criado.id;
  }

  async function anuncio(produtoId: string, chave: string, dados: { full?: number; inventario?: string } = {}) {
    await prisma.produtoMercadoLivre.create({
      data: {
        produtoId,
        mercadoLivreAccountId: contaMlId,
        mlItemId: `MLB${sufixo}${chave}`,
        mlTitle: chave,
        mlPrice: 5000,
        mlAvailableQuantity: 10,
        mlStatus: "active",
        mlLogisticType: dados.full === undefined ? "cross_docking" : "fulfillment",
        mlInventoryId: dados.inventario ?? null,
        mlFullDisponivel: dados.full ?? null,
        mlFullEmTransito: dados.full === undefined ? null : 0,
        mlFullIndisponivel: dados.full === undefined ? null : 0,
      },
    });
  }

  async function venda(produtoId: string, quantidade: number, logistica: string, diasAtras = 5): Promise<string> {
    const criada = await prisma.vendaCanal.create({
      data: {
        userId: contaId,
        canal: "MERCADO_LIVRE",
        contaCanalId: contaMlId,
        pedidoExternoId: `${contaId}-venda-${++vendas}`,
        dataVenda: new Date(AGORA.getTime() - diasAtras * DIA_MS),
        status: "PAGA",
        logistica,
        faturamentoBruto: 5000 * quantidade,
        descontoVendedor: 0,
        tarifaVenda: 600,
        freteComprador: 0,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: AGORA,
        itens: { create: { produtoId, anuncioExternoId: `MLB${sufixo}`, titulo: "Venda", quantidade, precoUnitario: 5000, tarifaVenda: 600 } },
      },
    });
    return criada.id;
  }

  const sugestaoDe = async (produtoId: string, agora = AGORA) => (await reposicao.calcularReposicaoConta(contaId, agora)).sugestoes.find((s) => s.produtoId === produtoId)!;
  const envioDoProduto = (produtoId: string, situacao?: string) =>
    prisma.envioFull.findFirst({ where: { contaId, itens: { some: { produtoId } }, ...(situacao ? { situacao: situacao as never } : {}) }, include: { itens: true }, orderBy: { createdAt: "desc" } });
  const cartao = (id: string) => prisma.tarefa.findUniqueOrThrow({ where: { id }, include: { coluna: true, checklist: { orderBy: { posicao: "asc" } }, comentarios: { orderBy: { createdAt: "asc" } }, etiquetas: { include: { etiqueta: true } }, quadro: true } });
  const colunaDoQuadro = async (quadroId: string, nome: string) => (await prisma.colunaTarefas.findFirstOrThrow({ where: { quadroId, nome } })).id;
  const contexto = () => operacao.contextoDoUsuario({ id: contaId, contaId, role: "ADMIN", name: "Lucas", email: `${contaId}@teste.local` });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, EMAIL_PROVEDOR: "console", RATE_LIMIT_BANCO: "0", ML_PROVEDOR_FALSO: "1" });
    delete process.env.REPOSICAO_OPERACOES_ML;
    vi.resetModules();
    const { PrismaClient } = await import("@prisma/client");
    const { accountTokenEncryptionExtension } = await import("@/lib/accountTokenEncryption");
    const comRegistro = new PrismaClient({ log: [{ emit: "event", level: "query" }] });
    comRegistro.$on("query", (evento) => consultas.push(evento.query));
    (globalThis as unknown as { prisma: unknown }).prisma = comRegistro.$extends(accountTokenEncryptionExtension);
    prisma = (await import("@/lib/prisma")).prisma;
    reposicao = await import("@/services/reposicaoService");
    rotina = await import("../rotina");
    envios = await import("../envios");
    movimento = await import("../movimento");
    acompanhamento = await import("../acompanhamento");
    prazosDaLoja = await import("../prazosDaLoja");
    operacao = await import("@/modules/operacao/contexto");
    clienteMl = await import("@/modules/equipeIa/clienteMl");

    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local`, name: "Lucas" } });
    await prisma.mercadoLivreAccount.create({ data: { id: contaMlId, userId: contaId, mlUserId: `ml-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA", siteId: "MLB" } });
    ids.armazem = (await prisma.armazem.create({ data: { nome: "Galpão", userId: contaId } })).id;
    ids.fornecedor = (await prisma.fornecedor.create({ data: { nome: "Aurora Importados", userId: contaId } })).id;

    ids.full = await produto("Garrafa do Full", 1000);
    await anuncio(ids.full, "F1", { full: 150, inventario: `INV${sufixo}` });
    await venda(ids.full, 360, "fulfillment");

    ids.galpao = await produto("Caneca do galpão", 100);
    await anuncio(ids.galpao, "G1");
    await venda(ids.galpao, 300, "cross_docking");
    await prisma.produtoFornecedor.create({ data: { produtoId: ids.galpao, fornecedorId: ids.fornecedor, preco: 20000, multiplicador: 10, prazoEntregaDias: 7, principal: true } });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.sequenciaConta.deleteMany({ where: { contaId } });
    await prisma.compraPlanejada.deleteMany({ where: { contaId } });
    await prisma.envioFull.deleteMany({ where: { contaId } });
    await prisma.tarefa.deleteMany({ where: { contaId } });
    await prisma.quadroTarefas.deleteMany({ where: { contaId } });
    await prisma.etiquetaTarefa.deleteMany({ where: { contaId } });
    await prisma.pedidoProduto.deleteMany({ where: { pedido: { userId: contaId } } });
    await prisma.pedidoCompra.deleteMany({ where: { userId: contaId } });
    await prisma.vendaCanal.deleteMany({ where: { userId: contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { userId: contaId } });
    await prisma.stockReplenishmentConfig.deleteMany({ where: { userId: contaId } });
    await prisma.produto.deleteMany({ where: { userId: contaId } });
    await prisma.fornecedor.deleteMany({ where: { userId: contaId } });
    await prisma.armazem.deleteMany({ where: { userId: contaId } });
    await prisma.configuracaoGeral.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: { in: [contaId, `${contaId}-vazia`] } } });
    await prisma.$disconnect();
    delete (globalThis as unknown as { prisma?: unknown }).prisma;
  });

  it("a reposição separa a venda do Full da venda do galpão e dá a data limite de cada produto", async () => {
    const full = await sugestaoDe(ids.full);
    expect(full).toMatchObject({ vendaDiaFull: 12, vendaDiaGalpao: 0, coberturaDiasFull: 12.5, contaMlId, inventoryIds: [`INV${sufixo}`] });
    expect(full.prazo?.envio).toMatchObject({ ruptura: "2027-01-03", disponivelAte: "2027-01-01", despacharAte: "2026-12-28", agendarAte: "2026-12-26", quantidade: 330, situacao: "ESTA_SEMANA", confianca: "FIRME" });
    expect(full.prazo).toMatchObject({ acao: "AGENDAR_ENVIO", agirAte: "2026-12-26", compra: null });
    expect(full.quantidadeSugeridaEnvioFull).toBe(330);

    const galpao = await sugestaoDe(ids.galpao);
    expect(galpao).toMatchObject({ vendaDiaFull: 0, vendaDiaGalpao: 10 });
    expect(galpao.prazo?.compra).toMatchObject({ comprarAte: "2026-12-23", motivo: "RUPTURA_NO_GALPAO", ruptura: "2027-01-01", situacao: "AGIR_HOJE" });
    expect(galpao.prazo).toMatchObject({ acao: "COMPRAR", agirAte: "2026-12-23", envio: null });
    expect(galpao.dataRupturaPrevista).toBe("2027-01-01");
  });

  it("dois anúncios que dividem o mesmo estoque do Full não contam em dobro", async () => {
    await anuncio(ids.full, "F2", { full: 150, inventario: `INV${sufixo}` });
    const full = await sugestaoDe(ids.full);
    expect(full.estoqueFullDisponivel).toBe(150);
    expect(full.prazo?.envio?.agendarAte).toBe("2026-12-26");
  });

  it("pedido de compra em aberto conta na data prevista, não como estoque de hoje", async () => {
    const pedido = await prisma.pedidoCompra.create({
      data: { userId: contaId, fornecedorId: ids.fornecedor, status: "pendente", dataPrevista: noDia("2026-12-28"), produtos: { create: { produtoId: ids.galpao, quantidade: 5, custo: 20000, multiplicador: 10 } } },
    });
    const galpao = await sugestaoDe(ids.galpao);
    expect(galpao.prazo?.rupturaGalpao).toBe("2027-01-06");
    expect(galpao.prazo?.compra?.comprarAte).toBe("2026-12-28");
    await prisma.pedidoCompra.delete({ where: { id: pedido.id } });
  });

  it("a rotina cria o quadro, um cartão por envio com a data limite e o cartão de compra, e aposenta a tarefa diária", async () => {
    await operacao.garantirEstruturaPadrao(contaId, contaId);
    const aFazer = await prisma.colunaTarefas.findFirstOrThrow({ where: { quadro: { contaId, padrao: true }, papel: "A_FAZER" } });
    const antiga = await prisma.tarefa.create({
      data: { contaId, numero: 9000, quadroId: aFazer.quadroId, colunaId: aFazer.id, titulo: "Enviar ao Full: 1 produto", posicao: 1, origem: "EQUIPE_IA", agenteEquipe: "beto", chaveOrigem: "equipe:beto:full:2026-12-21" },
    });

    const resumo = await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    expect(resumo.envios).toMatchObject({ criados: 1, fechados: 0 });
    expect(resumo.compras).toMatchObject({ criadas: 1 });
    expect(resumo).toMatchObject({ enviosParaAgendar: 1, prazosNaSemana: 2, prazosAteAmanha: 1, tarefasAposentadas: 1 });

    const quadro = await prisma.quadroTarefas.findFirstOrThrow({ where: { contaId, nome: "Reposição e envios" }, include: { colunas: { orderBy: { posicao: "asc" } } } });
    ids.quadro = quadro.id;
    expect(quadro.colunas.map((c) => `${c.nome}:${c.papel}`)).toEqual(["Para fazer:A_FAZER", "Marcado:EM_ANDAMENTO", "A caminho:EM_ANDAMENTO", "Chegou:CONCLUIDA"]);

    const envio = (await envioDoProduto(ids.full))!;
    ids.envio = envio.id;
    ids.tarefaEnvio = envio.tarefaId!;
    expect(envio).toMatchObject({ situacao: "A_AGENDAR", agendarAte: "2026-12-26", despacharAte: "2026-12-28", disponivelAte: "2027-01-01", rupturaPrevista: "2027-01-03", mercadoLivreAccountId: contaMlId });
    expect(envio.itens.map((i) => [i.produtoId, i.quantidadePlanejada, i.inventoryId])).toEqual([[ids.full, 330, `INV${sufixo}`]]);

    const doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio).toMatchObject({
      titulo: "Agendar envio ao Full até 26/12: 1 produto, 330 un.",
      origem: "EQUIPE_IA",
      agenteEquipe: "beto",
      chaveOrigem: `equipe:beto:envio:${envio.id}`,
      vinculoHref: `/reposicao/envios/${envio.id}`,
      prioridade: "MEDIA",
      quadroId: quadro.id,
    });
    expect(doEnvio.coluna.nome).toBe("Para fazer");
    expect(doEnvio.prazo?.toISOString()).toBe(new Date("2026-12-26T23:59:59.999-03:00").toISOString());
    expect(doEnvio.checklist.map((c) => c.texto)).toEqual([`Garrafa do Full (Garrafa-do-Full-${sufixo}): 330 un.`]);
    expect(doEnvio.descricao).toContain("Agendar até sáb, 26/12 · Despachar até seg, 28/12 · Chega até sex, 01/01");
    expect(doEnvio.descricao).toContain("Sem isso, 1 produto zera no Full a partir de dom, 03/01.");

    const compra = await prisma.compraPlanejada.findFirstOrThrow({ where: { contaId, fornecedorId: ids.fornecedor } });
    expect(compra).toMatchObject({ situacao: "A_COMPRAR", comprarAte: "2026-12-23" });
    const daCompra = await cartao(compra.tarefaId!);
    expect(daCompra).toMatchObject({ titulo: "Comprar até 23/12 de Aurora Importados: 1 produto", vinculoTipo: "FORNECEDOR", vinculoId: ids.fornecedor, prioridade: "ALTA", quadroId: quadro.id });
    expect(daCompra.posicao).toBeLessThan(doEnvio.posicao);

    const aposentada = await cartao(antiga.id);
    expect(aposentada.arquivadaEm).not.toBeNull();
    expect(aposentada.comentarios.map((c) => [c.agenteEquipe, c.autorId])).toEqual([["beto", null]]);
    expect(aposentada.comentarios[0].corpo).toContain("Reposição e envios");

    const avisos = await prisma.notification.findMany({ where: { userId: contaId, type: "EQUIPE_IA" } });
    expect(avisos.map((a) => [a.title, a.link])).toEqual([["1 prazo de reposição vence até amanhã", `/operacao/quadros/${quadro.id}`]]);

    const { montarAgenda } = await import("@/modules/equipeIa/agendaDaSemana");
    const agenda = await montarAgenda(contaId, true, AGORA, AGORA);
    const naAgenda = agenda.tarefas.find((t) => t.id === ids.tarefaEnvio);
    expect(naAgenda).toMatchObject({ agente: "beto", concluida: false, titulo: "Agendar envio ao Full até 26/12: 1 produto, 330 un." });
    expect(new Date(naAgenda!.prazo!).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" })).toBe("26/12");
    expect(agenda.tarefas.some((t) => t.id === antiga.id)).toBe(false);
  });

  it("rodar a rotina de novo no mesmo dia não duplica cartão, comentário nem aviso", async () => {
    const antes = await prisma.tarefa.count({ where: { contaId } });
    const resumo = await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    expect(resumo.envios).toEqual({ criados: 0, atualizados: 0, fechados: 0, comentarios: 0 });
    expect(resumo.compras).toMatchObject({ criadas: 0, comentarios: 0 });
    expect(await prisma.tarefa.count({ where: { contaId } })).toBe(antes);
    expect(await prisma.envioFull.count({ where: { contaId } })).toBe(1);
    expect(await prisma.compraPlanejada.count({ where: { contaId } })).toBe(1);
    expect(await prisma.quadroTarefas.count({ where: { contaId, nome: "Reposição e envios" } })).toBe(1);
    expect((await cartao(ids.tarefaEnvio)).comentarios).toHaveLength(0);
    expect(await prisma.notification.count({ where: { userId: contaId, type: "EQUIPE_IA" } })).toBe(1);
  });

  it("a rotina de um dia sem novidade faz poucas consultas ao banco e nenhuma ao Mercado Livre", async () => {
    const { sugestoes } = await reposicao.calcularReposicaoConta(contaId, AGORA);
    const daConta = await contar(() => reposicao.calcularReposicaoConta(contaId, AGORA));
    let resumo: Awaited<ReturnType<typeof rotina.rodarRotinaDeReposicao>> | null = null;
    const comCartoes = await contar(async () => {
      resumo = await rotina.rodarRotinaDeReposicao(contaId, AGORA, sugestoes);
    });
    expect(resumo!.acompanhamento.consultasAoMl).toBe(0);
    expect(daConta).toBeLessThanOrEqual(22);
    expect(comCartoes).toBeLessThanOrEqual(40);

    await prisma.user.create({ data: { id: `${contaId}-vazia`, email: `${contaId}-vazia@teste.local` } });
    const semNada = await contar(() => rotina.rodarRotinaDeReposicao(`${contaId}-vazia`, AGORA, []));
    expect(semNada).toBeLessThanOrEqual(18);
    expect(await prisma.quadroTarefas.count({ where: { contaId: `${contaId}-vazia` } })).toBe(0);
  });

  it("quando a data muda, o prazo do cartão acompanha e o Beto deixa um comentário só por dia com o motivo", async () => {
    await venda(ids.full, 120, "fulfillment");
    const resumo = await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    expect(resumo.envios).toMatchObject({ criados: 0, atualizados: 1, comentarios: 1 });
    let doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.titulo).toBe("Agendar envio ao Full até 23/12: 1 produto, 442 un.");
    expect(doEnvio.prioridade).toBe("ALTA");
    expect(doEnvio.prazo?.toISOString()).toBe(new Date("2026-12-23T23:59:59.999-03:00").toISOString());
    expect(doEnvio.comentarios.map((c) => c.corpo)).toEqual(["Prazo antecipado de 26/12 para 23/12: a venda subiu de 12 para 16 por dia."]);
    expect(doEnvio.checklist.map((c) => c.texto)).toEqual([`Garrafa do Full (Garrafa-do-Full-${sufixo}): 442 un.`]);

    const terceira = await venda(ids.full, 120, "fulfillment");
    await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.prazo?.toISOString()).toBe(new Date("2026-12-21T23:59:59.999-03:00").toISOString());
    expect(doEnvio.prioridade).toBe("URGENTE");
    expect(doEnvio.comentarios).toHaveLength(1);

    await prisma.vendaCanal.delete({ where: { id: terceira } });
    await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.titulo).toBe("Agendar envio ao Full até 23/12: 1 produto, 442 un.");
    expect(doEnvio.comentarios).toHaveLength(1);
    expect(await prisma.envioFull.count({ where: { contaId } })).toBe(1);
  });

  it("mover o cartão para Marcado sem a data é recusado e nada muda", async () => {
    const marcado = await colunaDoQuadro(ids.quadro, "Marcado");
    await expect(movimento.moverTarefaComEnvio(contexto(), ids.tarefaEnvio, { colunaId: marcado })).rejects.toMatchObject({ codigo: "ENVIO_PRECISA_DATA", status: 422 });
    expect((await cartao(ids.tarefaEnvio)).coluna.nome).toBe("Para fazer");
    expect((await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio } })).situacao).toBe("A_AGENDAR");
  });

  it("mover o cartão para Marcado com a data agenda o envio, e voltar para Para fazer reabre", async () => {
    const marcado = await colunaDoQuadro(ids.quadro, "Marcado");
    const resultado = await movimento.moverTarefaComEnvio(contexto(), ids.tarefaEnvio, { colunaId: marcado }, { dataAgendada: "2026-12-23", numeroEnvioMl: " 55123 " }, AGORA);
    expect(resultado.alertaDoEnvio).toBeNull();
    expect(resultado.tarefa.titulo).toBe("Envio ao Full agendado para 23/12: 1 produto, 442 un.");
    let envio = await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio }, include: { itens: true } });
    expect(envio).toMatchObject({ situacao: "AGENDADO", dataAgendada: "2026-12-23", numeroEnvioMl: "55123" });
    expect(envio.marcadoEm?.toISOString()).toBe(AGORA.toISOString());
    expect(envio.itens[0].saldoFullNoDespacho).toBe(150);
    expect((await cartao(ids.tarefaEnvio)).coluna.nome).toBe("Marcado");

    const paraFazer = await colunaDoQuadro(ids.quadro, "Para fazer");
    await movimento.moverTarefaComEnvio(contexto(), ids.tarefaEnvio, { colunaId: paraFazer }, undefined, AGORA);
    envio = await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio }, include: { itens: true } });
    expect(envio).toMatchObject({ situacao: "A_AGENDAR", dataAgendada: null, marcadoEm: null });
    expect((await cartao(ids.tarefaEnvio)).titulo).toBe("Agendar envio ao Full até 23/12: 1 produto, 442 un.");
  });

  it("agendar pelo botão dá no mesmo que mover o cartão, e data tardia gera o aviso com dias, unidades e valor", async () => {
    const alerta = await envios.agendarEnvio(contaId, ids.envio, { dataAgendada: "2026-12-30" }, autor, { agora: AGORA });
    expect(alerta).toMatchObject({ chegada: "2027-01-03", diasSemEstoque: 3, unidadesPerdidas: 42, valorPerdidoCentavos: 210000 });
    expect(alerta?.itens).toEqual([{ produtoId: ids.full, nome: "Garrafa do Full", ruptura: "2026-12-31", diasSemEstoque: 3, unidadesPerdidas: 42 }]);
    const doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.coluna.nome).toBe("Marcado");
    expect(doEnvio.titulo).toBe("Envio ao Full agendado para 30/12: 1 produto, 442 un.");
    const aviso = doEnvio.comentarios.at(-1)!;
    expect(aviso.agenteEquipe).toBe("beto");
    expect(aviso.corpo).toContain("depois que Garrafa do Full zera no Full");
    expect(aviso.corpo).toContain("Fica 3 dias sem estoque e deixa de vender 42 un.");
    expect(aviso.corpo).toContain("antecipar a data");

    const comentarios = doEnvio.comentarios.length;
    await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    expect((await cartao(ids.tarefaEnvio)).comentarios).toHaveLength(comentarios);
    expect(await prisma.envioFull.count({ where: { contaId } })).toBe(1);

    const detalhe = await envios.detalharEnvio(contaId, ids.envio, AGORA);
    expect(detalhe).toMatchObject({ situacao: "AGENDADO", rotuloDaSituacao: "Agendado", chegadaPrevista: "2027-01-03", contaMl: "LOJA" });
    expect(detalhe.textoDoAlerta).toContain("3 dias sem estoque");
    expect(detalhe.historico.map((h) => h.tipo)).toEqual(expect.arrayContaining(["CRIADO", "PRAZO", "AGENDADO", "REABERTO", "CHEGA_TARDE"]));
  });

  it("remarcar para uma data que chega a tempo tira o aviso", async () => {
    expect(await envios.agendarEnvio(contaId, ids.envio, { dataAgendada: "2026-12-23" }, autor, { agora: AGORA })).toBeNull();
    expect((await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio } })).alerta).toBeNull();
  });

  it("envio agendado cuja data passou sem despacho: o Beto pergunta uma vez se a carga saiu", async () => {
    const prazos = (await prazosDaLoja.obterPrazosDaLoja(contaId)).emUso;
    const primeira = await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-24"));
    expect(primeira).toMatchObject({ perguntas: 1, caminho: "SALDO", consultasAoMl: 0 });
    expect((await cartao(ids.tarefaEnvio)).comentarios.at(-1)!.corpo).toContain("A carga saiu?");
    expect((await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-25"))).perguntas).toBe(0);
  });

  it("marcar o despacho leva o cartão para A caminho e o estoque que sobe no Full vira recebimento", async () => {
    await envios.despacharEnvio(contaId, ids.envio, { dataDespacho: "2026-12-22" }, autor, { agora: AGORA });
    let envio = await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio }, include: { itens: true } });
    expect(envio).toMatchObject({ situacao: "A_CAMINHO", dataDespacho: "2026-12-22" });
    const doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.coluna.nome).toBe("A caminho");
    expect(doEnvio.titulo).toBe("Envio ao Full a caminho, chega até 26/12: 1 produto, 442 un.");

    const prazos = (await prazosDaLoja.obterPrazosDaLoja(contaId)).emUso;
    expect(await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-23"))).toMatchObject({ recebendo: 0, fechados: 0 });

    await prisma.produtoMercadoLivre.updateMany({ where: { produtoId: ids.full }, data: { mlFullDisponivel: 250 } });
    expect(await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-23"))).toMatchObject({ recebendo: 1, fechados: 0 });
    envio = await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio }, include: { itens: true } });
    expect(envio.situacao).toBe("RECEBENDO");
    expect(envio.itens[0].quantidadeRecebida).toBe(100);
    expect(envio.primeiroRecebimentoEm?.toISOString()).toBe(noDia("2026-12-23").toISOString());
  });

  it("recebeu menos que o planejado: três dias sem novidade fecham o cartão com a diferença em destaque", async () => {
    const prazos = (await prazosDaLoja.obterPrazosDaLoja(contaId)).emUso;
    expect((await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-25"))).fechados).toBe(0);
    expect((await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-26"))).fechados).toBe(1);
    const envio = await prisma.envioFull.findUniqueOrThrow({ where: { id: ids.envio } });
    expect(envio.situacao).toBe("DISPONIVEL");
    expect(envio.fechadoEm).not.toBeNull();
    const doEnvio = await cartao(ids.tarefaEnvio);
    expect(doEnvio.coluna.nome).toBe("Chegou");
    expect(doEnvio.concluidaEm).not.toBeNull();
    expect(doEnvio.titulo).toBe("Envio ao Full recebido em 23/12: 1 produto, 442 un.");
    const fechamento = doEnvio.comentarios.at(-1)!.corpo;
    expect(fechamento).toContain("recebeu 100 un. de 442 un. DIFERENÇA: Garrafa do Full: faltaram 342 un. Amanhã refaço");
    expect(fechamento).not.toContain("..");
    expect(fechamento).toContain("Levou 1 dia do despacho ao último recebimento.");
  });

  it("no dia seguinte o produto volta para a conta com o saldo real e ganha outro cartão", async () => {
    await rotina.rodarRotinaDeReposicao(contaId, noDia("2026-12-27"));
    const novo = (await envioDoProduto(ids.full, "A_AGENDAR"))!;
    expect(novo.id).not.toBe(ids.envio);
    expect(novo.itens[0].quantidadePlanejada).toBeGreaterThan(0);
    await envios.cancelarEnvio(contaId, novo.id, autor, { agora: noDia("2026-12-27") });
    expect((await cartao(novo.tarefaId!)).arquivadaEm).not.toBeNull();
  });

  it("envio cancelado pela pessoa não volta no dia seguinte, só depois do silêncio de 3 dias", async () => {
    await rotina.rodarRotinaDeReposicao(contaId, noDia("2026-12-28"));
    expect(await envioDoProduto(ids.full, "A_AGENDAR")).toBeNull();
    await rotina.rodarRotinaDeReposicao(contaId, noDia("2026-12-31"));
    const reaberto = await envioDoProduto(ids.full, "A_AGENDAR");
    expect(reaberto).not.toBeNull();
    await movimento.executarAcaoComEnvio(contexto(), reaberto!.tarefaId!, "arquivar", noDia("2026-12-31"));
    expect((await prisma.envioFull.findUniqueOrThrow({ where: { id: reaberto!.id } })).situacao).toBe("CANCELADO");
  });

  it("com as operações do Mercado Livre ligadas, o recebimento casa pelo estoque do anúncio, uma consulta por conta por dia", async () => {
    process.env.REPOSICAO_OPERACOES_ML = "1";
    const envio = await prisma.envioFull.create({
      data: {
        contaId,
        numero: 900,
        mercadoLivreAccountId: contaMlId,
        situacao: "A_CAMINHO",
        agendarAte: "2026-12-20",
        despacharAte: "2026-12-22",
        disponivelAte: "2026-12-26",
        dataAgendada: "2026-12-22",
        dataDespacho: "2026-12-22",
        marcadoEm: noDia("2026-12-17"),
        prazosUsados: {},
        itens: { create: { produtoId: ids.full, inventoryId: `INV${sufixo}`, quantidadePlanejada: 50, saldoFullNoDespacho: 250 } },
      },
    });
    clienteMl.estadoDoMlFalso().recebimentosDoFull.set(contaMlId, [
      { id: 1, inventory_id: `INV${sufixo}`, type: "INBOUND_RECEPTION", date_created: "2026-12-29T13:00:00Z", detail: { available_quantity: 50 }, external_references: [{ type: "inbound_id", value: "777" }] },
      { id: 2, inventory_id: "OUTRO", type: "INBOUND_RECEPTION", date_created: "2026-12-29T13:00:00Z", detail: { available_quantity: 999 } },
      { id: 3, inventory_id: `INV${sufixo}`, type: "SALE_CONFIRMATION", date_created: "2026-12-29T13:00:00Z", detail: { available_quantity: 5 } },
    ]);
    const prazos = (await prazosDaLoja.obterPrazosDaLoja(contaId)).emUso;
    const resultado = await acompanhamento.conferirRecebimentos(contaId, prazos, noDia("2026-12-29"));
    expect(resultado).toMatchObject({ caminho: "OPERACOES", consultasAoMl: 1, fechados: 1 });
    const fechado = await prisma.envioFull.findUniqueOrThrow({ where: { id: envio.id }, include: { itens: true } });
    expect(fechado.situacao).toBe("DISPONIVEL");
    expect(fechado.itens[0].quantidadeRecebida).toBe(50);
    expect((await prisma.mercadoLivreAccount.findUniqueOrThrow({ where: { id: contaMlId } })).recebimentosFullConferidosEm?.toISOString()).toBe(noDia("2026-12-29").toISOString());

    const outro = await prisma.envioFull.create({
      data: { contaId, numero: 901, mercadoLivreAccountId: contaMlId, situacao: "A_CAMINHO", agendarAte: "2026-12-20", despacharAte: "2026-12-22", disponivelAte: "2026-12-26", dataDespacho: "2026-12-22", prazosUsados: {}, itens: { create: { produtoId: ids.full, inventoryId: `INV${sufixo}`, quantidadePlanejada: 50 } } },
    });
    expect(await acompanhamento.conferirRecebimentos(contaId, prazos, new Date(noDia("2026-12-29").getTime() + 3_600_000))).toMatchObject({ consultasAoMl: 0, fechados: 0 });
    await prisma.envioFull.delete({ where: { id: outro.id } });
    delete process.env.REPOSICAO_OPERACOES_ML;
  });

  it("com 3 envios fechados o Beto aprende os prazos, no máximo 2 dias por vez", async () => {
    for (const numero of [910, 911, 912]) {
      await prisma.envioFull.create({
        data: {
          contaId,
          numero,
          situacao: "DISPONIVEL",
          agendarAte: "2027-01-01",
          despacharAte: "2027-01-05",
          disponivelAte: "2027-01-10",
          marcadoEm: noDia("2027-01-01"),
          dataAgendada: "2027-01-06",
          dataDespacho: "2027-01-06",
          ultimoRecebimentoEm: noDia("2027-01-15"),
          fechadoEm: noDia("2027-01-15"),
          prazosUsados: {},
        },
      });
    }
    let aprendizado = await prazosDaLoja.aprenderPrazosDaLoja(contaId);
    expect(aprendizado).toMatchObject({ transito: 6, agenda: 4, envios: 5, emUso: true });
    let tela = await prazosDaLoja.obterPrazosDaLoja(contaId);
    expect(tela.digitados).toMatchObject({ diasAgenda: 2, diasTransporte: 1, diasRecebimento: 3 });
    expect(tela.emUso).toMatchObject({ diasAgenda: 4, diasTransporte: 1, diasRecebimento: 5 });

    aprendizado = await prazosDaLoja.aprenderPrazosDaLoja(contaId);
    expect(aprendizado).toMatchObject({ transito: 8, agenda: 5 });

    tela = await prazosDaLoja.salvarPrazosDaLoja(contaId, { ...tela.digitados, diasFolga: 3, travado: true });
    expect(tela.aprendizado).toMatchObject({ travado: true, emUso: false });
    expect(tela.emUso).toMatchObject({ diasAgenda: 2, diasTransporte: 1, diasRecebimento: 3, diasFolga: 3 });
    await prazosDaLoja.salvarPrazosDaLoja(contaId, { ...tela.digitados, diasFolga: 2, travado: false });
    await prisma.configuracaoGeral.update({ where: { userId: contaId }, data: { reposicaoTransitoAprendido: null, reposicaoAgendaAprendida: null, reposicaoEnviosAprendidos: 0 } });
    await prisma.envioFull.deleteMany({ where: { contaId, numero: { in: [900, 910, 911, 912] } } });
  });

  it("pedido de compra feito leva o cartão de compra para Marcado, e recebido para Chegou", async () => {
    const compra = await prisma.compraPlanejada.findFirstOrThrow({ where: { contaId, fornecedorId: ids.fornecedor, situacao: "A_COMPRAR" } });
    const pedido = await prisma.pedidoCompra.create({
      data: { userId: contaId, fornecedorId: ids.fornecedor, status: "pendente", dataPrevista: noDia("2026-12-30"), produtos: { create: { produtoId: ids.galpao, quantidade: 30, custo: 20000, multiplicador: 10 } } },
    });
    let resumo = await rotina.rodarRotinaDeReposicao(contaId, AGORA);
    expect(resumo.compras).toMatchObject({ marcadas: 1, criadas: 0 });
    let daCompra = await cartao(compra.tarefaId!);
    expect(daCompra.coluna.nome).toBe("Marcado");
    expect(daCompra).toMatchObject({ titulo: `Compra de Aurora Importados a caminho: pedido #${pedido.id}, chega até 30/12`, vinculoTipo: "PEDIDO_COMPRA", vinculoId: String(pedido.id) });
    expect(daCompra.prazo?.toISOString()).toBe(new Date("2026-12-30T23:59:59.999-03:00").toISOString());
    expect(await prisma.compraPlanejada.findUniqueOrThrow({ where: { id: compra.id } })).toMatchObject({ situacao: "PEDIDO_FEITO", pedidoCompraId: pedido.id });

    await prisma.pedidoCompra.update({ where: { id: pedido.id }, data: { status: "confirmado", dataConclusao: noDia("2026-12-29") } });
    resumo = await rotina.rodarRotinaDeReposicao(contaId, noDia("2026-12-29"));
    expect(resumo.compras).toMatchObject({ recebidas: 1 });
    daCompra = await cartao(compra.tarefaId!);
    expect(daCompra.coluna.nome).toBe("Chegou");
    expect(daCompra.comentarios.some((c) => c.corpo.includes(`Pedido #${pedido.id} recebido em ter, 29/12`))).toBe(true);
    expect((await prisma.compraPlanejada.findUniqueOrThrow({ where: { id: compra.id } })).situacao).toBe("RECEBIDA");
  });

  it("quadro arquivado: os cartões do Beto vão para o quadro padrão com a etiqueta Reposição e o quadro não é recriado", async () => {
    const depois = noDia("2027-01-05");
    await rotina.rodarRotinaDeReposicao(contaId, depois);
    const aberto = (await envioDoProduto(ids.full, "A_AGENDAR"))!;
    expect((await cartao(aberto.tarefaId!)).quadroId).toBe(ids.quadro);

    await prisma.quadroTarefas.update({ where: { id: ids.quadro }, data: { arquivadoEm: depois } });
    await rotina.rodarRotinaDeReposicao(contaId, depois);
    const realocado = await cartao(aberto.tarefaId!);
    expect(realocado.quadro.padrao).toBe(true);
    expect(realocado.coluna.nome).toBe("A fazer");
    expect(realocado.etiquetas.map((e) => e.etiqueta.nome)).toEqual(["Reposição"]);
    expect(await prisma.quadroTarefas.count({ where: { contaId, nome: "Reposição e envios" } })).toBe(1);

    await envios.agendarEnvio(contaId, aberto.id, { dataAgendada: "2027-01-06" }, autor, { agora: depois });
    expect((await cartao(aberto.tarefaId!)).coluna.nome).toBe("Fazendo");
    await envios.despacharEnvio(contaId, aberto.id, { dataDespacho: "2027-01-05" }, autor, { agora: depois });
    expect((await cartao(aberto.tarefaId!)).coluna.nome).toBe("Aguardando");
  });
});
