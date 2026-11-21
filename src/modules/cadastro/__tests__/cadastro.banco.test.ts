import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("serviços de cadastro no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let produtos: typeof import("../produtos");
  let fornecedores: typeof import("../fornecedores");
  let conta: typeof import("../conta");
  let SemPermissaoError: typeof import("@/lib/permissoes").SemPermissaoError;
  let ErroCadastro: typeof import("../contexto").ErroCadastro;
  type Ctx = import("../contexto").ContextoCadastro;
  const sufixo = Date.now();
  const donoId = `cad-dono-${sufixo}`;
  const outraContaId = `cad-outra-${sufixo}`;
  let admin: Ctx;
  let compras: Ctx;
  let vendas: Ctx;
  let outraConta: Ctx;

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    produtos = await import("../produtos");
    fornecedores = await import("../fornecedores");
    conta = await import("../conta");
    SemPermissaoError = (await import("@/lib/permissoes")).SemPermissaoError;
    ErroCadastro = (await import("../contexto")).ErroCadastro;
    await prisma.user.create({ data: { id: donoId, email: `${donoId}@t.local`, name: "Dona", role: "ADMIN" } });
    await prisma.user.create({ data: { id: outraContaId, email: `${outraContaId}@t.local`, name: "Outra", role: "ADMIN" } });
    admin = { contaId: donoId, userId: donoId, papel: "ADMIN", origem: "TELA" };
    compras = { contaId: donoId, userId: donoId, papel: "COMPRAS", origem: "AGENTE" };
    vendas = { contaId: donoId, userId: donoId, papel: "VENDAS", origem: "AGENTE" };
    outraConta = { contaId: outraContaId, userId: outraContaId, papel: "ADMIN", origem: "TELA" };
  });

  afterAll(async () => {
    for (const id of [donoId, outraContaId]) await prisma.user.delete({ where: { id } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  async function novoProduto(sku: string, extra: Record<string, unknown> = {}) {
    return prisma.produto.create({ data: { userId: donoId, nome: `Produto ${sku}`, sku: `${sku}-${sufixo}`, ...extra } });
  }

  it("custo manual grava origem, data e devolve o antes e o depois", async () => {
    const produto = await novoProduto("CUSTO", { custoMedio: 900, custoOrigem: "BLING_PRODUTO" });
    const resultado = await produtos.definirCustoManual(compras, produto.id, 1240);
    expect(resultado.antes).toMatchObject({ custoMedio: 900, custoOrigem: "BLING_PRODUTO" });
    expect(resultado.depois).toMatchObject({ custoMedio: 1240, custoOrigem: "MANUAL" });
    expect(resultado.depois.custoAtualizadoEm).toEqual(expect.any(String));
    const salvo = await prisma.produto.findUniqueOrThrow({ where: { id: produto.id } });
    expect(salvo.custoMedio).toBe(1240);

    await produtos.restaurarCusto(admin, produto.id, resultado.antes);
    const restaurado = await prisma.produto.findUniqueOrThrow({ where: { id: produto.id } });
    expect(restaurado).toMatchObject({ custoMedio: 900, custoOrigem: "BLING_PRODUTO", custoAtualizadoEm: null });
  });

  it("custo manual preenche o custo das vendas que estavam sem custo", async () => {
    const produto = await novoProduto("RETRO");
    const venda = await prisma.vendaCanal.create({
      data: {
        userId: donoId,
        canal: "MERCADO_LIVRE",
        contaCanalId: `conta-ml-${sufixo}`,
        pedidoExternoId: `pedido-${sufixo}`,
        dataVenda: new Date(),
        status: "PAGA",
        faturamentoBruto: 5000,
        descontoVendedor: 0,
        tarifaVenda: 500,
        freteComprador: 0,
        impostoEstimado: 0,
        adsAtribuido: 0,
        atualizadoNoCanalEm: new Date(),
        itens: {
          create: { produtoId: produto.id, anuncioExternoId: "MLB1", titulo: "Item", quantidade: 2, precoUnitario: 2500, tarifaVenda: 250 },
        },
      },
      include: { itens: true },
    });
    await produtos.definirCustoManual(admin, produto.id, 800);
    const item = await prisma.vendaCanalItem.findUniqueOrThrow({ where: { id: venda.itens[0].id } });
    expect(item.custoUnitario).toBe(800);
  });

  it("recusa custo para quem não vê custo, para kit e para produto de outra conta", async () => {
    const produto = await novoProduto("SEMPERM");
    await expect(produtos.definirCustoManual(vendas, produto.id, 100)).rejects.toBeInstanceOf(SemPermissaoError);
    const kit = await novoProduto("KIT", { isKit: true });
    await expect(produtos.definirCustoManual(admin, kit.id, 100)).rejects.toThrow(/soma dos componentes/);
    await expect(produtos.definirCustoManual(outraConta, produto.id, 100)).rejects.toMatchObject({ status: 404 });
    await expect(produtos.definirCustoManual(admin, produto.id, -1)).rejects.toBeInstanceOf(ErroCadastro);
  });

  it("preço de venda manual marca a origem e pode voltar ao anterior", async () => {
    const produto = await novoProduto("PRECO", { precoVenda: 3990, precoOrigem: "BLING" });
    const resultado = await produtos.definirPrecoVenda(admin, produto.id, 4590);
    expect(resultado.antes).toEqual({ precoVenda: 3990, precoOrigem: "BLING" });
    expect(resultado.depois).toEqual({ precoVenda: 4590, precoOrigem: "MANUAL" });
    await produtos.definirPrecoVenda(admin, produto.id, 3990, { origemPreco: "BLING" });
    expect(await prisma.produto.findUniqueOrThrow({ where: { id: produto.id } })).toMatchObject({ precoVenda: 3990, precoOrigem: "BLING" });
  });

  it("EAN confere o dígito verificador e não repete na conta", async () => {
    const a = await novoProduto("EANA");
    const b = await novoProduto("EANB");
    await expect(produtos.definirEan(admin, a.id, "7891234567890")).rejects.toThrow(/não é válido/);
    const resultado = await produtos.definirEan(admin, a.id, "7891234567895");
    expect(resultado).toMatchObject({ antes: { ean: null }, depois: { ean: "7891234567895" } });
    await expect(produtos.definirEan(admin, b.id, "789-1234-56789-5")).rejects.toMatchObject({ status: 409 });
  });

  it("produto simples nasce com SKU único e só é apagado se ninguém usou", async () => {
    const resultado = await produtos.criarProdutoSimples(compras, {
      nome: "Copo Térmico 500ml",
      sku: `copo-${sufixo}`,
      custoCentavos: 1200,
      precoCentavos: 3990,
    });
    const criado = await prisma.produto.findUniqueOrThrow({ where: { id: resultado.alvoId } });
    expect(criado).toMatchObject({ sku: `COPO-${sufixo}`, custoMedio: 1200, custoOrigem: "MANUAL", precoVenda: 3990, precoOrigem: "MANUAL" });
    await expect(produtos.criarProdutoSimples(admin, { nome: "Outro", sku: `COPO-${sufixo}` })).rejects.toMatchObject({ status: 409 });
    await prisma.estoque.create({
      data: {
        produtoId: criado.id,
        quantidade: 1,
        armazemId: (await prisma.armazem.create({ data: { nome: `A-${sufixo}`, userId: donoId } })).id,
      },
    });
    await expect(produtos.excluirProdutoCriadoSemUso(admin, criado.id)).rejects.toMatchObject({ status: 409 });
    const livre = await produtos.criarProdutoSimples(admin, { nome: "Livre", sku: `livre-${sufixo}` });
    await produtos.excluirProdutoCriadoSemUso(admin, livre.alvoId);
    expect(await prisma.produto.findUnique({ where: { id: livre.alvoId } })).toBeNull();
  });

  it("estoque de segurança e custo de embalagem guardam o valor anterior", async () => {
    const produto = await novoProduto("SEG", { custoEmbalagem: 50 });
    const seguranca = await produtos.definirEstoqueSeguranca(admin, produto.id, 15);
    expect(seguranca).toMatchObject({ antes: { safetyStock: null }, depois: { safetyStock: 15 } });
    const embalagem = await produtos.definirCustoEmbalagem(admin, produto.id, 80);
    expect(embalagem).toMatchObject({ antes: { custoEmbalagem: 50 }, depois: { custoEmbalagem: 80 } });
  });

  it("fornecedor parecido é reaproveitado pelo nome ou pelo CNPJ", async () => {
    const existente = await prisma.fornecedor.create({
      data: { userId: donoId, nome: "Distribuidora Norte Ltda", cnpj: "12.345.678/0001-95" },
    });
    const parecidos = await fornecedores.buscarFornecedoresParecidos(donoId, "distribuidora norte");
    expect(parecidos[0]).toMatchObject({ id: existente.id });
    expect(parecidos[0].nota).toBeLessThanOrEqual(fornecedores.NOTA_MAXIMA_FORNECEDOR_PARECIDO);
    const porNome = await fornecedores.buscarOuCriarFornecedor(compras, "Distribuidora Norte");
    expect(porNome).toEqual({ fornecedor: { id: existente.id, nome: existente.nome }, criado: false });
    const porCnpj = await fornecedores.buscarOuCriarFornecedor(compras, "Nome diferente SA", "12345678000195");
    expect(porCnpj.fornecedor.id).toBe(existente.id);
    const novo = await fornecedores.buscarOuCriarFornecedor(compras, "Atacadão do Sul");
    expect(novo.criado).toBe(true);
    expect(await fornecedores.buscarFornecedoresParecidos(outraContaId, "distribuidora norte")).toEqual([]);
  });

  it("vínculo com fornecedor: primeiro vira principal, prazo em lote e desfazer", async () => {
    const produto = await novoProduto("FORN", { custoMedio: 1000 });
    const outro = await novoProduto("FORN2");
    const norte = await prisma.fornecedor.create({ data: { userId: donoId, nome: `Norte ${sufixo}` } });
    const sul = await prisma.fornecedor.create({ data: { userId: donoId, nome: `Sul ${sufixo}` } });

    const primeiro = await fornecedores.vincularFornecedor(compras, produto.id, { fornecedorId: norte.id, precoCentavos: 12000, multiplicador: 10 });
    expect(primeiro.antes.vinculoId).toBeNull();
    expect(primeiro.depois).toMatchObject({ preco: 12000, multiplicador: 10, principal: true });
    const segundo = await fornecedores.vincularFornecedor(compras, produto.id, { fornecedorId: sul.id });
    expect(segundo.depois).toMatchObject({ principal: false, preco: 1000 });
    await fornecedores.vincularFornecedor(compras, outro.id, { fornecedorId: norte.id });

    const principal = await fornecedores.definirPrincipal(compras, produto.id, sul.id);
    expect(principal).toMatchObject({ antes: { principalFornecedorId: norte.id }, depois: { principalFornecedorId: sul.id } });

    const prazos = await fornecedores.definirPrazo(compras, norte.id, 10, { todosSemPrazo: true });
    expect(prazos.antes.vinculos).toHaveLength(2);
    const comPrazo = await prisma.produtoFornecedor.findMany({ where: { fornecedorId: norte.id } });
    expect(comPrazo.every((v) => v.prazoEntregaDias === 10)).toBe(true);
    await fornecedores.restaurarPrazos(compras, prazos.antes);
    const semPrazo = await prisma.produtoFornecedor.findMany({ where: { fornecedorId: norte.id } });
    expect(semPrazo.every((v) => v.prazoEntregaDias === null)).toBe(true);

    await expect(fornecedores.vincularFornecedor(vendas, produto.id, { fornecedorId: norte.id })).rejects.toBeInstanceOf(SemPermissaoError);
    await expect(fornecedores.vincularFornecedor(outraConta, produto.id, { fornecedorId: norte.id })).rejects.toMatchObject({ status: 404 });
    await fornecedores.desvincularFornecedor(compras, Number(segundo.depois.vinculoId), { principalParaRestaurar: Number(primeiro.depois.vinculoId) });
    const restantes = await prisma.produtoFornecedor.findMany({ where: { produtoId: produto.id } });
    expect(restantes).toHaveLength(1);
    expect(restantes[0]).toMatchObject({ fornecedorId: norte.id, principal: true });
  });

  it("configuração da conta respeita a permissão de cada campo e volta ao valor anterior", async () => {
    await expect(conta.definirImpostos(compras, { aliquota: 0.06 })).rejects.toBeInstanceOf(SemPermissaoError);
    const impostos = await conta.definirImpostos(admin, { aliquota: 0.06, regime: "SIMPLES" });
    expect(impostos.antes).toEqual({ aliquotaImposto: null, regimeTributario: null });
    expect(impostos.depois).toEqual({ aliquotaImposto: 0.06, regimeTributario: "SIMPLES" });
    const prazo = await conta.definirPrazoPadrao(compras, 15);
    expect(prazo).toMatchObject({ antes: { avgDeliveryDaysPadrao: 7 }, depois: { avgDeliveryDaysPadrao: 15 } });
    await conta.definirMetaMensal(admin, 5_000_000);
    await conta.restaurarConfiguracao(admin, { ...impostos.antes, ...prazo.antes });
    const salvo = await prisma.configuracaoGeral.findUniqueOrThrow({ where: { userId: donoId } });
    expect(salvo).toMatchObject({ aliquotaImposto: 0, avgDeliveryDaysPadrao: 7, metaFaturamentoMensal: 5_000_000 });
    await expect(conta.definirPrazoPadrao(admin, 0)).rejects.toBeInstanceOf(ErroCadastro);
  });

  it("despesa fixa vira recorrência com lançamentos e pode ser encerrada", async () => {
    const despesa = await conta.criarDespesaFixa(admin, { descricao: "Aluguel do galpão", valorCentavos: 300000, diaVencimento: 5 });
    expect(despesa.depois).toMatchObject({ categoria: "Ocupação", valor: 300000 });
    const lancamentos = await prisma.lancamentoFinanceiro.count({ where: { recorrenciaId: despesa.alvoId } });
    expect(lancamentos).toBeGreaterThan(0);
    await expect(conta.criarDespesaFixa(compras, { descricao: "Salário", valorCentavos: 100 })).rejects.toBeInstanceOf(SemPermissaoError);
    await conta.encerrarDespesaFixa(admin, despesa.alvoId);
    expect(await prisma.recorrenciaFinanceira.findUnique({ where: { id: despesa.alvoId } })).toBeNull();
  });
});
