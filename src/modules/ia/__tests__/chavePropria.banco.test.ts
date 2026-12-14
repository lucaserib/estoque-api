import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { chavesUsadas, plataformaUsada, falhar } = vi.hoisted(() => ({ chavesUsadas: [] as string[], plataformaUsada: { vezes: 0 }, falhar: { com: null as Error | null } }));

vi.unmock("@/lib/prisma");
vi.mock("@/modules/ia/cliente", async (original) => {
  const real = await original<typeof import("@/modules/ia/cliente")>();
  const resposta = { id: "m", type: "message", role: "assistant", model: "claude-haiku-5-5", content: [{ type: "text", text: "ok" }], stop_reason: "end_turn", stop_sequence: null, usage: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } };
  return {
    ...real,
    obterProvedorIa: () => {
      plataformaUsada.vezes++;
      return { criarMensagem: async () => resposta, transmitirMensagem: async () => resposta };
    },
    criarProvedorComChave: (apiKey: string) => ({
      criarMensagem: async () => {
        chavesUsadas.push(apiKey);
        if (falhar.com) throw falhar.com;
        return resposta;
      },
      transmitirMensagem: async () => resposta,
    }),
  };
});

describe.skipIf(!URL_BANCO)("chave própria da Anthropic", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let chave: typeof import("../chavePropria");
  let chamada: typeof import("@/modules/equipeIa/chamada");
  let plano: typeof import("@/modules/equipeIa/plano");
  let creditos: typeof import("@/modules/equipeIa/creditos");
  let erros: typeof import("../erros");
  const sufixo = Date.now();
  const contaA = `teste-chave-a-${sufixo}`;
  const contaB = `teste-chave-b-${sufixo}`;
  const chaveA = `sk-ant-api03-${"a".repeat(70)}AAAA`;
  const chaveB = `sk-ant-api03-${"b".repeat(70)}BBBB`;
  const agora = new Date();
  let n = 0;

  const chamar = async (contaId: string) =>
    chamada.chamarModelo({
      contaId,
      agente: "nina",
      trabalhoId: `t-${sufixo}-${n}`,
      chave: `chamada-${sufixo}-${n++}`,
      recurso: "EQUIPE_RESPOSTA",
      nivel: "RAPIDO",
      plano: await plano.planoDaConta(contaId),
      sistemaFixo: "Responda curto.",
      mensagens: [{ role: "user", content: "Tem azul?" }],
      maxTokens: 50,
      versaoPrompt: "teste",
    });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
      IA_PRECO_ENTRADA_MTOK: "2",
      IA_PRECO_SAIDA_MTOK: "10",
      IA_PRECO_CACHE_LEITURA_MTOK: "0.1",
      IA_PRECO_CACHE_ESCRITA_MTOK: "2.5",
    });
    delete process.env.IA_PROVEDOR_FALSO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    chave = await import("../chavePropria");
    chamada = await import("@/modules/equipeIa/chamada");
    plano = await import("@/modules/equipeIa/plano");
    creditos = await import("@/modules/equipeIa/creditos");
    erros = await import("../erros");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    for (const [contaId, k] of [[contaA, chaveA], [contaB, chaveB]] as const) {
      await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
      await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: agora } });
      await prisma.assinaturaEquipeIa.create({ data: { contaId, plano: "chave-propria", status: "ATIVA", precoContratadoCentavos: 4900, creditosMes: 0, periodoInicio: agora, periodoFim: new Date(agora.getTime() + 30 * 86_400_000) } });
      await chave.salvarChavePropria({ contaId, chave: k, autorId: contaId, limiteMensalDolares: 20, testador: async () => "ATIVA" });
    }
  });

  beforeEach(() => {
    chavesUsadas.length = 0;
    plataformaUsada.vezes = 0;
    falhar.com = null;
  });

  afterAll(async () => {
    const ids = [contaA, contaB];
    await prisma.notification.deleteMany({ where: { userId: { in: ids } } });
    await prisma.passoRastro.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.usoIa.deleteMany({ where: { userId: { in: ids } } });
    await prisma.credencialIaConta.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.assinaturaEquipeIa.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: ids } } });
    await prisma.user.deleteMany({ where: { id: { in: ids } } });
    await prisma.$disconnect();
  });

  it("a chave fica cifrada e nunca volta para a tela", async () => {
    const linha = await prisma.credencialIaConta.findUniqueOrThrow({ where: { contaId: contaA } });
    expect(linha.chaveCifrada).not.toContain("aaaa");
    expect(linha.final).toBe("AAAA");
    expect(JSON.stringify(await chave.situacaoDaChave(contaA))).not.toContain("sk-ant");
  });

  it("a chamada da conta A sai com a chave da A, nunca com a da B nem com a da plataforma", async () => {
    expect((await chamar(contaA)).ok).toBe(true);
    expect((await chamar(contaB)).ok).toBe(true);
    expect(chavesUsadas).toEqual([chaveA, chaveB]);
    expect(plataformaUsada.vezes).toBe(0);
    expect(await prisma.usoIa.count({ where: { userId: contaA, origemChave: "CLIENTE" } })).toBe(1);
  });

  it("com a chave própria, o trabalho não gasta crédito", async () => {
    const resultado = await creditos.cobrarTrabalho(contaA, `t-cobranca-${sufixo}`, "resposta", "EQUIPE_RESPOSTA", await plano.planoDaConta(contaA));
    expect(resultado).toMatchObject({ ok: true, creditos: 0 });
  });

  it("chave recusada pausa a equipe, avisa a loja e nunca cai na chave da plataforma", async () => {
    falhar.com = new erros.IaIndisponivelError("falhou", "FALHA_PROVEDOR", "CREDENCIAL");
    expect((await chamar(contaB)).ok).toBe(false);
    expect((await prisma.credencialIaConta.findUniqueOrThrow({ where: { contaId: contaB } })).situacao).toBe("INVALIDA");
    expect((await prisma.configuracaoEquipeIa.findUniqueOrThrow({ where: { contaId: contaB } })).pausada).toBe(true);
    expect(await prisma.notification.count({ where: { userId: contaB, title: { contains: "recusou a chave" } } })).toBe(1);
    falhar.com = null;
    const depois = await chamar(contaB);
    expect(depois).toMatchObject({ ok: false, motivo: "FALHA" });
    expect(plataformaUsada.vezes).toBe(0);
  });

  it("acima do limite mensal escolhido pela loja, para", async () => {
    await prisma.credencialIaConta.update({ where: { contaId: contaA }, data: { limiteMensalDolarCentavos: 0 } });
    expect(await chamar(contaA)).toMatchObject({ ok: false, motivo: "TETO" });
  });
});
