import "./diagnostico-ciclo19-env";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { decryptToken } from "@/lib/tokenCrypto";
import { fetchMlWithBackoff } from "@/lib/mlFetch";
import { removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";
import { lerOperacaoDeRecebimento } from "@/modules/reposicao/dominio/recebimento";

const ML = "https://api.mercadolibre.com";
const RAIZ = process.cwd();
const PASTA = path.join(RAIZ, "docs", "diagnosticos");
const DIA_MS = 24 * 60 * 60 * 1000;
const JANELA_DIAS = 60;

function argumento(nome: string): string | null {
  const indice = process.argv.indexOf(nome);
  return indice >= 0 ? process.argv[indice + 1] ?? null : null;
}

async function obter(caminho: string, token: string): Promise<{ status: number; corpo: unknown }> {
  const resposta = await fetchMlWithBackoff(`${ML}${caminho}`, { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  const texto = await resposta.text();
  try {
    return { status: resposta.status, corpo: JSON.parse(texto) };
  } catch {
    return { status: resposta.status, corpo: texto.slice(0, 300) };
  }
}

function registro(valor: unknown): Record<string, unknown> {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
}

function formato(valor: unknown, nivel = 0): string {
  if (valor === null) return "null";
  if (Array.isArray(valor)) return valor.length === 0 ? "[]" : `[${formato(valor[0], nivel + 1)}]`;
  if (typeof valor === "object") {
    if (nivel >= 3) return "{...}";
    return `{ ${Object.entries(valor as Record<string, unknown>).map(([chave, v]) => `${chave}: ${formato(v, nivel + 1)}`).join(", ")} }`;
  }
  return typeof valor;
}

function mensagemDeErro(corpo: unknown): string {
  const r = registro(corpo);
  return removerSegredosDoTexto(String(r.message ?? r.error ?? (typeof corpo === "string" ? corpo : ""))).slice(0, 200);
}

function dia(data: Date): string {
  return data.toISOString().slice(0, 10);
}

async function main() {
  const prisma = new PrismaClient();
  const agora = new Date();
  const contaEscolhida = argumento("--conta-ml");

  const leitura = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const contas = await tx.mercadoLivreAccount.findMany({ where: { isActive: true }, select: { id: true, mlUserId: true, nickname: true, accessToken: true, expiresAt: true } });
      const conta = contaEscolhida ? contas.find((c) => c.id === contaEscolhida || c.nickname.toLowerCase() === contaEscolhida.toLowerCase()) : contas[0];
      if (!conta) throw new Error(`Conta do Mercado Livre não encontrada. Contas ativas: ${contas.length}`);
      const anunciosFull = await tx.produtoMercadoLivre.findMany({
        where: { mercadoLivreAccountId: conta.id, mlLogisticType: "fulfillment", mlStatus: "active" },
        select: { mlInventoryId: true, produtoId: true },
      });
      return { conta, anunciosFull };
    },
    { timeout: 60_000, maxWait: 30_000 }
  );
  await prisma.$disconnect();

  const { conta, anunciosFull } = leitura;
  if (conta.expiresAt.getTime() < Date.now() + 2 * 60 * 1000) {
    console.error("O token do Mercado Livre desta conta está vencido. A verificação não renova token. Abra o Skubo para o app renovar e rode de novo.");
    process.exit(2);
  }
  const token = decryptToken(conta.accessToken);
  const inventarios = [...new Set(anunciosFull.flatMap((a) => (a.mlInventoryId ? [a.mlInventoryId] : [])))];
  const conhecidos = new Set(inventarios);
  const desde = new Date(agora.getTime() - JANELA_DIAS * DIA_MS);
  const base = `/stock/fulfillment/operations/search?seller_id=${conta.mlUserId}&date_from=${dia(desde)}&date_to=${dia(agora)}`;
  const linhas: string[] = [
    `# Verificação do Ciclo 27 (${dia(agora)})`,
    "",
    "Somente leitura: transação READ ONLY no banco, só GET no Mercado Livre, token não renovado. Só formato e contagens: nenhum SKU, quantidade, nome ou identificador da loja.",
    "",
    `- Anúncios ativos no Full: ${anunciosFull.length}, com estoque do anúncio (inventory_id) gravado: ${anunciosFull.filter((a) => a.mlInventoryId).length}, sem vínculo com produto: ${anunciosFull.filter((a) => !a.produtoId).length}`,
    "",
  ];

  const recebimentos = await obter(`${base}&type=inbound_reception`, token);
  const corpo = registro(recebimentos.corpo);
  const resultados = Array.isArray(corpo.results) ? (corpo.results as unknown[]) : [];
  const lidas = resultados.map(lerOperacaoDeRecebimento);
  const validas = lidas.filter((o) => o !== null);
  const casam = validas.filter((o) => o && conhecidos.has(o.inventoryId)).length;
  const comReferencia = validas.filter((o) => o && o.referencia !== null).length;
  const tiposDeReferencia = [...new Set(resultados.flatMap((r) => (Array.isArray(registro(r).external_references) ? (registro(r).external_references as unknown[]).map((e) => String(registro(e).type ?? "?")) : [])))];
  linhas.push(
    "## 1. Operações de recebimento (type=inbound_reception, 60 dias)",
    "",
    `- Status: ${recebimentos.status}${recebimentos.status >= 400 ? ` (${mensagemDeErro(recebimentos.corpo)})` : ""}`,
    `- Chaves da resposta: ${Object.keys(corpo).join(", ") || "-"}`,
    `- Formato de paging: ${formato(corpo.paging ?? null)}`,
    `- Tem paging.scroll: ${typeof registro(corpo.paging).scroll === "string" ? "sim" : "não"}`,
    `- Operações devolvidas na primeira página: ${resultados.length}`,
    `- Formato da primeira operação: ${resultados[0] ? formato(resultados[0]) : "-"}`,
    `- Valor de type como vem na resposta: ${resultados[0] ? String(registro(resultados[0]).type) : "-"}`,
    `- Tipos de referência externa vistos: ${tiposDeReferencia.join(", ") || "-"}`,
    `- Lidas pelo leitor do Skubo (lerOperacaoDeRecebimento): ${validas.length} de ${resultados.length}`,
    `- Com referência do envio: ${comReferencia}`,
    `- Casam com um estoque de anúncio conhecido (inventory_id): ${casam} de ${validas.length}`,
    ""
  );

  const scroll = registro(corpo.paging).scroll;
  if (typeof scroll === "string" && scroll) {
    const segunda = await obter(`${base}&type=inbound_reception&scroll=${encodeURIComponent(scroll)}`, token);
    const corpo2 = registro(segunda.corpo);
    linhas.push("## 2. Segunda página pelo scroll", "", `- Status: ${segunda.status}`, `- Operações: ${Array.isArray(corpo2.results) ? corpo2.results.length : "-"}`, `- Scroll mudou: ${registro(corpo2.paging).scroll !== scroll ? "sim" : "não"}`, "");
  } else {
    linhas.push("## 2. Segunda página pelo scroll", "", "- Sem scroll na primeira resposta: não testado.", "");
  }

  const todas = await obter(base, token);
  const tipos = new Map<string, number>();
  for (const operacao of Array.isArray(registro(todas.corpo).results) ? (registro(todas.corpo).results as unknown[]) : []) {
    const tipo = String(registro(operacao).type ?? "?");
    tipos.set(tipo, (tipos.get(tipo) ?? 0) + 1);
  }
  linhas.push("## 3. Tipos de operação sem filtro (primeira página)", "", `- Status: ${todas.status}`, `- Tipos: ${[...tipos].map(([tipo, n]) => `${tipo} (${n})`).join(", ") || "-"}`, "");

  if (inventarios[0]) {
    const estoque = await obter(`/inventories/${inventarios[0]}/stock/fulfillment`, token);
    const detalhes = Array.isArray(registro(estoque.corpo).not_available_detail) ? (registro(estoque.corpo).not_available_detail as unknown[]) : [];
    linhas.push(
      "## 4. Estoque de um anúncio no Full",
      "",
      `- Status: ${estoque.status}`,
      `- Formato: ${formato(estoque.corpo)}`,
      `- Status de indisponível vistos: ${[...new Set(detalhes.map((d) => String(registro(d).status ?? "?")))].join(", ") || "-"}`,
      ""
    );
    const doAnuncio = await obter(`${base}&inventory_id=${inventarios[0]}`, token);
    linhas.push("## 5. Operações filtradas por um estoque de anúncio", "", `- Status: ${doAnuncio.status}`, `- Operações: ${Array.isArray(registro(doAnuncio.corpo).results) ? (registro(doAnuncio.corpo).results as unknown[]).length : "-"}`, "");
  }

  const seguro = recebimentos.status === 200 && Array.isArray(corpo.results) && (resultados.length === 0 || (validas.length === resultados.length && casam > 0));
  linhas.push(
    "## Conclusão",
    "",
    resultados.length === 0 && recebimentos.status === 200
      ? "- A consulta respondeu, mas sem recebimento nos últimos 60 dias: o formato da operação não pôde ser conferido. Mantenha o fechamento pelo aumento do estoque no Full."
      : seguro
        ? "- O formato casa com o leitor e os recebimentos casam pelo estoque do anúncio. Dá para ligar REPOSICAO_OPERACOES_ML=1."
        : "- O formato não casa com segurança com o leitor. Mantenha o fechamento pelo aumento do estoque no Full e ajuste lerOperacaoDeRecebimento pelo formato acima antes de ligar REPOSICAO_OPERACOES_ML."
  );

  fs.mkdirSync(PASTA, { recursive: true });
  const destino = path.join(PASTA, `${agora.toISOString().slice(0, 7)}-ciclo27.md`);
  fs.writeFileSync(destino, removerSegredosDoTexto(linhas.join("\n")));
  console.log(`Relatório: ${path.relative(RAIZ, destino)}`);
  console.log("Apague o .env.producao: rm .env.producao");
}

main().catch((erro) => {
  console.error(removerSegredosDoTexto(String(erro instanceof Error ? erro.stack ?? erro.message : erro)));
  process.exit(1);
});
