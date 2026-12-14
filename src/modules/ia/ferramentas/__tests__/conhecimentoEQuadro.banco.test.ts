import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("ferramentas de conhecimento e do quadro da loja", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let registro: typeof import("../registro");
  const sufixo = Date.now();
  const contaA = `teste-ferr-a-${sufixo}`;
  const contaB = `teste-ferr-b-${sufixo}`;
  const contexto = (contaId: string, papel: "ADMIN" | "VENDAS" = "ADMIN") => ({ contaId, userId: contaId, papel, podeVerCusto: papel === "ADMIN", agora: new Date() });

  beforeAll(async () => {
    process.env.DATABASE_URL = URL_BANCO;
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    registro = await import("../registro");
    for (const id of [contaA, contaB]) await prisma.user.create({ data: { id, email: `${id}@teste.local` } });
    await prisma.documentoConhecimento.create({ data: { contaId: contaA, camada: "MEMORIA_LOJA", origemTipo: "TESTE", origemId: `a-${sufixo}`, titulo: "Política de troca", texto: "Trocamos em até 7 dias." } });
    await prisma.documentoConhecimento.create({ data: { contaId: contaB, camada: "MEMORIA_LOJA", origemTipo: "TESTE", origemId: `b-${sufixo}`, titulo: "Política de troca", texto: "Troca só com defeito, em 30 dias." } });
    await prisma.pedidoEntreAgentes.create({ data: { contaId: contaA, de: "nina", para: "lia", tipo: "FICHA_INCOMPLETA", dados: { mlItemId: "MLB1", atributo: "voltagem", perguntasIguais: 3 }, motivo: "três perguntas", chave: `p-${sufixo}`, status: "PARA_PESSOA" } });
    await prisma.pedidoEntreAgentes.create({ data: { contaId: contaB, de: "beto", para: "duda", tipo: "NAO_BAIXAR_PRECO", dados: { mlItemId: "MLBB", coberturaDias: 3 }, motivo: "outra loja", chave: `pb-${sufixo}`, status: "ABERTO" } });
    await prisma.sinalLoja.create({ data: { contaId: contaA, tipo: "COBERTURA_CURTA", origem: "beto", chave: `s-${sufixo}`, dados: { mlItemId: "MLB1", coberturaDias: 4 }, validoAte: new Date(Date.now() + 86_400_000) } });
  });

  afterAll(async () => {
    const contas = [contaA, contaB];
    await prisma.documentoConhecimento.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.sinalLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("buscar_conhecimento acha a memória da própria loja e nunca a da outra", async () => {
    const resultado = await registro.executarFerramenta("buscar_conhecimento", { consulta: "como é a troca", onde: "loja" }, contexto(contaA));
    expect(resultado.erro).toBe(false);
    expect(resultado.conteudo).toContain("7 dias");
    expect(resultado.conteudo).not.toContain("30 dias");
  });

  it("quadro_da_loja mostra os pedidos e sinais da própria loja", async () => {
    const resultado = await registro.executarFerramenta("quadro_da_loja", {}, contexto(contaA));
    expect(resultado.erro).toBe(false);
    expect(resultado.conteudo).toContain("FICHA_INCOMPLETA");
    expect(resultado.conteudo).toContain("COBERTURA_CURTA");
    expect(resultado.conteudo).not.toContain("NAO_BAIXAR_PRECO");
  });

  it("as duas ferramentas existem para VENDAS e entram na lista do modelo", () => {
    const nomes = registro.ferramentasDoPapel("VENDAS").map((f) => f.nome);
    expect(nomes).toEqual(expect.arrayContaining(["buscar_conhecimento", "quadro_da_loja"]));
  });
});
