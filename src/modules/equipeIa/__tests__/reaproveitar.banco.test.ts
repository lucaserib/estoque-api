import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("pergunta repetida reaproveita a resposta aprovada", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let entrada: typeof import("../nina/entrada");
  let fila: typeof import("../fila");
  let processadores: typeof import("../processadores");
  let creditos: typeof import("@/modules/ia/creditos");
  const sufixo = Date.now();
  const contaId = `teste-reap-${sufixo}`;
  const contaMlId = `teste-reap-ml-${sufixo}`;
  const item = `MLBRP${sufixo}`;
  let pergunta = 0;

  async function perguntar(texto: string) {
    const id = `44${String(sufixo).slice(-6)}${pergunta++}`;
    await prisma.perguntaMl.create({
      data: { contaId, mercadoLivreAccountId: contaMlId, mlQuestionId: id, mlItemId: item, texto, status: "UNANSWERED", criadaNoMlEm: new Date(), textoApagarEm: new Date(Date.now() + 86_400_000) },
    });
    await entrada.receberAvisoDePergunta(contaMlId, `/questions/${id}`);
    await fila.processarFila({ processadores: processadores.PROCESSADORES, orcamentoMs: 10_000, contas: [contaId] });
    return prisma.propostaEquipeIa.findFirstOrThrow({ where: { contaId, titulo: texto }, orderBy: { createdAt: "desc" } });
  }

  async function aprovadaAntes(perguntaAntiga: string, texto: string) {
    const trabalho = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `antiga-${pergunta++}-${sufixo}`, titulo: "antiga", status: "CONCLUIDO" } });
    await prisma.propostaEquipeIa.create({
      data: { contaId, trabalhoId: trabalho.id, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: "antiga", depois: { texto, pergunta: perguntaAntiga, itemId: item }, motivo: "m", status: "SIMULADA", executadaEm: new Date(Date.now() - 86_400_000) },
    });
  }

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "0",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
      IA_PROVEDOR_FALSO: "1",
      EMAIL_PROVEDOR: "console",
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
    entrada = await import("../nina/entrada");
    fila = await import("../fila");
    processadores = await import("../processadores");
    creditos = await import("@/modules/ia/creditos");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.mercadoLivreAccount.create({
      data: { id: contaMlId, userId: contaId, mlUserId: `vend-reap-${sufixo}`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: "LOJA_REAP", siteId: "MLB" },
    });
    await prisma.produtoMercadoLivre.create({ data: { mercadoLivreAccountId: contaMlId, mlItemId: item, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 7990, mlAvailableQuantity: 5, mlStatus: "active" } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    await prisma.loteCreditoIa.create({
      data: { contaId, origem: "COMPRA", quantidadeInicial: 50, quantidadeRestante: 50, validoAte: new Date(Date.now() + 30 * 86_400_000), chaveIdempotencia: `reap:${sufixo}`, descricao: "teste" },
    });
  });

  afterAll(async () => {
    await prisma.passoRastro.deleteMany({ where: { contaId } });
    await prisma.usoIa.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.perguntaMl.deleteMany({ where: { contaId } });
    await prisma.documentoConhecimento.deleteMany({ where: { contaId } });
    await prisma.resumoDiarioEquipe.deleteMany({ where: { contaId } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId } });
    await prisma.reservaOrcamentoIa.deleteMany({ where: { contaId } });
    await prisma.orcamentoIaConta.deleteMany({ where: { contaId } });
    await prisma.rotinaAgente.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: contaMlId } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: contaMlId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("a mesma pergunta no mesmo anúncio usa a resposta aprovada sem chamar o modelo e sem crédito", async () => {
    await aprovadaAntes("Tem na cor azul?", "Olá! Temos sim, na cor azul.");
    const saldo = await creditos.saldoCreditos(contaId);
    const proposta = await perguntar("tem na cor azul ??");
    expect((proposta.depois as { texto: string }).texto).toBe("Olá! Temos sim, na cor azul.");
    expect(JSON.stringify(proposta.memoria)).toContain("aprovada antes");
    expect(await prisma.usoIa.count({ where: { userId: contaId } })).toBe(0);
    expect(await creditos.saldoCreditos(contaId)).toBe(saldo);
  });

  it("resposta antiga com número que não bate mais com o anúncio não é reaproveitada", async () => {
    await aprovadaAntes("Ela vem com tampa?", "Olá! Vem com tampa e temos 9 unidades.");
    const proposta = await perguntar("Ela vem com tampa?");
    expect((proposta.depois as { texto: string }).texto).not.toContain("9 unidades");
  });
});
