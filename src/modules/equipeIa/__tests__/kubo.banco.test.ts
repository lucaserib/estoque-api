import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Kubo gerente no Postgres, com IA falsa", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let ordem: typeof import("../kubo/ordem");
  let resumo: typeof import("../kubo/resumo");
  let creditos: typeof import("@/modules/ia/creditos");
  const sufixo = Date.now();
  const contaId = `teste-kubo-${sufixo}`;
  const usuario = { id: contaId, contaId, role: "ADMIN" as const };

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      IA_PROVEDOR_FALSO: "1",
      EQUIPE_IA_TETO_DIARIO_CENTAVOS: "100000000",
      EQUIPE_IA_TETO_MENSAL_CENTAVOS: "100000000",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
      IA_PRECO_ENTRADA_MTOK: "2",
      IA_PRECO_SAIDA_MTOK: "10",
      IA_PRECO_CACHE_LEITURA_MTOK: "0.1",
      IA_PRECO_CACHE_ESCRITA_MTOK: "2.5",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    ordem = await import("../kubo/ordem");
    resumo = await import("../kubo/resumo");
    creditos = await import("@/modules/ia/creditos");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true } });
    await creditos.concederLote({ contaId, origem: "COMPRA", quantidade: 40, validoAte: new Date(Date.now() + 86_400_000), chaveIdempotencia: `kubo-${sufixo}`, descricao: "teste" });
    const plano = await import("../plano");
    await plano.garantirCreditosIncluidos(contaId, await plano.planoDaConta(contaId));
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.ordemEquipeIa.deleteMany({ where: { contaId } });
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  async function pedir(texto: string, origem: "TEXTO" | "AUDIO" = "TEXTO") {
    const eventos: import("../kubo/ordem").EventoOrdem[] = [];
    const resultado = await ordem.executarOrdem({ usuario, texto, origem, emitir: (e) => eventos.push(e) });
    return { resultado, eventos };
  }

  it("uma ordem vira dois trabalhos e uma resposta, gasta 5 créditos e registra o custo do Kubo", async () => {
    const antes = await creditos.saldoCreditos(contaId);
    const { resultado, eventos } = await pedir("Nina, responde as perguntas em aberto de hoje", "AUDIO");
    expect(resultado.trabalhos).toBe(2);
    expect(eventos.filter((e) => e.tipo === "trabalho")).toHaveLength(2);
    expect(resultado.resposta.length).toBeGreaterThan(0);
    expect(await creditos.saldoCreditos(contaId)).toBe(antes - 5);
    const gravada = await prisma.ordemEquipeIa.findUniqueOrThrow({ where: { id: resultado.ordemId! } });
    expect(gravada).toMatchObject({ status: "CONCLUIDA", origem: "AUDIO", trabalhos: 2 });
    expect(await prisma.usoIa.count({ where: { userId: contaId, agente: "kubo", recurso: "EQUIPE_ORDEM" } })).toBeGreaterThan(0);
    const tipos = (await prisma.trabalhoEquipeIa.findMany({ where: { ordemId: resultado.ordemId! } })).map((t) => t.tipo).sort();
    expect(tipos).toEqual(["buscar_perguntas", "resumo_do_dia"]);
  });

  it("com a Nina desligada, o Kubo não põe trabalho para ela", async () => {
    await creditos.concederLote({ contaId, origem: "COMPRA", quantidade: 10, validoAte: new Date(Date.now() + 86_400_000), chaveIdempotencia: `kubo-desligada-${sufixo}`, descricao: "teste" });
    await prisma.agenteLoja.update({ where: { contaId_agente: { contaId, agente: "nina" } }, data: { ligado: false } });
    const { resultado, eventos } = await pedir("Nina, responde as perguntas em aberto de hoje");
    await prisma.agenteLoja.update({ where: { contaId_agente: { contaId, agente: "nina" } }, data: { ligado: true } });
    const criados = eventos.filter((e) => e.tipo === "trabalho") as Array<{ agente: string }>;
    expect(criados.map((c) => c.agente)).toEqual(["kubo"]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { ordemId: resultado.ordemId!, agente: "nina" } })).toBe(0);
  });

  it("ordem proibida não cria trabalho e oferece o caminho", async () => {
    const { resultado } = await pedir("Faz o reembolso do pedido do João");
    expect(resultado.trabalhos).toBe(0);
    expect(resultado.resposta).toMatch(/não faz/i);
  });

  it("ordem ambígua devolve uma pergunta curta com opções", async () => {
    const { eventos } = await pedir("ajusta aquilo lá");
    const opcoes = eventos.find((e) => e.tipo === "opcoes");
    expect(opcoes && "opcoes" in opcoes ? opcoes.opcoes.length : 0).toBeGreaterThanOrEqual(2);
  });

  it("sem crédito o Kubo avisa e não chama a IA", async () => {
    await prisma.loteCreditoIa.updateMany({ where: { contaId }, data: { quantidadeRestante: 0 } });
    const usos = await prisma.usoIa.count({ where: { userId: contaId } });
    const { resultado } = await pedir("Nina, responde as perguntas");
    expect(resultado.trabalhos).toBe(0);
    expect(resultado.resposta).toMatch(/créditos/i);
    expect(await prisma.usoIa.count({ where: { userId: contaId } })).toBe(usos);
  });

  it("o resumo do dia é feito por código, vira evento e notificação e não gasta crédito", async () => {
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "kubo", tipo: "resumo_do_dia", origem: "ROTINA", chaveIdempotencia: `resumo:${sufixo}`, titulo: "Resumo do dia", status: "EM_ANDAMENTO", tentativas: 1 },
    });
    expect(await resumo.processarResumo(trabalho)).toEqual({ status: "CONCLUIDO" });
    const evento = await prisma.eventoEquipeIa.findFirstOrThrow({ where: { contaId, tipo: "RESUMO" } });
    expect(evento.texto).toMatch(/^Bom dia!/);
    expect(await prisma.notification.count({ where: { userId: contaId, title: "Resumo do dia da equipe" } })).toBe(1);
    expect((await prisma.configuracaoEquipeIa.findUniqueOrThrow({ where: { contaId } })).ultimoResumoEm).not.toBeNull();
  });

  it("para VENDAS o Kubo não oferece ferramenta de custo ao modelo e o fluxo não leva dinheiro", async () => {
    const vendas = { id: `${contaId}-vendas`, contaId, role: "VENDAS" as const };
    await prisma.user.create({ data: { id: vendas.id, email: `${vendas.id}@teste.local`, contaId, role: "VENDAS" } });
    await creditos.concederLote({ contaId, origem: "COMPRA", quantidade: 10, validoAte: new Date(Date.now() + 86_400_000), chaveIdempotencia: `kubo-vendas-${sufixo}`, descricao: "teste" });
    const oferecidas: string[][] = [];
    const provedor: import("@/modules/ia/cliente").ProvedorIa = {
      async criarMensagem() {
        throw new Error("não usado");
      },
      async transmitirMensagem(parametros, aoTexto) {
        oferecidas.push((parametros.ferramentas ?? []).map((f) => ("name" in f ? String(f.name) : "")));
        aoTexto("Combinado, a Nina cuida das perguntas.");
        return {
          id: "falso",
          type: "message",
          role: "assistant",
          model: parametros.modelo,
          content: [{ type: "text", text: "Combinado, a Nina cuida das perguntas.", citations: null }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 500, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        } as unknown as import("@/modules/ia/cliente").RespostaIa;
      },
    };
    const eventos: import("../kubo/ordem").EventoOrdem[] = [];
    await ordem.executarOrdem({ usuario: vendas, texto: "Como estão as perguntas?", origem: "TEXTO", emitir: (e) => eventos.push(e), provedor });
    expect(oferecidas.length).toBeGreaterThan(0);
    for (const nomes of oferecidas) {
      expect(nomes).not.toContain("desempenho_anuncios");
      expect(nomes).not.toContain("capital_parado");
    }
    expect(JSON.stringify(eventos)).not.toMatch(/custo|margem|lucro|R\$/i);
    await prisma.ordemEquipeIa.deleteMany({ where: { autorId: vendas.id } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { autorId: vendas.id } });
    await prisma.user.delete({ where: { id: vendas.id } });
  });

  it("o texto do resumo por código não traz custo para quem não vê custo", () => {
    const numeros = { respondidas: 3, medianaMinutos: 4, esperando: 1, prazosAteAmanha: 2, pedidos: 5, faturamentoCentavos: 25_000, sobraCentavos: 4_120, acao: null };
    expect(resumo.textoDoResumoPorCodigo(numeros, false)).not.toContain("41,20");
    expect(resumo.textoDoResumoPorCodigo(numeros, true)).toContain("41,20");
    expect(resumo.textoDoResumoPorCodigo(numeros, false)).toContain("2 prazos de reposição vencem até amanhã.");
    expect(resumo.textoDoResumoPorCodigo({ ...numeros, prazosAteAmanha: 0 }, false)).not.toContain("reposição");
  });
});
