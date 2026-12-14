import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

type Rota = (req: NextRequest, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

describe.skipIf(!URL_BANCO)("Equipe IA: uma conta nunca lê nem mexe na outra, e quem não vê custo não recebe custo", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  const sufixo = Date.now();
  const contaA = `teste-iso-a-${sufixo}`;
  const contaB = `teste-iso-b-${sufixo}`;
  const vendasA = `teste-iso-vendas-${sufixo}`;
  const dados: Record<string, { proposta: string; aprendizado: string }> = {};

  async function chamar(rota: string, metodo: string, params: Record<string, string> = {}, corpo?: unknown): Promise<{ status: number; texto: string }> {
    const modulo = (await import(path.resolve(__dirname, "..", rota, "route.ts"))) as Record<string, Rota>;
    const url = rota.replace(/\[(\w+)\]/g, (_, nome: string) => params[nome] ?? nome);
    const requisicao = new NextRequest(`http://localhost/api/equipe-ia/${url}`, {
      method: metodo,
      ...(corpo === undefined ? {} : { body: JSON.stringify(corpo), headers: { "Content-Type": "application/json" } }),
    });
    const resposta = await modulo[metodo](requisicao, { params: Promise.resolve(params) });
    return { status: resposta.status, texto: await resposta.text() };
  }

  function comoUsuario(id: string, contaId: string, role: "ADMIN" | "VENDAS") {
    verifyUserMock.mockResolvedValue({ id, contaId, email: `${id}@teste.local`, role, name: null });
  }

  async function criarConta(contaId: string, marca: string) {
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `iso-${marca}`, titulo: `Pergunta ${marca}`, status: "ESPERANDO_PESSOA" },
    });
    const proposta = await prisma.propostaEquipeIa.create({
      data: {
        contaId,
        trabalhoId: trabalho.id,
        agente: "nina",
        tipoAcao: "RESPONDER_PERGUNTA",
        titulo: `Titulo ${marca}`,
        depois: { texto: `Resposta ${marca}` },
        memoria: [{ rotulo: "Custo", valor: `sobram R$ 9,12 por venda ${marca}` }],
        motivo: "Ficha",
      },
    });
    const aprendizado = await prisma.aprendizadoLoja.create({ data: { contaId, agente: "nina", regra: `Regra ${marca}` } });
    await prisma.eventoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "PROPOSTA", texto: `Evento ${marca}`, propostaId: proposta.id, dados: { custoTexto: `sobram R$ 9,12 ${marca}`, margem: 0.19 } } });
    dados[contaId] = { proposta: proposta.id, aprendizado: aprendizado.id };
  }

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_ESCRITA: "0",
      EQUIPE_IA_CONTAS_LIBERADAS: `${contaA},${contaB}`,
      ML_PROVEDOR_FALSO: "1",
      IA_PROVEDOR_FALSO: "1",
      RATE_LIMIT_BANCO: "0",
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
    await criarConta(contaA, "AAA");
    await criarConta(contaB, "BBB");
    await prisma.user.create({ data: { id: vendasA, email: `${vendasA}@teste.local`, contaId: contaA, role: "VENDAS" } });
  });

  afterAll(async () => {
    const contas = [contaA, contaB];
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.execucaoMl.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.aprendizadoLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.agenteLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.movimentoCreditoIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.loteCreditoIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.subscription.deleteMany({ where: { userId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: vendasA } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("leituras devolvem só a conta de quem pede", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    for (const caminho of ["estado", "eventos", "propostas", "aprendizados", "planos", "acesso", "politicas"]) {
      const resposta = await chamar(caminho, "GET");
      expect({ caminho, status: resposta.status }).toEqual({ caminho, status: 200 });
      expect({ caminho, vazou: resposta.texto.includes("BBB") || resposta.texto.includes(contaB) }).toEqual({ caminho, vazou: false });
    }
    expect((await chamar("propostas/[id]", "GET", { id: dados[contaB].proposta })).status).toBe(404);
  });

  it("decidir, perguntar e ensinar com o id de outra conta não muda nada nela", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    const alvo = dados[contaB].proposta;
    expect((await chamar("propostas/[id]/aprovar", "POST", { id: alvo }, {})).status).toBe(404);
    expect((await chamar("propostas/[id]/recusar", "POST", { id: alvo }, { motivo: "teste" })).status).toBe(404);
    expect((await chamar("propostas/[id]/perguntar", "POST", { id: alvo }, { pergunta: "por quê?" })).status).toBe(404);
    await chamar("propostas/aprovar-varios", "POST", {}, { ids: [alvo] });
    expect((await chamar("aprendizados/[id]", "PATCH", { id: dados[contaB].aprendizado }, { ativa: false })).status).toBe(404);
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: alvo } })).status).toBe("ABERTA");
    expect((await prisma.aprendizadoLoja.findUniqueOrThrow({ where: { id: dados[contaB].aprendizado } })).ativa).toBe(true);
  });

  it("ligar, pausar e configurar mexem só na própria conta", async () => {
    comoUsuario(contaA, contaA, "ADMIN");
    expect((await chamar("agentes/[agente]", "POST", { agente: "nina" }, { ligado: false })).status).toBe(200);
    expect((await chamar("pausa", "POST", {}, { pausada: true })).status).toBe(200);
    expect((await chamar("configuracao", "PATCH", {}, { tom: "FORMAL" })).status).toBe(200);
    const b = await prisma.configuracaoEquipeIa.findUniqueOrThrow({ where: { contaId: contaB } });
    expect(b).toMatchObject({ pausada: false, tom: "ACOLHEDOR" });
    expect((await prisma.agenteLoja.findUniqueOrThrow({ where: { contaId_agente: { contaId: contaB, agente: "nina" } } })).ligado).toBe(true);
    expect((await prisma.configuracaoEquipeIa.findUniqueOrThrow({ where: { contaId: contaA } })).pausada).toBe(true);
    await chamar("pausa", "POST", {}, { pausada: false });
    await chamar("agentes/[agente]", "POST", { agente: "nina" }, { ligado: true });
  });

  it("VENDAS da conta A lê a sala, as propostas e os eventos sem custo nem margem", async () => {
    comoUsuario(vendasA, contaA, "VENDAS");
    for (const caminho of ["estado", "eventos", "propostas", "propostas/[id]", "aprendizados", "politicas", "planos"]) {
      const params: Record<string, string> = caminho === "propostas/[id]" ? { id: dados[contaA].proposta } : {};
      const resposta = await chamar(caminho, "GET", params);
      expect({ caminho, status: resposta.status }).toEqual({ caminho, status: 200 });
      expect({ caminho, custo: /sobram R\$|"margem"|custoTexto/.test(resposta.texto) }).toEqual({ caminho, custo: false });
    }
    comoUsuario(contaA, contaA, "ADMIN");
    expect((await chamar("eventos", "GET")).texto).toContain("sobram R$ 9,12 AAA");
  });
});
