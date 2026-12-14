import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;
const { indicadoresMock } = vi.hoisted(() => ({ indicadoresMock: vi.fn() }));

vi.unmock("@/lib/prisma");
vi.mock("@/modules/financeiro/relatorios/motor", async (original) => ({ ...(await original<typeof import("@/modules/financeiro/relatorios/motor")>()), calcularIndicadores: indicadoresMock }));

describe.skipIf(!URL_BANCO)("reunião da semana", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let reuniao: typeof import("../reuniao");
  const sufixo = Date.now();
  const contaId = `teste-reuniao-${sufixo}`;
  const agora = new Date();

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, EQUIPE_IA: "1", EQUIPE_IA_CONTAS_LIBERADAS: contaId, EMAIL_PROVEDOR: "console", RATE_LIMIT_BANCO: "0" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    reuniao = await import("../reuniao");
    indicadoresMock.mockResolvedValueOnce({ lucroLiquido: 182_000, faturamento: 900_000 }).mockResolvedValueOnce({ lucroLiquido: 150_000, faturamento: 800_000 });
    await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
    await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora } });
    const trabalho = await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "nina", tipo: "responder_pergunta", origem: "AVISO_ML", chaveIdempotencia: `r1-${sufixo}`, titulo: "Pergunta", status: "CONCLUIDO", concluidoEm: agora } });
    await prisma.trabalhoEquipeIa.create({ data: { contaId, agente: "caio", tipo: "dossie_reclamacao", origem: "AVISO_ML", chaveIdempotencia: `r2-${sufixo}`, titulo: "Reclamação do pedido 123", status: "FALHOU", erro: "ML fora do ar" } });
    await prisma.propostaEquipeIa.createMany({
      data: [
        { contaId, trabalhoId: trabalho.id, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: '"Tem azul?"', depois: { texto: "Tem." }, motivo: "pergunta", status: "EXECUTADA", decididaEm: agora },
        { contaId, trabalhoId: trabalho.id, agente: "nina", tipoAcao: "RESPONDER_PERGUNTA", titulo: '"Faz desconto?"', depois: { texto: "Não." }, motivo: "pergunta", status: "RECUSADA", motivoRecusa: "Prefiro responder eu", decididaEm: agora },
        { contaId, trabalhoId: trabalho.id, agente: "caio", tipoAcao: "RESPONDER_RECLAMACAO", titulo: "Reclamação do pedido 999: produto diferente", depois: { texto: "Olá" }, motivo: "reclamação", status: "ABERTA", expiraEm: new Date(agora.getTime() + 20 * 3_600_000) },
      ],
    });
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId: contaId } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.reuniaoSemanal.deleteMany({ where: { contaId } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId } });
    await prisma.user.deleteMany({ where: { id: contaId } });
    await prisma.$disconnect();
  });

  it("junta o que a equipe fez, o que você decidiu, o lucro, o que falhou e três decisões para a próxima semana", async () => {
    const dados = await reuniao.gerarReuniao(contaId, agora);
    expect(dados.feito.find((f) => f.agente === "nina")).toMatchObject({ feitos: 1, link: "/equipe-ia/agentes/nina" });
    expect(dados.decisoes).toMatchObject({ aprovadas: 1, recusadas: 1 });
    expect(dados.decisoes.motivos).toContain("Prefiro responder eu");
    expect(dados.lucro).toMatchObject({ semanaCentavos: 182_000, anteriorCentavos: 150_000, link: "/financeiro" });
    expect(dados.falhas.itens[0]).toMatchObject({ agente: "caio", titulo: "Reclamação do pedido 123" });
    expect(dados.proximas).toHaveLength(3);
    expect(dados.proximas[0].texto).toContain("Reclamação do pedido 999");
    expect(await prisma.reuniaoSemanal.count({ where: { contaId } })).toBe(1);
    await reuniao.gerarReuniao(contaId, agora);
    expect(await prisma.reuniaoSemanal.count({ where: { contaId } })).toBe(1);
  });

  it("quem não vê custo recebe a reunião sem nenhum real", async () => {
    const linha = await prisma.reuniaoSemanal.findFirstOrThrow({ where: { contaId } });
    const publica = reuniao.reuniaoPublica(linha.dados as unknown as import("../reuniao").DadosDaReuniao, false);
    expect(publica.lucro).toBeNull();
    expect(JSON.stringify(publica)).not.toMatch(/182000|150000|R\$/);
  });
});
