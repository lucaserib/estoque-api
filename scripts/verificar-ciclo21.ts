import "./diagnostico-ciclo19-env";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { decryptToken } from "@/lib/tokenCrypto";
import { fetchMlWithBackoff } from "@/lib/mlFetch";
import { removerChavesSensiveis, removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import { creditosPrevistosNoMes, resumirVolumePerguntas, type PerguntaParaVolume } from "@/modules/equipeIa/diagnostico/volume";

const ML = "https://api.mercadolibre.com";
const RAIZ = process.cwd();
const PASTA = path.join(RAIZ, "docs", "diagnosticos");
const DIAS = 90;
const DIA_MS = 24 * 60 * 60 * 1000;

function argumento(nome: string): string | null {
  const indice = process.argv.indexOf(nome);
  return indice >= 0 ? process.argv[indice + 1] ?? null : null;
}

interface Sonda {
  item: string;
  caminho: string;
  status: number | null;
  chaves: string[];
  observacao: string;
}

const sondas: Sonda[] = [];

async function obter(caminho: string, token: string, extras: Record<string, string> = {}): Promise<{ status: number; corpo: unknown }> {
  const resposta = await fetchMlWithBackoff(`${ML}${caminho}`, {
    method: "GET",
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...extras },
  });
  const texto = await resposta.text();
  try {
    return { status: resposta.status, corpo: JSON.parse(texto) };
  } catch {
    return { status: resposta.status, corpo: texto.slice(0, 300) };
  }
}

function chavesDe(corpo: unknown): string[] {
  const limpo = removerChavesSensiveis(corpo);
  return limpo && typeof limpo === "object" && !Array.isArray(limpo) ? Object.keys(limpo as Record<string, unknown>).slice(0, 25) : [];
}

function mensagemDeErro(corpo: unknown): string {
  if (corpo && typeof corpo === "object") {
    const registro = corpo as Record<string, unknown>;
    return removerSegredosDoTexto(String(registro.message ?? registro.error ?? "")).slice(0, 160);
  }
  return removerSegredosDoTexto(String(corpo ?? "")).slice(0, 160);
}

async function sondar(item: string, caminho: string, token: string, extras: Record<string, string> = {}, observar?: (corpo: unknown) => string) {
  try {
    const { status, corpo } = await obter(caminho, token, extras);
    const observacao = status >= 400 ? mensagemDeErro(corpo) : observar ? observar(corpo) : "";
    sondas.push({ item, caminho: caminho.replace(/\d{6,}/g, "{id}"), status, chaves: status < 400 ? chavesDe(corpo) : [], observacao });
    return { status, corpo };
  } catch (erro) {
    sondas.push({ item, caminho: caminho.replace(/\d{6,}/g, "{id}"), status: null, chaves: [], observacao: removerSegredosDoTexto(String(erro)).slice(0, 160) });
    return { status: 0, corpo: null };
  }
}

function lista(corpo: unknown, chave: string): Record<string, unknown>[] {
  const valor = corpo && typeof corpo === "object" ? (corpo as Record<string, unknown>)[chave] : null;
  return Array.isArray(valor) ? (valor as Record<string, unknown>[]) : [];
}

async function perguntasDoPeriodo(token: string, sellerId: string, desde: Date): Promise<PerguntaParaVolume[]> {
  const perguntas: PerguntaParaVolume[] = [];
  for (let offset = 0; offset < 5000; offset += 50) {
    const { status, corpo } = await obter(
      `/questions/search?seller_id=${sellerId}&api_version=4&sort_fields=date_created&sort_types=DESC&limit=50&offset=${offset}`,
      token
    );
    if (status >= 400) break;
    const pagina = lista(corpo, "questions");
    for (const pergunta of pagina) {
      const criadaEm = String(pergunta.date_created ?? "");
      if (!criadaEm || new Date(criadaEm).getTime() < desde.getTime()) return perguntas;
      const resposta = pergunta.answer as Record<string, unknown> | null;
      perguntas.push({ criadaEm, respondidaEm: resposta?.date_created ? String(resposta.date_created) : null });
    }
    if (pagina.length < 50) break;
  }
  return perguntas;
}

async function main() {
  const prisma = new PrismaClient();
  const agora = new Date();
  const desde = new Date(agora.getTime() - DIAS * DIA_MS);
  const contaEscolhida = argumento("--conta-ml");

  const leitura = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const contas = await tx.mercadoLivreAccount.findMany({
        where: { isActive: true },
        select: { id: true, userId: true, mlUserId: true, nickname: true, siteId: true, accessToken: true, expiresAt: true },
      });
      const conta = contaEscolhida
        ? contas.find((c) => c.id === contaEscolhida || c.nickname.toLowerCase() === contaEscolhida.toLowerCase())
        : contas.find((c) => /leap/i.test(c.nickname));
      if (!conta) throw new Error(`Conta do Mercado Livre não encontrada. Contas ativas: ${contas.length}`);
      const anunciosAtivos = await tx.produtoMercadoLivre.count({ where: { mercadoLivreAccountId: conta.id, mlStatus: "active" } });
      const pedidos = await tx.vendaCanal.count({ where: { contaCanalId: conta.id, dataVenda: { gte: desde } } });
      const pacotes = await tx.vendaCanal.findMany({
        where: { contaCanalId: conta.id, dataVenda: { gte: desde } },
        orderBy: { dataVenda: "desc" },
        select: { pacoteExternoId: true, pedidoExternoId: true },
        take: 40,
      });
      const itens = await tx.produtoMercadoLivre.findMany({
        where: { mercadoLivreAccountId: conta.id, mlStatus: "active" },
        orderBy: { updatedAt: "desc" },
        select: { mlItemId: true },
        take: 3,
      });
      return { conta, anunciosAtivos, pedidos, pacotes, itens };
    },
    { timeout: 60_000, maxWait: 30_000 }
  );
  await prisma.$disconnect();

  const { conta, anunciosAtivos, pedidos, pacotes, itens } = leitura;
  if (conta.expiresAt.getTime() < Date.now() + 2 * 60 * 1000) {
    console.error("O token do Mercado Livre desta conta está vencido. A verificação não renova token. Abra o Skubo para o app renovar e rode de novo.");
    process.exit(2);
  }
  const token = decryptToken(conta.accessToken);
  const seller = conta.mlUserId;
  const appId = process.env.ML_CLIENT_ID?.trim() ?? "";

  await sondar("1. Permissões do app", `/applications/${appId}`, token, {}, (c) => {
    const corpo = c as Record<string, unknown>;
    return `scopes: ${JSON.stringify(corpo.scopes ?? corpo.permissions ?? null)}`.slice(0, 300);
  });
  await sondar("1. Usuário do token", `/users/me`, token);

  const semResposta = await sondar("2. Perguntas sem resposta", `/questions/search?seller_id=${seller}&api_version=4&status=UNANSWERED&limit=50`, token, {}, (c) => `total: ${String((c as Record<string, unknown>).total ?? "?")}`);
  const primeira = lista(semResposta.corpo, "questions")[0];
  if (primeira?.id) await sondar("2. Detalhe da pergunta", `/questions/${String(primeira.id)}?api_version=4`, token);

  const pacote = pacotes.find((p) => p.pacoteExternoId)?.pacoteExternoId ?? pacotes[0]?.pedidoExternoId ?? null;
  let mensagensNosPacotes = 0;
  let pacotesLidos = 0;
  if (pacote) {
    await sondar("3. Mensagens do pacote", `/messages/packs/${pacote}/sellers/${seller}?tag=post_sale&mark_as_read=false`, token, {}, (c) => {
      const corpo = c as Record<string, unknown>;
      return `conversation_status: ${JSON.stringify(corpo.conversation_status ?? null)}`.slice(0, 300);
    });
    await sondar("3. Motivos de contato", `/messages/action_guide/packs/${pacote}`, token);
    await sondar("3. Mensagens disponíveis", `/messages/action_guide/packs/${pacote}/caps_available`, token);
  }
  for (const p of pacotes.slice(0, 20)) {
    const id = p.pacoteExternoId ?? p.pedidoExternoId;
    const { status, corpo } = await obter(`/messages/packs/${id}/sellers/${seller}?tag=post_sale&mark_as_read=false`, token);
    if (status >= 400) continue;
    pacotesLidos += 1;
    mensagensNosPacotes += lista(corpo, "messages").length;
  }

  const reclamacoes = await sondar(
    "4. Reclamações",
    `/post-purchase/v1/claims/search?player_role=respondent&player_user_id=${seller}&limit=50`,
    token,
    {},
    (c) => `total: ${JSON.stringify((c as Record<string, unknown>).paging ?? null)}`
  );
  const reclamacao = lista(reclamacoes.corpo, "data")[0];
  if (reclamacao?.id) {
    const id = String(reclamacao.id);
    await sondar("4. Detalhe da reclamação", `/post-purchase/v1/claims/${id}`, token, {}, (c) => {
      const players = lista(c, "players");
      return `available_actions: ${JSON.stringify(players.map((p) => p.available_actions ?? null))}`.slice(0, 300);
    });
    await sondar("4. Resoluções esperadas", `/post-purchase/v1/claims/${id}/expected-resolutions`, token);
    await sondar("4. Histórico", `/post-purchase/v1/claims/${id}/status_history`, token);
    await sondar("4. Devoluções", `/post-purchase/v2/claims/${id}/returns`, token);
  }
  const reclamacoesNoPeriodo = lista(reclamacoes.corpo, "data").filter(
    (r) => r.date_created && new Date(String(r.date_created)).getTime() >= desde.getTime()
  ).length;

  await sondar("5. Sugestões de preço", `/suggestions/user/${seller}/items`, token);
  for (const item of itens) {
    await sondar("5. Detalhe da sugestão", `/suggestions/items/${item.mlItemId}/details`, token);
    await sondar("5. Preço para ganhar", `/items/${item.mlItemId}/price_to_win?version=v2`, token);
    await sondar("5. Automatização de preço", `/pricing-automation/items/${item.mlItemId}/automation`, token);
    await sondar("5. Promoções do item", `/seller-promotions/items/${item.mlItemId}?app_version=v2`, token);
    await sondar("6. Visitas", `/visits/items?ids=${item.mlItemId}`, token);
    await sondar("6. Avaliações", `/reviews/item/${item.mlItemId}`, token);
  }
  const primeiroItem = itens[0]?.mlItemId;
  if (primeiroItem) {
    const detalhe = await obter(`/items/${primeiroItem}`, token);
    const categoria = (detalhe.corpo as Record<string, unknown> | null)?.category_id;
    if (categoria) await sondar("6. Mais vendidos da categoria", `/highlights/${conta.siteId}/category/${String(categoria)}`, token);
  }

  await sondar("7. Anunciante do Mercado Ads", `/advertising/advertisers?product_id=PADS`, token, { "Api-Version": "1" });

  const perguntas = await perguntasDoPeriodo(token, seller, desde);
  const volume = resumirVolumePerguntas(perguntas, DIAS);
  const mensagensPorDia = pacotesLidos > 0 ? ((mensagensNosPacotes / pacotesLidos) * pedidos) / DIAS : 0;
  const previsto = creditosPrevistosNoMes(
    { perguntasPorDia: volume.porDia, mensagensPorDia, reclamacoesPorMes: (reclamacoesNoPeriodo / DIAS) * 30, ordensPorDia: 2 },
    { resposta: 1, ordem: 5, dossie: 5 }
  );

  const linhas = [
    `# Verificação do Ciclo 21 (${agora.toISOString().slice(0, 10)})`,
    "",
    "Somente leitura: transação READ ONLY no banco, só GET no Mercado Livre, token não renovado. Sem texto de comprador.",
    "",
    "## Sondas",
    "",
    "| Item | Caminho | Status | Chaves | Observação |",
    "|---|---|---|---|---|",
    ...sondas.map((s) => `| ${s.item} | \`${s.caminho}\` | ${s.status ?? "falhou"} | ${s.chaves.join(", ")} | ${s.observacao.replace(/\|/g, "/")} |`),
    "",
    `## Volume dos últimos ${DIAS} dias (só contagens)`,
    "",
    `- Anúncios ativos: ${anunciosAtivos}`,
    `- Pedidos: ${pedidos}`,
    `- Perguntas: ${volume.total} (${volume.porDia} por dia), sem resposta: ${volume.semResposta}, fora do horário comercial: ${volume.foraDoHorarioComercial}`,
    `- Tempo até a resposta: mediana ${volume.medianaMinutosAteResposta ?? "-"} min, 90% em até ${volume.p90MinutosAteResposta ?? "-"} min`,
    `- Perguntas por hora (0h a 23h, horário de Brasília): ${volume.porHora.join(", ")}`,
    `- Mensagens por pedido (amostra de ${pacotesLidos} pacotes): ${pacotesLidos ? (mensagensNosPacotes / pacotesLidos).toFixed(2) : "-"}`,
    `- Reclamações na primeira página da busca dentro do período: ${reclamacoesNoPeriodo}`,
    `- Créditos previstos por mês com a tabela do plano (resposta 1, dossiê 5, duas ordens ao Kubo por dia): ${previsto}`,
  ];

  fs.mkdirSync(PASTA, { recursive: true });
  const destino = path.join(PASTA, `${agora.toISOString().slice(0, 7)}-ciclo21.md`);
  fs.writeFileSync(destino, removerSegredosDoTexto(linhas.join("\n")));
  console.log(`Relatório: ${path.relative(RAIZ, destino)}`);
  console.log("Apague o .env.producao: rm .env.producao");
}

main().catch((erro) => {
  console.error(removerSegredosDoTexto(String(erro instanceof Error ? erro.stack ?? erro.message : erro)));
  process.exit(1);
});
