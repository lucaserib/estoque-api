import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const URL_BANCO = process.env.TESTE_BANCO_URL;

vi.unmock("@/lib/prisma");

describe.skipIf(!URL_BANCO)("quadro da loja no Postgres", () => {
  let prisma: typeof import("@/lib/prisma").prisma;
  let pedidos: typeof import("../pedidos");
  let sinais: typeof import("../sinais");
  let sala: typeof import("../../sala");
  let roteador: typeof import("../roteador");
  let decisoes: typeof import("../../decisoes");
  const sufixo = Date.now();
  const contaA = `teste-quadro-a-${sufixo}`;
  const contaB = `teste-quadro-b-${sufixo}`;
  const delegar = (contaId: string, para: string, chave: string, extra: Record<string, unknown> = {}) => ({
    contaId,
    de: "kubo",
    para,
    tipo: "DELEGAR",
    dados: { instrucao: "responda as perguntas de hoje" },
    motivo: "ordem do dono",
    profundidade: 1,
    chave: `${chave}-${sufixo}`,
    ...extra,
  });

  beforeAll(async () => {
    Object.assign(process.env, { DATABASE_URL: URL_BANCO, EQUIPE_IA: "1", EQUIPE_IA_CONTAS_LIBERADAS: `${contaA},${contaB}`, EMAIL_PROVEDOR: "console" });
    vi.resetModules();
    prisma = (await import("@/lib/prisma")).prisma;
    pedidos = await import("../pedidos");
    sinais = await import("../sinais");
    sala = await import("../../sala");
    roteador = await import("../roteador");
    decisoes = await import("../../decisoes");
    for (const contaId of [contaA, contaB]) {
      await prisma.user.create({ data: { id: contaId, email: `${contaId}@teste.local` } });
      await prisma.configuracaoEquipeIa.create({ data: { contaId, ligada: true, primeiraVisitaEm: new Date(), termosAceitosEm: new Date() } });
      await prisma.agenteLoja.create({ data: { contaId, agente: "nina", ligado: true, nivel: "SUGERE", ligadoEm: new Date() } });
    }
  });

  afterAll(async () => {
    const contas = [contaA, contaB];
    await prisma.notification.deleteMany({ where: { userId: { in: contas } } });
    await prisma.eventoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.propostaEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.trabalhoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.pedidoEntreAgentes.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.sinalLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.agenteLoja.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.configuracaoEquipeIa.deleteMany({ where: { contaId: { in: contas } } });
    await prisma.user.deleteMany({ where: { id: { in: contas } } });
    await prisma.$disconnect();
  });

  it("tipo fora do catálogo é recusado e não grava nada", async () => {
    expect(await pedidos.pedirAoAgente(delegar(contaA, "nina", "inventado", { tipo: "INVENTADO" }))).toEqual({ status: "RECUSADO", pedidoId: null });
    expect(await pedidos.pedirAoAgente(delegar(contaA, "nina", "rota", { de: "beto" }))).toEqual({ status: "RECUSADO", pedidoId: null });
    expect(await pedidos.pedirAoAgente(delegar(contaA, "nina", "dados", { dados: { instrucao: "" } }))).toEqual({ status: "RECUSADO", pedidoId: null });
    expect(await prisma.pedidoEntreAgentes.count({ where: { contaId: contaA } })).toBe(0);
  });

  it("pedido com profundidade 4 é recusado", async () => {
    expect(await pedidos.pedirAoAgente(delegar(contaA, "nina", "fundo", { profundidade: 4 }))).toEqual({ status: "RECUSADO", pedidoId: null });
  });

  it("pedido aceito vira um trabalho do agente, e o mesmo pedido duas vezes vira um só", async () => {
    const primeiro = await pedidos.pedirAoAgente(delegar(contaA, "nina", "aceito"));
    const segundo = await pedidos.pedirAoAgente(delegar(contaA, "nina", "aceito"));
    expect(primeiro.status).toBe("ACEITO");
    expect(segundo).toEqual(primeiro);
    expect(await prisma.pedidoEntreAgentes.count({ where: { contaId: contaA, chave: `aceito-${sufixo}` } })).toBe(1);
    const trabalhos = await prisma.trabalhoEquipeIa.findMany({ where: { contaId: contaA, chaveIdempotencia: `pedido:${primeiro.pedidoId}` } });
    expect(trabalhos).toHaveLength(1);
    expect(trabalhos[0]).toMatchObject({ agente: "nina", tipo: "buscar_perguntas", origem: "ORDEM" });
  });

  it("pedido para agente desligado vira PARA_PESSOA e aparece em Esperando você", async () => {
    const resultado = await pedidos.pedirAoAgente({
      contaId: contaA,
      de: "nina",
      para: "lia",
      tipo: "FICHA_INCOMPLETA",
      dados: { mlItemId: "MLB123", atributo: "voltagem", perguntasIguais: 3 },
      motivo: "três perguntas sobre voltagem",
      profundidade: 1,
      chave: `ficha-${sufixo}`,
    });
    expect(resultado.status).toBe("PARA_PESSOA");
    const pedido = await prisma.pedidoEntreAgentes.findUniqueOrThrow({ where: { id: resultado.pedidoId! } });
    expect(pedido.propostaId).not.toBeNull();
    const esperando = await sala.listarPropostas(contaA, "ADMIN", true);
    const item = esperando.find((p) => p.id === pedido.propostaId);
    expect(item).toMatchObject({ tipoAcao: "PEDIDO_PARA_PESSOA", agente: "nina" });
    expect(item?.titulo).toContain("voltagem");
  });

  const pedidoParaPessoa = async (chave: string) => {
    const resultado = await pedidos.pedirAoAgente({
      contaId: contaA,
      de: "nina",
      para: "lia",
      tipo: "FICHA_INCOMPLETA",
      dados: { mlItemId: "MLB124", atributo: "material", perguntasIguais: 3 },
      motivo: "três perguntas sobre material",
      profundidade: 1,
      chave: `${chave}-${sufixo}`,
    });
    return prisma.pedidoEntreAgentes.findUniqueOrThrow({ where: { id: resultado.pedidoId! } });
  };
  const dono = { id: contaA, role: "ADMIN" as const };

  it("Feito num pedido para você fecha o pedido, a proposta e o trabalho, uma vez só", async () => {
    const pedido = await pedidoParaPessoa("feito");
    const resultado = await decisoes.aprovar({ contaId: contaA, propostaId: pedido.propostaId!, autor: dono });
    expect(resultado.status).toBe("FEITO");
    const proposta = await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: pedido.propostaId! } });
    expect(proposta).toMatchObject({ status: "APROVADA", decididaPorId: contaA });
    expect((await prisma.pedidoEntreAgentes.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe("RESOLVIDO");
    expect((await prisma.trabalhoEquipeIa.findUniqueOrThrow({ where: { id: proposta.trabalhoId } })).status).toBe("CONCLUIDO");
    expect((await decisoes.aprovar({ contaId: contaA, propostaId: pedido.propostaId!, autor: dono })).status).toBe("REPETIDA");
    expect(await prisma.execucaoMl.count({ where: { propostaId: pedido.propostaId! } })).toBe(0);
  });

  it("Dispensar um pedido para você recusa a proposta e o pedido, com o motivo", async () => {
    const pedido = await pedidoParaPessoa("dispensar");
    const resultado = await decisoes.recusar(contaA, pedido.propostaId!, dono, "Não vou mexer agora");
    expect(resultado.status).toBe("RECUSADA");
    expect((await prisma.propostaEquipeIa.findUniqueOrThrow({ where: { id: pedido.propostaId! } })).motivoRecusa).toBe("Não vou mexer agora");
    expect((await prisma.pedidoEntreAgentes.findUniqueOrThrow({ where: { id: pedido.id } })).status).toBe("RECUSADO");
  });

  it("pedido e sinal de outra conta nunca são lidos", async () => {
    await pedidos.pedirAoAgente(delegar(contaB, "nina", "da-b"));
    await sinais.publicarSinal(contaB, { tipo: "COBERTURA_CURTA", origem: "beto", chave: `cob-b-${sufixo}`, dados: { mlItemId: "MLBB" } });
    expect((await pedidos.pedidosDaConta(contaA)).some((p) => p.chave.startsWith("da-b"))).toBe(false);
    expect(await sinais.sinaisValidos(contaA, "COBERTURA_CURTA")).toHaveLength(0);
    expect(await sinais.sinaisValidos(contaB, "COBERTURA_CURTA")).toHaveLength(1);
  });

  it("sinal repetido atualiza o mesmo registro e sinal vencido não é lido", async () => {
    const chave = `cob-a-${sufixo}`;
    await sinais.publicarSinal(contaA, { tipo: "COBERTURA_CURTA", origem: "beto", chave, dados: { coberturaDias: 9 } });
    await sinais.publicarSinal(contaA, { tipo: "COBERTURA_CURTA", origem: "beto", chave, dados: { coberturaDias: 7 } });
    const validos = await sinais.sinaisValidos(contaA, "COBERTURA_CURTA");
    expect(validos).toHaveLength(1);
    expect(validos[0].dados).toEqual({ coberturaDias: 7 });
    await sinais.publicarSinal(contaA, { tipo: "RUPTURA_PREVISTA", origem: "beto", chave: `velho-${sufixo}`, dados: {}, validoAte: new Date(Date.now() - 1000) });
    expect(await sinais.sinaisValidos(contaA, "RUPTURA_PREVISTA")).toHaveLength(0);
  });

  it("o sinal vai só para o agente ligado que tem o gatilho", async () => {
    const sinal = await sinais.publicarSinal(contaA, { tipo: "PERGUNTA_REPETIDA", origem: "nina", chave: `rep-${sufixo}`, dados: { mlItemId: "MLB9" } });
    const agenteDeTeste = (id: "nina" | "caio") => ({
      id,
      gatilhos: ["PERGUNTA_REPETIDA" as const],
      aoSinal: () => ({ tipo: "buscar_perguntas", origem: "SISTEMA" as const, chave: `sinal:${id}:${sinal.id}`, titulo: "olhar repetidas" }),
    });
    const criados = await roteador.rotearSinal(sinal, [agenteDeTeste("nina"), agenteDeTeste("caio")]);
    expect(criados.map((t) => t.agente)).toEqual(["nina"]);
    expect(await prisma.trabalhoEquipeIa.count({ where: { contaId: contaA, chaveIdempotencia: { startsWith: "sinal:" } } })).toBe(1);
  });
});
