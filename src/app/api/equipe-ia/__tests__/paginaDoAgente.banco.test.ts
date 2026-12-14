import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { verifyUserMock } = vi.hoisted(() => ({ verifyUserMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/helpers/verifyUser", () => ({ verifyUser: verifyUserMock }));

describe.skipIf(!URL_BANCO)("página do agente", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let rota: typeof import("../agentes/[agente]/route");
  const contaId = `teste-pagina-agente-${Date.now()}`;
  const abrir = (agente: string) => rota.GET(new NextRequest(`http://localhost/api/equipe-ia/agentes/${agente}`), { params: Promise.resolve({ agente }) });
  const como = (role: string) => verifyUserMock.mockResolvedValue({ id: contaId, contaId, email: `${contaId}@teste.local`, role, name: null });

  beforeAll(async () => {
    Object.assign(process.env, {
      DATABASE_URL: URL_BANCO,
      EQUIPE_IA: "1",
      EQUIPE_IA_CONTAS_LIBERADAS: contaId,
      ML_PROVEDOR_FALSO: "1",
      RATE_LIMIT_BANCO: "0",
      IA_PRECO_RAPIDO_ENTRADA_MTOK: "0.1",
      IA_PRECO_RAPIDO_SAIDA_MTOK: "0.5",
      IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: "0.01",
      IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: "0.125",
    });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    rota = await import("../agentes/[agente]/route");
    (await import("@/modules/ia/precos")).invalidarTabelaPrecos();
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true } });
    await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date(), aprovadosTotal: 14, aprovadosSemMudanca: 13 } });
    const trabalho = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: "p1", titulo: "Pergunta", status: "CONCLUIDO", concluidoEm: new Date() } });
    await prisma.propostaEquipeIa.create({
      data: { contaId, trabalhoId: trabalho.id, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: '"Tem azul?"', depois: { texto: "Tem sim." }, motivo: "pergunta", status: "RECUSADA", motivoRecusa: "Prefiro responder eu", decididaEm: new Date() },
    });
  });

  afterAll(async () => {
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.agenteLoja.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.subscription.deleteMany({ where: { userId: contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("mostra o agente com 30 dias, o progresso até o Faz com limite e as decisões com motivo", async () => {
    como("ADMIN");
    const resposta = await abrir("nina");
    expect(resposta.status).toBe(200);
    const pagina = await resposta.json();
    expect(pagina.agente.nome).toBe("Nina");
    expect(pagina.serie).toHaveLength(30);
    expect(pagina.agente.progresso).toContain("Faltam 6 aprovadas");
    expect(pagina.decisoes[0]).toMatchObject({ titulo: '"Tem azul?"', resultado: { texto: "recusada" }, motivo: "Prefiro responder eu" });
    expect(pagina.rotinas[0].quando).toBe("a cada 15 min");
    expect(pagina.custoCiclo).not.toBeNull();
  });

  it("quem não vê custo recebe a página sem nenhum real", async () => {
    como("VENDAS");
    const pagina = await (await abrir("nina")).json();
    expect(pagina.custoCiclo).toBeNull();
    expect(pagina.hoje.custoCentavos).toBeNull();
  });

  it("agente fora do plano da loja abre a página dele sem controles, dizendo em qual plano vem", async () => {
    como("ADMIN");
    const pagina = await (await abrir("duda")).json();
    expect(pagina.agente.disponivel).toBe(true);
    expect(pagina.agente.noPlano).toBe(false);
    expect(pagina.agente.planoQueInclui).toBe("Escala");
    expect(pagina.agente.ligado).toBe(false);
    expect(pagina.rotinas).toEqual([]);
  });

  it("agente que não existe responde 404", async () => {
    como("ADMIN");
    expect((await abrir("zeca")).status).toBe(404);
  });
});
