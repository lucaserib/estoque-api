import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("Kubo que entrevista no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let sessao: typeof import("../sessao");
  type Ctx = import("../tipos").ContextoAgente;
  const sufixo = Date.now();
  const donoId = `ent-dono-${sufixo}`;
  let admin: Ctx;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    sessao = await import("../sessao");
    await prisma.user.create({ data: { id: donoId, email: `${donoId}@t.local`, name: "Dona", role: "ADMIN" } });
    admin = { contaId: donoId, userId: donoId, papel: "ADMIN" };
    for (const [chave, nome, marca] of [
      ["copo", "Copo Térmico 500ml", "Termix"],
      ["tampa", "Tampa de silicone", null],
      ["garrafa", "Garrafa esportiva", null],
    ] as const) {
      ids[chave] = (await prisma.produto.create({ data: { userId: donoId, nome, sku: `${chave}-${sufixo}`, marca } })).id;
    }
    await prisma.configuracaoGeral.create({ data: { userId: donoId, aliquotaImposto: 0.06 } });
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: donoId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("a resposta sobre fornecedores vira um cartão só com os vínculos, e o fornecedor fica na memória da loja", async () => {
    const aberta = await sessao.abrirSessao(admin, "BOTAO_TELA", { perguntaChave: "abertura-fornecedores" });
    expect(aberta.pergunta?.chave).toBe("abertura-fornecedores");
    const resposta = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: "abertura-fornecedores",
      resposta: { tipo: "TEXTO", texto: "compro copos da norte e tampas da sul" },
      canal: "TEXTO",
    });
    expect(resposta.cartao?.itens.length).toBe(2);
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: resposta.cartao!.propostaId });
    const vinculos = await prisma.produtoFornecedor.findMany({ where: { produtoId: { in: Object.values(ids) } }, include: { fornecedor: true } });
    expect(vinculos.map((v) => [v.produtoId, v.fornecedor.nome]).sort()).toEqual(
      [
        [ids.copo, "Norte"],
        [ids.tampa, "Sul"],
      ].sort()
    );
    const memoria = await prisma.preferenciaLoja.findUnique({ where: { contaId_chave: { contaId: donoId, chave: "fornecedorPreferido" } } });
    expect(memoria?.valor).toMatchObject({ nome: expect.stringMatching(/Norte|Sul/) });
  });

  it("nota de compra e alíquota do mês viram configuração da loja", async () => {
    const aberta = await sessao.abrirSessao(admin, "BOTAO_TELA", { perguntaChave: "abertura-nota" });
    const nota = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: "abertura-nota",
      resposta: { tipo: "BOTAO", botaoId: "tudo" },
      canal: "BOTAO",
    });
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: nota.cartao!.propostaId });
    const preferencia = await prisma.preferenciaLoja.findUnique({ where: { contaId_chave: { contaId: donoId, chave: "notaCompra" } } });
    expect(preferencia?.valor).toEqual({ frete: true, ipi: true, st: true });

    const chave = (await sessao.abrirSessao(admin, "BOTAO_TELA")).pergunta?.chave ?? "";
    const competencia = chave.startsWith("abertura-aliquota:") ? chave.split(":")[1] : null;
    expect(competencia).not.toBeNull();
    const deNovo = await sessao.abrirSessao(admin, "BOTAO_TELA", { perguntaChave: chave });
    const aliquota = await sessao.responder(admin, {
      sessaoId: deNovo.sessaoId,
      perguntaChave: chave,
      resposta: { tipo: "TEXTO", texto: "o contador passou 6,25%" },
      canal: "TEXTO",
    });
    await sessao.confirmar(admin, { sessaoId: deNovo.sessaoId, propostaId: aliquota.cartao!.propostaId });
    const linha = await prisma.aliquotaMensal.findUnique({ where: { userId_competencia: { userId: donoId, competencia: competencia! } } });
    expect(linha).toMatchObject({ aliquota: 0.0625, origem: "CONTADOR" });
  });
});
