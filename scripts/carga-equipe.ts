import fs from "node:fs";
import path from "node:path";

function argumento(nome: string, padrao: number): number {
  const indice = process.argv.indexOf(nome);
  const valor = indice >= 0 ? Number(process.argv[indice + 1]) : NaN;
  return Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : padrao;
}

function bancoDescartavel(url: string): boolean {
  try {
    const endereco = new URL(url);
    return ["localhost", "127.0.0.1", "::1", ""].includes(endereco.hostname) || process.argv.includes("--sou-descartavel");
  } catch {
    return false;
  }
}

function percentil(valores: number[], fracao: number): number {
  if (valores.length === 0) return 0;
  const ordenados = [...valores].sort((a, b) => a - b);
  return ordenados[Math.min(ordenados.length - 1, Math.ceil(fracao * ordenados.length) - 1)];
}

async function emParalelo<T>(itens: T[], limite: number, fazer: (item: T) => Promise<void>): Promise<void> {
  let proximo = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, async () => {
      while (proximo < itens.length) {
        const item = itens[proximo++];
        await fazer(item);
      }
    })
  );
}

async function main() {
  const url = process.env.DATABASE_URL ?? "";
  if (!url || !bancoDescartavel(url)) {
    console.error("Este teste de carga apaga e cria dados. Rode só contra um Postgres descartável (localhost) ou passe --sou-descartavel.");
    process.exit(2);
  }
  Object.assign(process.env, {
    EQUIPE_IA: "1",
    EQUIPE_IA_ESCRITA: "0",
    ML_PROVEDOR_FALSO: "1",
    IA_PROVEDOR_FALSO: "1",
    EMAIL_PROVEDOR: "console",
    EQUIPE_IA_TETO_DIARIO_CENTAVOS: "1000000000",
    EQUIPE_IA_TETO_MENSAL_CENTAVOS: "1000000000",
    IA_PRECO_RAPIDO_ENTRADA_MTOK: process.env.IA_PRECO_RAPIDO_ENTRADA_MTOK ?? "0.1",
    IA_PRECO_RAPIDO_SAIDA_MTOK: process.env.IA_PRECO_RAPIDO_SAIDA_MTOK ?? "0.5",
    IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK: process.env.IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK ?? "0.01",
    IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK: process.env.IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK ?? "0.125",
    IA_PRECO_ENTRADA_MTOK: process.env.IA_PRECO_ENTRADA_MTOK ?? "2",
    IA_PRECO_SAIDA_MTOK: process.env.IA_PRECO_SAIDA_MTOK ?? "10",
    IA_PRECO_CACHE_LEITURA_MTOK: process.env.IA_PRECO_CACHE_LEITURA_MTOK ?? "0.1",
    IA_PRECO_CACHE_ESCRITA_MTOK: process.env.IA_PRECO_CACHE_ESCRITA_MTOK ?? "2.5",
  });
  const lojas = argumento("--lojas", 100);
  const perguntasPorLoja = argumento("--perguntas", 5);
  const processadores = argumento("--processadores", 20);
  const anthropicPorMinuto = argumento("--anthropic-por-minuto", NaN);
  const limiteMinutos = argumento("--minutos", 30);
  const cronSegundos = argumento("--cron-segundos", 60);
  const equipeCompleta = !process.argv.includes("--so-nina");
  const AGENTES_DA_CARGA = equipeCompleta ? (["kubo", "nina", "caio", "duda", "teo", "lia", "beto"] as const) : (["nina"] as const);
  const rodada = `carga-${Date.now()}`;

  const { prisma } = await import("@/lib/prisma");
  const { receberAvisoDePergunta } = await import("@/modules/equipeIa/nina/entrada");
  const { processarFila } = await import("@/modules/equipeIa/fila");
  const { PROCESSADORES } = await import("@/modules/equipeIa/processadores");
  const { rodarRotinas, sincronizarRotinasDaConta } = await import("@/modules/equipeIa/rotinas/cron");

  const { VAZAO_PADRAO } = await import("@/modules/equipeIa/vazao");
  const plataformaAntes = await prisma.configuracaoPlataformaEquipeIa.findUnique({ where: { id: "global" }, select: { vazao: true } });
  const vazao = { ...VAZAO_PADRAO, ...((plataformaAntes?.vazao ?? {}) as Record<string, number>), ...(Number.isFinite(anthropicPorMinuto) ? { anthropicPorMinuto } : {}) };
  await prisma.configuracaoPlataformaEquipeIa.upsert({ where: { id: "global" }, create: { id: "global", ligada: true, liberarTodas: true, vazao }, update: { ligada: true, liberarTodas: true, vazao } });
  await prisma.baldeVazao.deleteMany({});

  console.log(`Criando ${lojas} lojas com ${perguntasPorLoja} perguntas cada e ${AGENTES_DA_CARGA.length} agentes (${rodada})...`);
  const contas = Array.from({ length: lojas }, (_, i) => ({ contaId: `${rodada}-${i}`, contaMlId: `${rodada}-ml-${i}`, item: `MLBCG${i}` }));
  const agora = new Date();
  const lote = <T>(lista: T[], tamanho = 500) => Array.from({ length: Math.ceil(lista.length / tamanho) }, (_, i) => lista.slice(i * tamanho, (i + 1) * tamanho));
  for (const parte of lote(contas)) {
    await prisma.user.createMany({ data: parte.map((c) => ({ id: c.contaId, email: `${c.contaId}@carga.local` })) });
    await prisma.configuracaoEquipeIa.createMany({ data: parte.map((c) => ({ contaId: c.contaId, ligada: true, primeiraVisitaEm: agora, termosAceitosEm: agora })) });
    await prisma.agenteLoja.createMany({
      data: parte.flatMap((c) => AGENTES_DA_CARGA.map((agente) => ({ contaId: c.contaId, agente, ligado: true, nivel: agente === "duda" || agente === "teo" ? ("OBSERVA" as const) : ("SUGERE" as const), ligadoEm: agora }))),
    });
    if (equipeCompleta) {
      await prisma.assinaturaEquipeIa.createMany({
        data: parte.map((c) => ({ contaId: c.contaId, plano: "escala", status: "ATIVA" as const, precoContratadoCentavos: 0, creditosMes: 100_000, periodoInicio: agora, periodoFim: new Date(agora.getTime() + 30 * 86_400_000) })),
      });
    }
    await prisma.mercadoLivreAccount.createMany({
      data: parte.map((c) => ({ id: c.contaMlId, userId: c.contaId, mlUserId: `${c.contaMlId}-v`, accessToken: "x", refreshToken: "x", expiresAt: new Date("2030-01-01"), nickname: c.contaId, siteId: "MLB" })),
    });
    await prisma.produtoMercadoLivre.createMany({ data: parte.map((c) => ({ mercadoLivreAccountId: c.contaMlId, mlItemId: c.item, mlTitle: "Garrafa térmica inox 1 litro", mlPrice: 7990, mlAvailableQuantity: 12, mlStatus: "active" })) });
    await prisma.loteCreditoIa.createMany({
      data: parte.map((c) => ({ contaId: c.contaId, origem: "COMPRA" as const, quantidadeInicial: 10_000, quantidadeRestante: 10_000, validoAte: new Date(Date.now() + 30 * 86_400_000), chaveIdempotencia: `${c.contaId}:creditos`, descricao: "carga" })),
    });
  }
  const perguntas = contas.flatMap((c) =>
    Array.from({ length: perguntasPorLoja }, (_, j) => ({
      contaId: c.contaId,
      mercadoLivreAccountId: c.contaMlId,
      mlQuestionId: String(900_000_000_000 + Number(c.contaId.split("-").pop()) * 1000 + j),
      mlItemId: c.item,
      texto: j % 3 === 0 ? "Tem estoque?" : `Ela mantém o café quente por quanto tempo? (${j})`,
      status: "UNANSWERED",
      criadaNoMlEm: agora,
      textoApagarEm: new Date(Date.now() + 86_400_000),
    }))
  );
  for (const parte of lote(perguntas, 1000)) await prisma.perguntaMl.createMany({ data: parte });

  if (equipeCompleta) {
    console.log("Criando as rotinas de cada agente...");
    await emParalelo(contas, 20, (c) => sincronizarRotinasDaConta(c.contaId, agora));
  }
  const vencimento = new Date();
  const { count: rotinasDevidas } = await prisma.rotinaAgente.updateMany({ where: { contaId: { startsWith: rodada } }, data: { proximaEm: vencimento } });

  const conexoes: number[] = [];
  const [{ xact_commit: commitsAntes }] = await prisma.$queryRaw<{ xact_commit: bigint }[]>`SELECT xact_commit FROM pg_stat_database WHERE datname = current_database()`;
  const amostrar = setInterval(() => {
    prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM pg_stat_activity WHERE datname = current_database()`
      .then(([linha]) => conexoes.push(Number(linha.n)))
      .catch(() => undefined);
  }, 500);

  const inicio = Date.now();
  console.log(`Recebendo ${perguntas.length} avisos e processando com ${processadores} processadores ao mesmo tempo...`);
  let recebendo = true;
  const errosDeAviso: string[] = [];
  const contasDaRodada = contas.map((c) => c.contaId);
  const rodadasDoCron: Array<{ ms: number; enfileiradas: number }> = [];
  let rotinasPendentes = rotinasDevidas > 0;
  const cron = (async () => {
    while (rotinasPendentes && Date.now() - inicio < limiteMinutos * 60_000) {
      const comeco = Date.now();
      const { enfileiradas } = await rodarRotinas(new Date(), contasDaRodada);
      rodadasDoCron.push({ ms: Date.now() - comeco, enfileiradas });
      const restantes = await prisma.rotinaAgente.count({ where: { contaId: { startsWith: rodada }, ativa: true, proximaEm: { lte: vencimento } } });
      if (restantes === 0) rotinasPendentes = false;
      else await new Promise((resolver) => setTimeout(resolver, Math.max(0, cronSegundos * 1000 - (Date.now() - comeco))));
    }
    rotinasPendentes = false;
  })();
  const ingestao = emParalelo(perguntas, 50, async (p) => {
    await receberAvisoDePergunta(p.mercadoLivreAccountId, `/questions/${p.mlQuestionId}`).catch((erro: unknown) => {
      errosDeAviso.push(erro instanceof Error ? erro.message.slice(0, 200) : String(erro));
      return false;
    });
  }).finally(() => {
    recebendo = false;
  });
  const trabalhadores = Array.from({ length: processadores }, async () => {
    for (;;) {
      if (Date.now() - inicio > limiteMinutos * 60_000) return;
      const { processados, falhas } = await processarFila({ processadores: PROCESSADORES, orcamentoMs: 10_000, contas: contasDaRodada });
      if (processados + falhas > 0) continue;
      const pendentes = await prisma.trabalhoEquipeIa.count({ where: { contaId: { startsWith: rodada }, status: { in: ["NA_FILA", "EM_ANDAMENTO"] } } });
      if (!recebendo && !rotinasPendentes && pendentes === 0) return;
      await new Promise((resolver) => setTimeout(resolver, 200));
    }
  });
  await Promise.all([ingestao, cron, ...trabalhadores]);
  const duracaoMs = Date.now() - inicio;
  clearInterval(amostrar);
  const [{ xact_commit: commitsDepois }] = await prisma.$queryRaw<{ xact_commit: bigint }[]>`SELECT xact_commit FROM pg_stat_database WHERE datname = current_database()`;

  const trabalhos = await prisma.trabalhoEquipeIa.findMany({ where: { contaId: { startsWith: rodada }, tipo: "responder_pergunta" }, select: { id: true, status: true, createdAt: true, erro: true } });
  const primeiras = await prisma.propostaEquipeIa.groupBy({ by: ["trabalhoId"], where: { contaId: { startsWith: rodada } }, _min: { createdAt: true } });
  const duracoes = primeiras.flatMap((p) => {
    const trabalho = trabalhos.find((t) => t.id === p.trabalhoId);
    return trabalho && p._min.createdAt ? [(p._min.createdAt.getTime() - trabalho.createdAt.getTime()) / 1000] : [];
  });
  const porStatus = trabalhos.reduce<Record<string, number>>((mapa, t) => ({ ...mapa, [t.status]: (mapa[t.status] ?? 0) + 1 }), {});
  const naVazao = trabalhos.filter((t) => t.status === "NA_FILA" && t.erro?.startsWith("Limite de vazão")).length;
  const perdidos = trabalhos.filter((t) => !["ESPERANDO_PESSOA", "CONCLUIDO", "CANCELADO"].includes(t.status)).length - naVazao;
  const semTrabalho = perguntas.length - trabalhos.length;

  const deRotina = await prisma.trabalhoEquipeIa.findMany({ where: { contaId: { startsWith: rodada }, origem: "ROTINA" }, select: { agente: true, tipo: true, status: true, createdAt: true, updatedAt: true, concluidoEm: true, erro: true } });
  const FINAIS = ["ESPERANDO_PESSOA", "CONCLUIDO", "CANCELADO"];
  const atrasoNaFila = deRotina.map((t) => (t.createdAt.getTime() - vencimento.getTime()) / 1000);
  const terminados = deRotina.filter((t) => FINAIS.includes(t.status));
  const ateTerminar = terminados.map((t) => ((t.concluidoEm ?? t.updatedAt).getTime() - vencimento.getTime()) / 1000);
  const naFilaAteTerminar = terminados.map((t) => ((t.concluidoEm ?? t.updatedAt).getTime() - t.createdAt.getTime()) / 1000);
  const porAgente = deRotina.reduce<Record<string, Record<string, number>>>((mapa, t) => {
    const linha = (mapa[t.agente] ??= {});
    linha[t.status] = (linha[t.status] ?? 0) + 1;
    return mapa;
  }, {});
  const rotinasPerdidas = deRotina.filter((t) => !FINAIS.includes(t.status) && !t.erro?.startsWith("Limite de vazão")).length;
  const rotinasNaoEnfileiradas = await prisma.rotinaAgente.count({ where: { contaId: { startsWith: rodada }, ativa: true, proximaEm: { lte: vencimento } } });
  const primeiroErroDeRotina = deRotina.find((t) => t.erro && !t.erro.startsWith("Limite de vazão"))?.erro?.slice(0, 200);

  const linhas = [
    `# Teste de carga da Equipe IA (${new Date().toISOString().slice(0, 10)})`,
    "",
    `Banco descartável, ML e IA falsos, escrita no ML desligada. Rodada \`${rodada}\`.`,
    "",
    `- Lojas: ${lojas}, perguntas por loja: ${perguntasPorLoja} (${perguntas.length} avisos de uma vez, o pior caso)`,
    `- Processadores ao mesmo tempo: ${processadores} (cada um é uma chamada do cron ou do aviso, com 3 trabalhos em paralelo)`,
    `- Limite de chamadas ao modelo: ${vazao.anthropicPorMinuto} por minuto (configuração da plataforma); tempo máximo da rodada: ${limiteMinutos} min`,
    `- Tempo total: ${(duracaoMs / 1000).toFixed(1)} s, vazão de ${((trabalhos.length / duracaoMs) * 60_000).toFixed(0)} trabalhos por minuto`,
    `- Do aviso à proposta: p50 ${percentil(duracoes, 0.5).toFixed(1)} s, p95 ${percentil(duracoes, 0.95).toFixed(1)} s, máximo ${percentil(duracoes, 1).toFixed(1)} s`,
    `- Trabalhos por situação: ${Object.entries(porStatus).map(([k, v]) => `${k} ${v}`).join(", ")}`,
    `- Ainda na fila esperando o limite de chamadas ao modelo (não perdidos): ${naVazao}`,
    `- Trabalhos perdidos (nem proposta, nem concluído, nem cancelado, nem esperando o limite): ${perdidos}; avisos sem trabalho: ${semTrabalho}; avisos com erro: ${errosDeAviso.length}${errosDeAviso[0] ? ` (primeiro: ${errosDeAviso[0]})` : ""}`,
    `- Conexões no banco: média ${(conexoes.reduce((a, b) => a + b, 0) / Math.max(1, conexoes.length)).toFixed(0)}, máximo ${Math.max(0, ...conexoes)}`,
    `- Transações por segundo no banco: ${(Number(commitsDepois - commitsAntes) / (duracaoMs / 1000)).toFixed(0)}`,
    "",
    equipeCompleta ? `## Rotinas dos ${AGENTES_DA_CARGA.length} agentes, todas vencendo no mesmo minuto` : "## Rotinas: não medidas (--so-nina)",
    "",
    ...(equipeCompleta
      ? [
          `- Rotinas vencidas de uma vez: ${rotinasDevidas}; rodadas do cron (uma a cada ${cronSegundos} s): ${rodadasDoCron.length}, duração média ${(rodadasDoCron.reduce((a, r) => a + r.ms, 0) / Math.max(1, rodadasDoCron.length) / 1000).toFixed(1)} s, máxima ${(Math.max(0, ...rodadasDoCron.map((r) => r.ms)) / 1000).toFixed(1)} s`,
          `- Do vencimento à entrada na fila: p50 ${percentil(atrasoNaFila, 0.5).toFixed(1)} s, p95 ${percentil(atrasoNaFila, 0.95).toFixed(1)} s, máximo ${percentil(atrasoNaFila, 1).toFixed(1)} s`,
          `- Do vencimento ao trabalho terminado: p50 ${percentil(ateTerminar, 0.5).toFixed(1)} s, p95 ${percentil(ateTerminar, 0.95).toFixed(1)} s, máximo ${percentil(ateTerminar, 1).toFixed(1)} s`,
          `- Da entrada na fila ao trabalho terminado: p50 ${percentil(naFilaAteTerminar, 0.5).toFixed(2)} s, p95 ${percentil(naFilaAteTerminar, 0.95).toFixed(2)} s`,
          `- Trabalhos de rotina por agente: ${Object.entries(porAgente).map(([agente, st]) => `${agente} (${Object.entries(st).map(([k, v]) => `${k} ${v}`).join(", ")})`).join("; ")}`,
          `- Rotinas que não entraram na fila: ${rotinasNaoEnfileiradas}; trabalhos de rotina perdidos: ${rotinasPerdidas}${primeiroErroDeRotina ? ` (primeiro erro: ${primeiroErroDeRotina})` : ""}`,
          "",
        ]
      : []),
    "Meta do plano: p95 do aviso à proposta abaixo de 120 s e nenhum trabalho perdido.",
  ];
  const pasta = path.join(process.cwd(), "docs", "avaliacoes");
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, `carga-${new Date().toISOString().slice(0, 10)}.md`);
  fs.writeFileSync(destino, linhas.join("\n") + "\n");
  console.log(linhas.join("\n"));
  console.log(`\nRelatório: ${path.relative(process.cwd(), destino)}`);

  if (process.argv.includes("--limpar")) {
    const filtro = { contaId: { startsWith: rodada } };
    await prisma.passoRastro.deleteMany({ where: filtro });
    await prisma.eventoEquipeIa.deleteMany({ where: filtro });
    await prisma.propostaEquipeIa.deleteMany({ where: filtro });
    await prisma.trabalhoEquipeIa.deleteMany({ where: filtro });
    await prisma.perguntaMl.deleteMany({ where: filtro });
    await prisma.resumoDiarioEquipe.deleteMany({ where: filtro });
    await prisma.usoIa.deleteMany({ where: { userId: { startsWith: rodada } } });
    await prisma.movimentoCreditoIa.deleteMany({ where: filtro });
    await prisma.loteCreditoIa.deleteMany({ where: filtro });
    await prisma.reservaOrcamentoIa.deleteMany({ where: filtro });
    await prisma.orcamentoIaConta.deleteMany({ where: filtro });
    await prisma.rotinaAgente.deleteMany({ where: filtro });
    await prisma.assinaturaEquipeIa.deleteMany({ where: filtro });
    await prisma.sinalLoja.deleteMany({ where: filtro }).catch(() => undefined);
    await prisma.pedidoEntreAgentes.deleteMany({ where: filtro }).catch(() => undefined);
    await prisma.tarefa.deleteMany({ where: filtro }).catch(() => undefined);
    await prisma.execucaoMl.deleteMany({ where: filtro }).catch(() => undefined);
    await prisma.agenteLoja.deleteMany({ where: filtro });
    await prisma.configuracaoEquipeIa.deleteMany({ where: filtro });
    await prisma.produtoMercadoLivre.deleteMany({ where: { mercadoLivreAccountId: { startsWith: rodada } } });
    await prisma.mercadoLivreAccount.deleteMany({ where: { id: { startsWith: rodada } } });
    await prisma.notification.deleteMany({ where: { userId: { startsWith: rodada } } });
    await prisma.subscription.deleteMany({ where: { userId: { startsWith: rodada } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: rodada } } });
    console.log("Dados da rodada apagados.");
  }
  await prisma.$disconnect();
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.stack ?? erro.message : erro);
  process.exit(1);
});
