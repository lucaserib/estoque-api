import "./diagnostico-ciclo19-env";
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { PrismaClient } from "@prisma/client";
import { decryptToken } from "@/lib/tokenCrypto";
import { fetchMlWithBackoff } from "@/lib/mlFetch";
import { removerChavesSensiveis, removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import { resumirCapacidades, resumirLimitesDeVazao, resumirReputacao, urlUsaPool } from "@/modules/equipeIa/diagnostico/ciclo22";

const ML = "https://api.mercadolibre.com";
const MP = "https://api.mercadopago.com";
const RAIZ = process.cwd();
const PASTA = path.join(RAIZ, "docs", "diagnosticos");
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
let limitesDoMl: Record<string, string> = {};

async function obter(url: string, token: string, extras: Record<string, string> = {}): Promise<{ status: number; corpo: unknown }> {
  const resposta = await fetchMlWithBackoff(url, { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...extras } });
  if (url.startsWith(ML)) {
    const limites = resumirLimitesDeVazao(resposta.headers);
    if (Object.keys(limites).length > 0) limitesDoMl = limites;
  }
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

async function sondar(item: string, url: string, token: string, extras: Record<string, string> = {}, observar?: (corpo: unknown) => string) {
  const caminho = url.replace(ML, "").replace(MP, "mp:").replace(/\d{6,}/g, "{id}");
  try {
    const { status, corpo } = await obter(url, token, extras);
    const observacao = status >= 400 ? mensagemDeErro(corpo) : observar ? observar(corpo) : "";
    sondas.push({ item, caminho, status, chaves: status < 400 ? chavesDe(corpo) : [], observacao });
    return { status, corpo };
  } catch (erro) {
    sondas.push({ item, caminho, status: null, chaves: [], observacao: removerSegredosDoTexto(String(erro)).slice(0, 160) });
    return { status: 0, corpo: null };
  }
}

function totalDaPaginacao(corpo: unknown): string {
  const paginacao = corpo && typeof corpo === "object" ? (corpo as Record<string, unknown>).paging : null;
  const total = paginacao && typeof paginacao === "object" ? (paginacao as Record<string, unknown>).total : null;
  return `total: ${typeof total === "number" ? total : "?"}`;
}

async function capacidadesDosModelos(): Promise<string[]> {
  const chave = process.env.ANTHROPIC_API_KEY;
  if (!chave) return ["- Sem ANTHROPIC_API_KEY no .env.producao: capacidades não lidas."];
  const cliente = new Anthropic({ apiKey: chave });
  const linhas: string[] = [];
  for (const id of [process.env.IA_MODELO || "claude-sonnet-5-5", process.env.IA_MODELO_RAPIDO || "claude-haiku-5-5"]) {
    try {
      const modelo = await cliente.models.retrieve(id);
      const resumo = resumirCapacidades({ id: modelo.id, capabilities: modelo.capabilities });
      linhas.push(`- ${resumo.id}: lote ${resumo.lote ?? "?"}, esforço ${resumo.esforco ?? "?"}, saída estruturada ${resumo.saidaEstruturada ?? "?"}`);
    } catch (erro) {
      linhas.push(`- ${id}: ${removerSegredosDoTexto(String(erro)).slice(0, 160)}`);
    }
  }
  return linhas;
}

async function main() {
  const prisma = new PrismaClient();
  const agora = new Date();
  const desde30 = new Date(agora.getTime() - 30 * DIA_MS);
  const contaEscolhida = argumento("--conta-ml");

  const leitura = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const contas = await tx.mercadoLivreAccount.findMany({
        where: { isActive: true },
        select: { id: true, mlUserId: true, nickname: true, siteId: true, accessToken: true, expiresAt: true },
      });
      const conta = contaEscolhida
        ? contas.find((c) => c.id === contaEscolhida || c.nickname.toLowerCase() === contaEscolhida.toLowerCase())
        : contas.find((c) => /leap/i.test(c.nickname));
      if (!conta) throw new Error(`Conta do Mercado Livre não encontrada. Contas ativas: ${contas.length}`);
      const itens = await tx.produtoMercadoLivre.findMany({
        where: { mercadoLivreAccountId: conta.id, mlStatus: "active" },
        orderBy: { updatedAt: "desc" },
        select: { mlItemId: true },
        take: 2,
      });
      const pagamentos30 = await tx.pagamentoPlataforma.count({ where: { createdAt: { gte: desde30 } } });
      const extensoes = await tx.$queryRawUnsafe<{ name: string; installed_version: string | null }[]>(
        "SELECT name, installed_version FROM pg_available_extensions WHERE name IN ('pg_trgm', 'unaccent') ORDER BY name"
      );
      return { conta, itens, pagamentos30, extensoes };
    },
    { timeout: 60_000, maxWait: 30_000 }
  );
  await prisma.$disconnect();

  const { conta, itens, pagamentos30, extensoes } = leitura;
  if (conta.expiresAt.getTime() < Date.now() + 2 * 60 * 1000) {
    console.error("O token do Mercado Livre desta conta está vencido. A verificação não renova token. Abra o Skubo para o app renovar e rode de novo.");
    process.exit(2);
  }
  const token = decryptToken(conta.accessToken);
  const seller = conta.mlUserId;

  const usuario = await sondar("1. Reputação do vendedor", `${ML}/users/${seller}`, token);
  const reputacao = resumirReputacao(usuario.corpo);

  for (const item of itens) {
    const id = item.mlItemId;
    await sondar("2. Visitas por janela", `${ML}/items/${id}/visits/time_window?last=30&unit=day`, token);
    await sondar("2. Visitas por período", `${ML}/items/visits?ids=${id}&date_from=${desde30.toISOString().slice(0, 10)}&date_to=${agora.toISOString().slice(0, 10)}`, token);
    await sondar("3. Preço para ganhar", `${ML}/items/${id}/price_to_win?siteId=${conta.siteId}&version=v2`, token);
    await sondar("3. Referência de preço", `${ML}/suggestions/items/${id}/details`, token);
    await sondar("4. Promoções do item", `${ML}/seller-promotions/items/${id}?app_version=v2`, token);
    await sondar("5. Qualidade do anúncio", `${ML}/item/${id}/performance`, token);
    await sondar("5. Qualidade do anúncio (alternativo)", `${ML}/items/${id}/performance`, token);
    await sondar("6. Avaliações", `${ML}/reviews/item/${id}`, token);
  }
  await sondar("4. Promoções do vendedor", `${ML}/seller-promotions/users/${seller}?app_version=v2`, token);
  const primeiro = itens[0]?.mlItemId;
  if (primeiro) {
    const detalhe = await obter(`${ML}/items/${primeiro}`, token);
    const categoria = (detalhe.corpo as Record<string, unknown> | null)?.category_id;
    if (categoria) await sondar("7. Tendências da categoria", `${ML}/trends/${conta.siteId}/${String(categoria)}`, token);
  }

  const tokenMp = process.env.MP_ACCESS_TOKEN;
  let pagamentosMp = "sem MP_ACCESS_TOKEN";
  if (tokenMp) {
    const busca = await sondar("8. Pagamentos do Mercado Pago (30 dias)", `${MP}/v1/payments/search?range=date_created&begin_date=NOW-30DAYS&end_date=NOW&limit=1`, tokenMp, {}, totalDaPaginacao);
    pagamentosMp = totalDaPaginacao(busca.corpo);
    await sondar("8. Assinaturas ativas no Mercado Pago", `${MP}/preapproval/search?status=authorized&limit=1`, tokenMp, {}, totalDaPaginacao);
  }

  const modelos = await capacidadesDosModelos();

  const linhas = [
    `# Verificação do Ciclo 22 (${agora.toISOString().slice(0, 10)})`,
    "",
    "Somente leitura: transação READ ONLY no banco, só GET no Mercado Livre e no Mercado Pago, token não renovado. Sem dado de comprador.",
    "",
    "## Sondas",
    "",
    "| Item | Caminho | Status | Chaves | Observação |",
    "|---|---|---|---|---|",
    ...sondas.map((s) => `| ${s.item} | \`${s.caminho}\` | ${s.status ?? "falhou"} | ${s.chaves.join(", ")} | ${s.observacao.replace(/\|/g, "/")} |`),
    "",
    "## Reputação",
    "",
    reputacao ? `- Cor ${reputacao.cor ?? "-"}, nível ${reputacao.nivel ?? "-"}, reclamações ${reputacao.taxas.reclamacoes ?? "-"}, atrasos ${reputacao.taxas.atrasos ?? "-"}, cancelamentos ${reputacao.taxas.cancelamentos ?? "-"}` : "- Sem `seller_reputation` na resposta.",
    "",
    "## Limites de vazão do Mercado Livre",
    "",
    Object.keys(limitesDoMl).length ? Object.entries(limitesDoMl).map(([k, v]) => `- ${k}: ${v}`).join("\n") : "- Nenhum cabeçalho de limite nas respostas.",
    "",
    "## Modelos da Anthropic",
    "",
    ...modelos,
    "",
    "## Mercado Pago × Skubo (30 dias)",
    "",
    `- Mercado Pago: ${pagamentosMp}`,
    `- PagamentoPlataforma no Skubo: ${pagamentos30}`,
    "",
    "## Banco",
    "",
    `- DATABASE_URL pelo pool: ${urlUsaPool(process.env.DATABASE_URL ?? "") ? "sim" : "não"}`,
    ...extensoes.map((e) => `- ${e.name}: disponível${e.installed_version ? `, instalada (${e.installed_version})` : ", não instalada"}`),
  ];

  fs.mkdirSync(PASTA, { recursive: true });
  const destino = path.join(PASTA, `${agora.toISOString().slice(0, 7)}-ciclo22.md`);
  fs.writeFileSync(destino, removerSegredosDoTexto(linhas.join("\n")));
  console.log(`Relatório: ${path.relative(RAIZ, destino)}`);
  console.log("Apague o .env.producao: rm .env.producao");
}

main().catch((erro) => {
  console.error(removerSegredosDoTexto(String(erro instanceof Error ? erro.stack ?? erro.message : erro)));
  process.exit(1);
});
