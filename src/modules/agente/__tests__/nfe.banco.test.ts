import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("nota de compra no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let notas: typeof import("../notaDeCompra");
  let sessao: typeof import("../sessao");
  let fila: typeof import("../fila");
  type Ctx = import("../tipos").ContextoAgente;
  const sufixo = Date.now();
  const contaId = `nfe-conta-${sufixo}`;
  let admin: Ctx;
  let copoId: string;
  let tampaId: string;
  const xml = fs.readFileSync(path.join(__dirname, "fixtures", "nfe-3-itens.xml"), "utf8");

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    process.env.IA_PROVEDOR_FALSO = "1";
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    notas = await import("../notaDeCompra");
    sessao = await import("../sessao");
    fila = await import("../fila");
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@t.local`, name: "Loja NF", role: "ADMIN" } });
    admin = { contaId, userId: contaId, papel: "ADMIN" };
    copoId = (await prisma.produto.create({ data: { userId: contaId, nome: "Copo Térmico", sku: `COPO-${sufixo}`, ean: BigInt("7891234567895") } })).id;
    tampaId = (await prisma.produto.create({ data: { userId: contaId, nome: "Tampa de silicone", sku: `TAMPA-${sufixo}` } })).id;
    const fornecedor = await prisma.fornecedor.create({ data: { userId: contaId, nome: "Distribuidora Exemplo", cnpj: "12.345.678/0001-95" } });
    await prisma.produtoFornecedor.create({
      data: { produtoId: tampaId, fornecedorId: fornecedor.id, preco: 0, multiplicador: 1, codigoNoFornecedor: "B-200", principal: true },
    });
  });

  afterAll(async () => {
    await prisma.user.delete({ where: { id: contaId } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it("2 itens casam (EAN e código no fornecedor) e 1 vira pergunta depois de confirmar", async () => {
    const resposta = await notas.processarNotasDeCompra(admin, { sessaoId: null, arquivos: [{ nome: "nota.xml", conteudo: xml, tamanho: xml.length }] });
    expect(resposta.mensagens.some((m) => m.conteudo.startsWith("Achei 3 itens. 2 casaram com seus produtos."))).toBe(true);
    expect(resposta.cartao).not.toBeNull();
    const linhas = resposta.cartao!.itens.flatMap((i) => i.linhas);
    expect(linhas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ rotulo: "Custo por unidade", depois: expect.stringMatching(/12,40/) }),
        expect.objectContaining({ rotulo: "Custo por unidade", depois: expect.stringMatching(/5,00/) }),
        expect.objectContaining({ rotulo: "Itens para eu perguntar depois", depois: expect.stringMatching(/^1 item/) }),
      ])
    );
    expect(await prisma.itemNfePendente.count({ where: { contaId } })).toBe(0);

    await sessao.confirmar(admin, { sessaoId: resposta.sessaoId, propostaId: resposta.cartao!.propostaId });
    expect(await prisma.produto.findUniqueOrThrow({ where: { id: copoId } })).toMatchObject({ custoMedio: 1240, custoOrigem: "MANUAL" });
    expect(await prisma.produto.findUniqueOrThrow({ where: { id: tampaId } })).toMatchObject({ custoMedio: 500 });
    const fornecedores = await prisma.fornecedor.findMany({ where: { userId: contaId } });
    expect(fornecedores).toHaveLength(1);
    const vinculoTampa = await prisma.produtoFornecedor.findFirstOrThrow({ where: { produtoId: tampaId } });
    expect(vinculoTampa).toMatchObject({ preco: 500, multiplicador: 12, codigoNoFornecedor: "B-200" });
    const pendentes = await prisma.itemNfePendente.findMany({ where: { contaId } });
    expect(pendentes).toHaveLength(1);
    expect(pendentes[0]).toMatchObject({ descricao: "PORTA COPOS BAMBU & CORTICA", custoUnitarioCentavos: 800, codigoNoFornecedor: "C-300" });

    const perguntas = await fila.montarFila(admin);
    const vinculo = perguntas.perguntas.find((p) => p.tipo === "vinculo-nfe");
    expect(vinculo?.chave).toBe(`vinculo-nfe:${pendentes[0].id}`);

    const aberta = await sessao.abrirSessao(admin, "BOTAO_TELA", { perguntaChave: vinculo!.chave });
    const proposta = await sessao.responder(admin, {
      sessaoId: aberta.sessaoId,
      perguntaChave: vinculo!.chave,
      resposta: { tipo: "BOTAO", botaoId: "novo" },
      canal: "BOTAO",
    });
    await sessao.confirmar(admin, { sessaoId: aberta.sessaoId, propostaId: proposta.cartao!.propostaId });
    const novo = await prisma.produto.findFirstOrThrow({ where: { userId: contaId, sku: "C-300" }, include: { fornecedores: true } });
    expect(novo).toMatchObject({ nome: "PORTA COPOS BAMBU & CORTICA", custoMedio: 800 });
    expect(novo.fornecedores[0]).toMatchObject({ codigoNoFornecedor: "C-300", principal: true });
    expect(await prisma.itemNfePendente.findUniqueOrThrow({ where: { id: pendentes[0].id } })).toMatchObject({ produtoId: novo.id });
  });

  it("arquivo inválido é recusado e não vira proposta", async () => {
    const invalido = fs.readFileSync(path.join(__dirname, "fixtures", "nfe-com-entidade.xml"), "utf8");
    const resposta = await notas.processarNotasDeCompra(admin, { sessaoId: null, arquivos: [{ nome: "ruim.xml", conteudo: invalido, tamanho: invalido.length }] });
    expect(resposta.cartao).toBeNull();
    expect(resposta.mensagens.some((m) => /Não usei ruim\.xml/.test(m.conteudo))).toBe(true);
  });

  it("papel sem custo não envia nota", async () => {
    await expect(
      notas.processarNotasDeCompra({ ...admin, papel: "VENDAS" }, { sessaoId: null, arquivos: [{ nome: "nota.xml", conteudo: xml, tamanho: xml.length }] })
    ).rejects.toThrow(/permissão/);
  });
});
