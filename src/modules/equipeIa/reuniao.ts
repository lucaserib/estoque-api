import type { Prisma, TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { calcularIndicadores } from "@/modules/financeiro/relatorios/motor";
import { segundaDaSemana } from "./rotinas/agenda";
import { AGENTES, ehAgente, IDS_AGENTES, nomeDoAgente, type IdAgente } from "./agentes";
import { obterConfiguracaoDaLoja } from "./configuracao";
import { registrarEvento } from "./eventos";
import type { ResultadoTrabalho } from "./fila";

const DIA_MS = 86_400_000;
const APROVADAS = ["EXECUTADA", "SIMULADA", "APROVADA"];

export interface DadosDaReuniao {
  semana: string;
  ate: string;
  geradaEm: string;
  feito: Array<{ agente: IdAgente; nome: string; feitos: number; aprovadas: number; minutosPoupados: number; link: string }>;
  decisoes: { aprovadas: number; ajustadas: number; recusadas: number; juntadas: number; motivos: string[]; link: string };
  lucro: { semanaCentavos: number | null; anteriorCentavos: number | null; faturamentoCentavos: number | null; link: string } | null;
  falhas: { total: number; itens: Array<{ agente: string; nome: string; titulo: string; erro: string | null }>; link: string };
  proximas: Array<{ texto: string; link: string }>;
}

function inicioDoDia(data: string): Date {
  return new Date(`${data}T03:00:00Z`);
}

async function lucroDaSemana(contaId: string, inicio: Date, fim: Date): Promise<DadosDaReuniao["lucro"]> {
  try {
    const [semana, anterior] = await Promise.all([calcularIndicadores(contaId, inicio, fim), calcularIndicadores(contaId, new Date(inicio.getTime() - 7 * DIA_MS), inicio)]);
    return { semanaCentavos: semana.lucroLiquido ?? null, anteriorCentavos: anterior.lucroLiquido ?? null, faturamentoCentavos: semana.faturamento ?? null, link: "/financeiro" };
  } catch {
    return { semanaCentavos: null, anteriorCentavos: null, faturamentoCentavos: null, link: "/financeiro" };
  }
}

export async function montarReuniao(contaId: string, agora: Date = new Date()): Promise<DadosDaReuniao> {
  const semana = segundaDaSemana(agora);
  const inicio = inicioDoDia(semana);
  const fim = new Date(inicio.getTime() + 7 * DIA_MS);
  const config = await obterConfiguracaoDaLoja(contaId);
  const nomes = config.nomes as Record<string, unknown>;
  const [trabalhos, decididas, falhas, abertas, pedidos, lucro] = await Promise.all([
    prisma.trabalhoEquipeIa.groupBy({ by: ["agente"], where: { contaId, status: { in: ["CONCLUIDO", "ESPERANDO_PESSOA"] }, createdAt: { gte: inicio, lt: fim } }, _count: { _all: true } }),
    prisma.propostaEquipeIa.findMany({ where: { contaId, decididaEm: { gte: inicio, lt: fim } }, select: { agente: true, status: true, valorAjustado: true, motivoRecusa: true } }),
    prisma.trabalhoEquipeIa.findMany({ where: { contaId, status: "FALHOU", updatedAt: { gte: inicio, lt: fim } }, orderBy: { updatedAt: "desc" }, take: 10, select: { agente: true, titulo: true, erro: true } }),
    prisma.propostaEquipeIa.findMany({ where: { contaId, status: "ABERTA" }, orderBy: [{ expiraEm: { sort: "asc", nulls: "last" } }, { createdAt: "asc" }], take: 20, select: { titulo: true, tipoAcao: true, expiraEm: true } }),
    prisma.propostaEquipeIa.count({ where: { contaId, status: "ABERTA", tipoAcao: "PEDIDO_PARA_PESSOA" } }),
    lucroDaSemana(contaId, inicio, fim),
  ]);
  const porAgente = new Map(trabalhos.map((t) => [t.agente, t._count._all]));
  const aprovadasPorAgente = new Map<string, number>();
  for (const p of decididas.filter((d) => APROVADAS.includes(d.status))) aprovadasPorAgente.set(p.agente, (aprovadasPorAgente.get(p.agente) ?? 0) + 1);

  const proximas: DadosDaReuniao["proximas"] = [];
  const urgente = abertas.find((a) => a.expiraEm);
  if (urgente) proximas.push({ texto: `Decidir: ${urgente.titulo}`, link: "/equipe-ia/aprovacoes" });
  if (pedidos > 0) proximas.push({ texto: `Resolver ${pedidos} ${pedidos === 1 ? "pedido da equipe para você" : "pedidos da equipe para você"}`, link: "/equipe-ia/aprovacoes" });
  const sugestoes = abertas.filter((a) => a.tipoAcao === "SUGESTAO_PRECO" || a.tipoAcao === "SUGESTAO_ADS").length;
  if (sugestoes > 0) proximas.push({ texto: `Olhar ${sugestoes} ${sugestoes === 1 ? "sugestão" : "sugestões"} de preço e Ads`, link: "/equipe-ia/aprovacoes" });
  const outrasAbertas = abertas.length - (urgente ? 1 : 0) - sugestoes;
  if (outrasAbertas > 0) proximas.push({ texto: `Aprovar ou recusar ${outrasAbertas} ${outrasAbertas === 1 ? "proposta que espera você" : "propostas que esperam você"}`, link: "/equipe-ia/aprovacoes" });
  if (falhas.length > 0) proximas.push({ texto: `Conferir o que falhou: ${falhas[0].titulo}`, link: "/equipe-ia" });
  const reservas = [
    { texto: "Revisar as regras da loja e os modelos de texto em Personalizar", link: "/equipe-ia" },
    { texto: "Conferir a agenda da equipe para a próxima semana", link: "/equipe-ia/agenda" },
    { texto: "Ver quais agentes vêm no próximo plano", link: "/equipe-ia/planos" },
  ];
  for (const reserva of reservas) if (proximas.length < 3) proximas.push(reserva);

  return {
    semana,
    ate: new Date(fim.getTime() - DIA_MS).toISOString().slice(0, 10),
    geradaEm: agora.toISOString(),
    feito: IDS_AGENTES.filter((id) => porAgente.has(id) || aprovadasPorAgente.has(id)).map((agente) => ({
      agente,
      nome: nomeDoAgente(agente, nomes),
      feitos: porAgente.get(agente) ?? 0,
      aprovadas: aprovadasPorAgente.get(agente) ?? 0,
      minutosPoupados: (aprovadasPorAgente.get(agente) ?? 0) * AGENTES[agente].minutosPorTrabalho,
      link: `/equipe-ia/agentes/${agente}`,
    })),
    decisoes: {
      aprovadas: decididas.filter((d) => APROVADAS.includes(d.status) && (d.valorAjustado === null || d.valorAjustado === undefined)).length,
      ajustadas: decididas.filter((d) => d.status === "AJUSTADA" || (APROVADAS.includes(d.status) && d.valorAjustado !== null && d.valorAjustado !== undefined)).length,
      recusadas: decididas.filter((d) => d.status === "RECUSADA").length,
      juntadas: decididas.filter((d) => d.status === "SUBSTITUIDA").length,
      motivos: [...new Set(decididas.map((d) => d.motivoRecusa).filter((m): m is string => Boolean(m && m.trim())))].slice(0, 5),
      link: "/equipe-ia/aprovacoes",
    },
    lucro,
    falhas: {
      total: falhas.length,
      itens: falhas.map((f) => ({ agente: f.agente, nome: ehAgente(f.agente) ? nomeDoAgente(f.agente, nomes) : f.agente, titulo: f.titulo, erro: f.erro })),
      link: "/equipe-ia",
    },
    proximas: proximas.slice(0, 3),
  };
}

export async function gerarReuniao(contaId: string, agora: Date = new Date()): Promise<DadosDaReuniao> {
  const dados = await montarReuniao(contaId, agora);
  await prisma.reuniaoSemanal.upsert({
    where: { contaId_semana: { contaId, semana: dados.semana } },
    create: { contaId, semana: dados.semana, dados: dados as unknown as Prisma.InputJsonValue },
    update: { dados: dados as unknown as Prisma.InputJsonValue },
  });
  return dados;
}

export function reuniaoPublica(dados: DadosDaReuniao, podeVerCusto: boolean): DadosDaReuniao {
  return podeVerCusto ? dados : { ...dados, lucro: null };
}

export async function processarReuniao(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const dados = await gerarReuniao(trabalho.contaId, agora);
  const feitos = dados.feito.reduce((total, f) => total + f.feitos, 0);
  await registrarEvento({ contaId: trabalho.contaId, agente: "kubo", tipo: "RESUMO", texto: `montou a reunião da semana: ${feitos} ${feitos === 1 ? "trabalho feito" : "trabalhos feitos"}, ${dados.decisoes.aprovadas + dados.decisoes.ajustadas} aprovados e três decisões para a próxima semana.`, trabalhoId: trabalho.id });
  await prisma.notification.create({ data: { userId: trabalho.contaId, type: "EQUIPE", title: "Reunião da semana pronta", body: dados.proximas.map((p) => p.texto).join("; ").slice(0, 500), link: "/equipe-ia/reuniao" } });
  return { status: "CONCLUIDO", creditosGastos: 0 };
}
