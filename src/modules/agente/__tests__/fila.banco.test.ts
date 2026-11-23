import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("fila do agente no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let fila: typeof import("../fila");
  let cadastro: typeof import("@/modules/cadastro/produtos");
  type Ctx = import("../tipos").ContextoAgente;
  const sufixo = Date.now();
  const donoId = `fila-dono-${sufixo}`;
  let admin: Ctx;
  let compras: Ctx;
  let vendas: Ctx;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    fila = await import("../fila");
    cadastro = await import("@/modules/cadastro/produtos");
    await prisma.user.create({ data: { id: donoId, email: `${donoId}@t.local`, name: "Dona", role: "ADMIN" } });
    admin = { contaId: donoId, userId: donoId, papel: "ADMIN" };
    compras = { contaId: donoId, userId: `${donoId}-c`, papel: "COMPRAS" };
    vendas = { contaId: donoId, userId: `${donoId}-v`, papel: "VENDAS" };

    const conta = await prisma.mercadoLivreAccount.create({
      data: { userId: donoId, mlUserId: `ml-${sufixo}`, accessToken: "x", refreshToken: "y", expiresAt: new Date(), nickname: "loja", siteId: "MLB" },
    });
    const vendeMuito = await prisma.produto.create({ data: { userId: donoId, nome: "Copo Térmico", sku: `COPO-${sufixo}` } });
    const vendePouco = await prisma.produto.create({ data: { userId: donoId, nome: "Tampa Avulsa", sku: `TAMPA-${sufixo}` } });
    ids.vendeMuito = vendeMuito.id;
    ids.vendePouco = vendePouco.id;
    await prisma.produtoMercadoLivre.create({
      data: { mercadoLivreAccountId: conta.id, mlItemId: `MLB${sufixo}`, mlTitle: "Copo Térmico 500ml", mlPrice: 4990, mlAvailableQuantity: 5, mlStatus: "active", produtoId: vendeMuito.id },
    });
    await prisma.produtoMercadoLivre.create({
      data: { mercadoLivreAccountId: conta.id, mlItemId: `MLB${sufixo}9`, mlTitle: "Garrafa Inox Sem Cadastro", mlPrice: 5990, mlAvailableQuantity: 3, mlStatus: "active", mlSold90Days: 4 },
    });
    await prisma.vendaCanal.create({
      data: {
        userId: donoId,
        canal: "MERCADO_LIVRE",
        contaCanalId: conta.id,
        pedidoExternoId: `p-${sufixo}`,
        dataVenda: new Date(),
        status: "PAGA",
        faturamentoBruto: 49900,
        descontoVendedor: 0,
        tarifaVenda: 0,
        freteComprador: 0,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: new Date(),
        itens: { create: { produtoId: vendeMuito.id, anuncioExternoId: `MLB${sufixo}`, titulo: "Copo", quantidade: 10, precoUnitario: 4990, tarifaVenda: 0 } },
      },
    });
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: donoId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("começa pela abertura geral e depois ordena pelo impacto, com impostos e o produto que mais vende no topo", async () => {
    const resultado = await fila.montarFila(admin);
    const chaves = resultado.perguntas.map((p) => p.chave);
    const depoisDaAbertura = chaves.filter((c) => !c.startsWith("abertura-"));
    expect(chaves.slice(0, chaves.length - depoisDaAbertura.length).every((c) => c.startsWith("abertura-"))).toBe(true);
    expect(depoisDaAbertura[0]).toBe("impostos");
    expect(chaves).toContain(`custo:${ids.vendeMuito}`);
    expect(chaves.indexOf(`custo:${ids.vendeMuito}`)).toBeLessThan(chaves.indexOf(`custo:${ids.vendePouco}`));
    expect(chaves.some((c) => c.startsWith("produto-faltando:"))).toBe(true);
    expect(resultado.percentual).toBeGreaterThanOrEqual(0);
    expect(resultado.percentual).toBeLessThan(100);
    const custo = resultado.perguntas.find((p) => p.chave === `custo:${ids.vendeMuito}`)!;
    expect(custo.variaveis.vendas).toBe("vendeu 10 vezes em 30 dias");
  });

  it("filtra por papel: vendas não recebe custo nem impostos, compras não recebe impostos", async () => {
    const deVendas = await fila.montarFila(vendas);
    expect(deVendas.perguntas.some((p) => p.tipo === "custo" || p.tipo === "impostos" || p.tipo === "fornecedor")).toBe(false);
    const deCompras = await fila.montarFila(compras);
    expect(deCompras.perguntas.some((p) => p.tipo === "custo")).toBe(true);
    expect(deCompras.perguntas.some((p) => p.tipo === "impostos")).toBe(false);
  });

  it("pular esconde a pergunta até a data do pulo e a sessão não repete o que já foi feito", async () => {
    const chave = `custo:${ids.vendePouco}`;
    await fila.pularPergunta(admin, chave);
    expect((await fila.montarFila(admin)).perguntas.some((p) => p.chave === chave)).toBe(false);
    const daqui8Dias = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000);
    expect((await fila.chavesPuladas(donoId, daqui8Dias)).has(chave)).toBe(false);
    const semImpostos = await fila.montarFila(admin, new Date(), { jaFeitas: new Set(["impostos"]) });
    expect(semImpostos.perguntas.some((p) => p.chave === "impostos")).toBe(false);
  });

  it("gravar pelo cadastro invalida a fila e a pergunta some", async () => {
    await fila.montarFila(admin);
    await cadastro.definirCustoManual({ contaId: donoId, userId: donoId, papel: "ADMIN", origem: "AGENTE" }, ids.vendeMuito, 1200);
    const depois = await fila.montarFila(admin);
    expect(depois.perguntas.some((p) => p.chave === `custo:${ids.vendeMuito}`)).toBe(false);
  });

  it("apresenta o texto editável com as variáveis e os botões do tipo", async () => {
    const { obterConfiguracaoAgente } = await import("../configuracao");
    const configuracao = await obterConfiguracaoAgente();
    const pergunta = (await fila.montarFila(admin)).perguntas.find((p) => p.tipo === "produto-faltando")!;
    const apresentada = fila.apresentarPergunta(pergunta, configuracao);
    expect(apresentada.texto).toContain("Garrafa Inox Sem Cadastro");
    expect(apresentada.botoes.map((b) => b.id)).toEqual(["sim", "mudar-nome", "nao"]);
    expect(apresentada.texto).not.toMatch(/[—–]/);
  });
});
