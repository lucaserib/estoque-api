import type { NivelAgente, RecursoIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterConfiguracaoComercial } from "@/modules/comercial/configuracao";
import { AGENTES, AGENTES_DISPONIVEIS, type IdAgente } from "@/modules/equipeIa/agentes";
import { AGENTE_DO_TESTE_ADMIN } from "@/modules/equipeIa/chamada";
import { obterConfiguracaoPlataforma, type AgentePlataforma } from "@/modules/equipeIa/configuracao";
import { prontidaoDosAgentes } from "@/modules/equipeIa/prontidao";
import { TAREFAS_DE_MODELO } from "@/modules/equipeIa/tarefas";
import { modeloPrincipal, modeloRapido } from "@/modules/ia/config";
import { MICRO_POR_CENTAVO } from "@/modules/ia/precos";
import { janelaDoPeriodo, type PeriodoAdmin } from "./periodo";

export interface MetricasDoAgente {
  agente: IdAgente;
  nome: string;
  papel: string;
  plataforma: AgentePlataforma;
  nivelMaximoPorCodigo: NivelAgente;
  motivosDaTrava: string[];
  lojasLigadas: number;
  trabalhos: number;
  custoCentavos: number;
  custoMedioCentavos: number | null;
  decididas: number;
  aceitosSemMudar: number | null;
  ajustados: number | null;
  recusados: number | null;
  motivosDeRecusa: Array<{ motivo: string; vezes: number }>;
  minutosAteConcluirMediana: number | null;
  chamadasNoPrincipal: number | null;
  porVersao: Array<{ versao: string; chamadas: number; custoCentavos: number; aceitosSemMudar: number | null }>;
}

export interface CustoPorTipo {
  recurso: RecursoIa;
  rotulo: string;
  chamadas: number;
  trabalhos: number;
  custoCentavos: number;
  medioPorTrabalhoCentavos: number | null;
  creditosCobrados: number;
  previstoMaximoCentavos: number;
  acertoDoCache: number | null;
}

export function acertoDoCache(tokens: { entrada: number; leitura: number; escrita: number }): number | null {
  const total = tokens.entrada + tokens.leitura + tokens.escrita;
  return total > 0 ? tokens.leitura / total : null;
}

function centavosFracionados(micro: number | bigint | null | undefined): number {
  return Number(micro ?? 0) / MICRO_POR_CENTAVO;
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 ? ordenados[meio] : (ordenados[meio - 1] + ordenados[meio]) / 2;
}

function fracao(parte: number, total: number): number | null {
  return total > 0 ? parte / total : null;
}

const ROTULO_RECURSO: Partial<Record<RecursoIa, string>> = Object.fromEntries(TAREFAS_DE_MODELO.map((t) => [t.recurso, t.rotulo]));

export async function metricasDosAgentes(chave: PeriodoAdmin, agora: Date = new Date()) {
  const janela = janelaDoPeriodo(chave, agora);
  const noPeriodo = { gte: janela.inicio, lt: janela.fim };
  const [plataforma, configuracao] = await Promise.all([obterConfiguracaoPlataforma(), obterConfiguracaoComercial()]);
  const prontidao = new Map(prontidaoDosAgentes().map((p) => [p.agente, p]));
  const principal = modeloPrincipal();

  const agentes: MetricasDoAgente[] = [];
  for (const agente of AGENTES_DISPONIVEIS) {
    const [lojasLigadas, trabalhos, ordens, custo, propostas, recusas, concluidos, chamadas, versoes] = await Promise.all([
      agente === "kubo" ? prisma.configuracaoEquipeIa.count({ where: { ligada: true } }) : prisma.agenteLoja.count({ where: { agente, ligado: true } }),
      prisma.trabalhoEquipeIa.count({ where: { agente, createdAt: noPeriodo } }),
      agente === "kubo" ? prisma.ordemEquipeIa.count({ where: { createdAt: noPeriodo } }) : Promise.resolve(0),
      prisma.usoIa.aggregate({ where: { agente, createdAt: noPeriodo }, _sum: { custoMicroCentavos: true } }),
      prisma.propostaEquipeIa.groupBy({ by: ["status"], where: { agente, decididaEm: noPeriodo }, _count: { _all: true } }),
      prisma.propostaEquipeIa.groupBy({
        by: ["motivoRecusa"],
        where: { agente, status: "RECUSADA", decididaEm: noPeriodo, motivoRecusa: { not: null } },
        _count: { _all: true },
        orderBy: { _count: { motivoRecusa: "desc" } },
        take: 5,
      }),
      prisma.trabalhoEquipeIa.findMany({ where: { agente, status: "CONCLUIDO", concluidoEm: noPeriodo }, select: { createdAt: true, concluidoEm: true }, take: 2000, orderBy: { concluidoEm: "desc" } }),
      prisma.usoIa.groupBy({ by: ["modelo"], where: { agente, createdAt: noPeriodo, sucesso: true }, _count: { _all: true } }),
      prisma.usoIa.groupBy({ by: ["versaoPrompt"], where: { agente, createdAt: noPeriodo }, _count: { _all: true }, _sum: { custoMicroCentavos: true } }),
    ]);
    const contagem = new Map(propostas.map((p) => [p.status, p._count._all]));
    const ajustados = contagem.get("AJUSTADA") ?? 0;
    const recusados = contagem.get("RECUSADA") ?? 0;
    const semMudar = (contagem.get("APROVADA") ?? 0) + (contagem.get("EXECUTADA") ?? 0) + (contagem.get("SIMULADA") ?? 0);
    const decididas = semMudar + ajustados + recusados;
    const totalTrabalhos = trabalhos + ordens;
    const custoCentavos = centavosFracionados(custo._sum.custoMicroCentavos);
    const totalChamadas = chamadas.reduce((t, c) => t + c._count._all, 0);
    const noPrincipal = chamadas.filter((c) => c.modelo === principal).reduce((t, c) => t + c._count._all, 0);
    const aceitosPorVersao = await Promise.all(
      versoes
        .filter((v) => v.versaoPrompt)
        .map(async (v) => {
          const porStatus = await prisma.propostaEquipeIa.groupBy({ by: ["status"], where: { agente, versaoPrompt: v.versaoPrompt, decididaEm: noPeriodo }, _count: { _all: true } });
          const mapa = new Map(porStatus.map((p) => [p.status, p._count._all]));
          const ok = (mapa.get("APROVADA") ?? 0) + (mapa.get("EXECUTADA") ?? 0) + (mapa.get("SIMULADA") ?? 0);
          const total = ok + (mapa.get("AJUSTADA") ?? 0) + (mapa.get("RECUSADA") ?? 0);
          return { versao: v.versaoPrompt!, chamadas: v._count._all, custoCentavos: centavosFracionados(v._sum.custoMicroCentavos), aceitosSemMudar: fracao(ok, total) };
        })
    );
    const trava = prontidao.get(agente);
    agentes.push({
      agente,
      nome: AGENTES[agente].nome,
      papel: AGENTES[agente].papel,
      plataforma: plataforma.agentes[agente],
      nivelMaximoPorCodigo: trava?.nivelMaximo ?? "OBSERVA",
      motivosDaTrava: trava?.motivos ?? [],
      lojasLigadas,
      trabalhos: totalTrabalhos,
      custoCentavos,
      custoMedioCentavos: totalTrabalhos > 0 ? custoCentavos / totalTrabalhos : null,
      decididas,
      aceitosSemMudar: fracao(semMudar, decididas),
      ajustados: fracao(ajustados, decididas),
      recusados: fracao(recusados, decididas),
      motivosDeRecusa: recusas.map((r) => ({ motivo: r.motivoRecusa ?? "", vezes: r._count._all })),
      minutosAteConcluirMediana: mediana(concluidos.filter((c) => c.concluidoEm).map((c) => (c.concluidoEm!.getTime() - c.createdAt.getTime()) / 60_000)),
      chamadasNoPrincipal: fracao(noPrincipal, totalChamadas),
      porVersao: aceitosPorVersao,
    });
  }

  const custoPorTipo = await custoPorTipoDeTrabalho(janela.inicio, janela.fim, configuracao.equipeIa.fatorTetoCentavosPorCredito);
  return {
    periodo: { chave, rotulo: janela.rotulo },
    agentes,
    tarefas: TAREFAS_DE_MODELO,
    modelos: { principal, rapido: modeloRapido() },
    custoPorTipo,
    gastoPorTrabalho: configuracao.equipeIa.gastoPorTrabalho,
  };
}

export async function custoPorTipoDeTrabalho(inicio: Date, fim: Date, fatorTeto: number): Promise<CustoPorTipo[]> {
  const noPeriodo = { gte: inicio, lt: fim };
  const [porRecurso, porTrabalho, creditos] = await Promise.all([
    prisma.usoIa.groupBy({
      by: ["recurso"],
      where: { agente: { not: null }, NOT: { agente: AGENTE_DO_TESTE_ADMIN }, createdAt: noPeriodo },
      _count: { _all: true },
      _sum: { custoMicroCentavos: true, tokensEntrada: true, tokensCacheLeitura: true, tokensCacheEscrita: true },
    }),
    prisma.usoIa.groupBy({ by: ["recurso", "trabalhoId"], where: { agente: { not: null }, NOT: { agente: AGENTE_DO_TESTE_ADMIN }, createdAt: noPeriodo, trabalhoId: { not: null } } }),
    prisma.movimentoCreditoIa.groupBy({ by: ["recurso"], where: { tipo: { in: ["CONSUMO", "ESTORNO"] }, descricao: { startsWith: "Equipe IA" }, createdAt: noPeriodo }, _sum: { quantidade: true } }),
  ]);
  const trabalhosPorRecurso = new Map<string, number>();
  for (const linha of porTrabalho) trabalhosPorRecurso.set(linha.recurso, (trabalhosPorRecurso.get(linha.recurso) ?? 0) + 1);
  const creditosPorRecurso = new Map(creditos.map((c) => [c.recurso, -(c._sum.quantidade ?? 0)]));
  return porRecurso
    .map((linha) => {
      const trabalhos = trabalhosPorRecurso.get(linha.recurso) ?? 0;
      const custoCentavos = centavosFracionados(linha._sum.custoMicroCentavos);
      const creditosCobrados = Math.max(0, creditosPorRecurso.get(linha.recurso) ?? 0);
      return {
        recurso: linha.recurso,
        rotulo: ROTULO_RECURSO[linha.recurso] ?? linha.recurso,
        chamadas: linha._count._all,
        trabalhos,
        custoCentavos,
        medioPorTrabalhoCentavos: trabalhos > 0 ? custoCentavos / trabalhos : null,
        creditosCobrados,
        previstoMaximoCentavos: creditosCobrados * fatorTeto,
        acertoDoCache: acertoDoCache({ entrada: linha._sum.tokensEntrada ?? 0, leitura: linha._sum.tokensCacheLeitura ?? 0, escrita: linha._sum.tokensCacheEscrita ?? 0 }),
      };
    })
    .sort((a, b) => b.custoCentavos - a.custoCentavos);
}

export async function custoMedidoPorCredito(dias = 30, agora: Date = new Date()): Promise<{ centavosPorCredito: number | null; creditos: number; custoCentavos: number }> {
  const desde = new Date(agora.getTime() - dias * 86_400_000);
  const [custo, creditos] = await Promise.all([
    prisma.usoIa.aggregate({ where: { agente: { not: null }, NOT: { agente: AGENTE_DO_TESTE_ADMIN }, origemChave: "PLATAFORMA", createdAt: { gte: desde } }, _sum: { custoMicroCentavos: true } }),
    prisma.movimentoCreditoIa.aggregate({ where: { tipo: { in: ["CONSUMO", "ESTORNO"] }, descricao: { startsWith: "Equipe IA" }, createdAt: { gte: desde } }, _sum: { quantidade: true } }),
  ]);
  const custoCentavos = centavosFracionados(custo._sum.custoMicroCentavos);
  const usados = Math.max(0, -(creditos._sum.quantidade ?? 0));
  return { centavosPorCredito: usados > 0 ? custoCentavos / usados : null, creditos: usados, custoCentavos };
}
