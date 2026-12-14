import "./diagnostico-ciclo19-env";
import fs from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { compararPagamentos } from "@/modules/cobranca/comparacao";
import { lerReferencia } from "@/modules/cobranca/referencia";
import { removerSegredosDoTexto } from "@/modules/financeiro/diagnostico/ciclo19/anonimizar";

const MP = "https://api.mercadopago.com";
const DIA_MS = 24 * 60 * 60 * 1000;
const PASTA = path.join(process.cwd(), "docs", "diagnosticos");
const AMOSTRA = 50;

interface Item {
  item: string;
  ok: boolean | null;
  detalhe: string;
}

const itens: Item[] = [];

function registrar(item: string, ok: boolean | null, detalhe: string) {
  itens.push({ item, ok, detalhe: removerSegredosDoTexto(detalhe).slice(0, 300) });
}

async function obter(caminho: string): Promise<{ status: number; corpo: unknown }> {
  const token = process.env.MP_ACCESS_TOKEN;
  if (!token) return { status: 0, corpo: null };
  const resposta = await fetch(`${MP}${caminho}`, { method: "GET", headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  const texto = await resposta.text();
  try {
    return { status: resposta.status, corpo: JSON.parse(texto) };
  } catch {
    return { status: resposta.status, corpo: texto.slice(0, 200) };
  }
}

async function pagamentosDoMp(desde: Date, ate: Date): Promise<Array<{ id: string; status: string; valorCentavos: number; referencia: string | null }>> {
  const todos: Array<{ id: string; status: string; valorCentavos: number; referencia: string | null }> = [];
  for (let offset = 0; offset < 5000; offset += 100) {
    const parametros = new URLSearchParams({ range: "date_last_updated", sort: "date_last_updated", criteria: "asc", begin_date: desde.toISOString(), end_date: ate.toISOString(), offset: String(offset), limit: "100" });
    const { status, corpo } = await obter(`/v1/payments/search?${parametros.toString()}`);
    if (status !== 200) {
      registrar("Busca de pagamentos", false, `O Mercado Pago respondeu ${status}.`);
      break;
    }
    const lido = corpo as { results?: Array<Record<string, unknown>>; paging?: { total?: number } };
    const resultados = lido.results ?? [];
    for (const p of resultados) todos.push({ id: String(p.id), status: String(p.status), valorCentavos: Math.round(Number(p.transaction_amount ?? 0) * 100), referencia: (p.external_reference as string | null) ?? null });
    if (resultados.length < 100 || todos.length >= (lido.paging?.total ?? 0)) break;
  }
  return todos;
}

async function main() {
  const agora = new Date();
  const desde30 = new Date(agora.getTime() - 30 * DIA_MS);

  for (const nome of ["MP_ACCESS_TOKEN", "MP_WEBHOOK_SECRET", "NEXT_PUBLIC_APP_URL"]) registrar(`Variável ${nome}`, Boolean(process.env[nome]), process.env[nome] ? "definida" : "faltando");

  const site = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ?? "";
  const aviso = `${site}/api/mercadopago/webhook`;
  registrar("Endereço de aviso", site.startsWith("https://"), site ? `${aviso} (o mesmo que vai em cada checkout; confira que é o mesmo no painel do Mercado Pago, em Webhooks)` : "sem NEXT_PUBLIC_APP_URL");

  const eu = await obter("/users/me");
  registrar("Token do Mercado Pago", eu.status === 200 ? true : eu.status === 0 ? null : false, eu.status === 200 ? `válido, site ${String((eu.corpo as Record<string, unknown>)?.site_id ?? "?")}` : eu.status === 0 ? "sem token" : `o Mercado Pago respondeu ${eu.status}`);

  const prisma = new PrismaClient();
  const leitura = await prisma.$transaction(
    async (tx) => {
      await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");
      const configuracao = await tx.configuracaoComercial.findFirst({ orderBy: { versao: "desc" } });
      const skubo = await tx.subscription.findMany({ where: { status: "ACTIVE", mpPreapprovalId: { not: null } }, select: { mpPreapprovalId: true, plan: true, precoContratadoCentavos: true }, take: AMOSTRA });
      const equipe = await tx.assinaturaEquipeIa.findMany({ where: { status: "ATIVA", mpPreapprovalId: { not: null } }, select: { mpPreapprovalId: true, plano: true, precoContratadoCentavos: true, planoProximoCiclo: true }, take: AMOSTRA });
      const pagamentos = await tx.pagamentoPlataforma.findMany({ where: { updatedAt: { gte: desde30 } }, select: { mpPaymentId: true, status: true, valorCentavos: true } });
      return { configuracao, skubo, equipe, pagamentos };
    },
    { timeout: 60_000, maxWait: 30_000 }
  );
  await prisma.$disconnect();

  if (eu.status === 200) {
    let iguais = 0;
    let diferentes = 0;
    for (const assinatura of leitura.skubo) {
      const { status, corpo } = await obter(`/preapproval/${assinatura.mpPreapprovalId}`);
      if (status !== 200) continue;
      const valor = Math.round(Number((corpo as { auto_recurring?: { transaction_amount?: number } }).auto_recurring?.transaction_amount ?? 0) * 100);
      const esperado = assinatura.precoContratadoCentavos ?? (assinatura.plan === "ANNUAL" ? leitura.configuracao?.precoAnualCentavos ?? 0 : leitura.configuracao?.precoMensalCentavos ?? 0);
      if (valor === esperado) iguais++;
      else diferentes++;
    }
    registrar("Assinaturas do Skubo no Mercado Pago com o preço contratado", diferentes === 0, `${iguais} iguais, ${diferentes} diferentes (amostra de até ${AMOSTRA}; desconto de indicação aplicado aparece como diferente)`);

    let iguaisEquipe = 0;
    let diferentesEquipe = 0;
    for (const assinatura of leitura.equipe) {
      const { status, corpo } = await obter(`/preapproval/${assinatura.mpPreapprovalId}`);
      if (status !== 200) continue;
      const valor = Math.round(Number((corpo as { auto_recurring?: { transaction_amount?: number } }).auto_recurring?.transaction_amount ?? 0) * 100);
      if (valor === assinatura.precoContratadoCentavos || assinatura.planoProximoCiclo) iguaisEquipe++;
      else diferentesEquipe++;
    }
    registrar("Assinaturas da Equipe IA no Mercado Pago com o preço contratado", diferentesEquipe === 0, `${iguaisEquipe} iguais, ${diferentesEquipe} diferentes (troca agendada conta como igual)`);

    const noMp = (await pagamentosDoMp(desde30, agora)).filter((p) => lerReferencia(p.referencia));
    const comparacao = compararPagamentos(noMp, leitura.pagamentos.map((p) => ({ id: p.mpPaymentId, status: p.status, valorCentavos: p.valorCentavos })));
    const divergencias = comparacao.faltaNoSkubo.length + comparacao.valorDiferente.length + comparacao.situacaoDiferente.length;
    registrar(
      "Prévia da conciliação de 30 dias",
      divergencias === 0,
      `${noMp.length} pagamentos do Skubo no Mercado Pago; ${comparacao.iguais} iguais, ${comparacao.faltaNoSkubo.length} faltando no Skubo, ${comparacao.valorDiferente.length} com valor diferente, ${comparacao.situacaoDiferente.length} com situação diferente. Nada foi gravado.`
    );
  }

  const linhas = [
    `# Prova dos pagamentos (${agora.toISOString().slice(0, 10)})`,
    "",
    "Somente leitura: transação READ ONLY no banco e só GET no Mercado Pago. Nenhum valor de variável é mostrado.",
    "",
    "| Item | Resultado | Detalhe |",
    "| --- | --- | --- |",
    ...itens.map((i) => `| ${i.item} | ${i.ok === null ? "sem dado" : i.ok ? "ok" : "atenção"} | ${i.detalhe.replace(/\|/g, "/")} |`),
    "",
  ];
  fs.mkdirSync(PASTA, { recursive: true });
  const arquivo = path.join(PASTA, `${agora.toISOString().slice(0, 7)}-pagamentos.md`);
  fs.writeFileSync(arquivo, linhas.join("\n"));
  for (const i of itens) console.log(`${i.ok === null ? "-" : i.ok ? "ok" : "!!"} ${i.item}: ${i.detalhe}`);
  console.log(`\nRelatório em ${path.relative(process.cwd(), arquivo)} (fora do git).`);
}

main().catch((erro) => {
  console.error(removerSegredosDoTexto(String(erro)));
  process.exit(1);
});
