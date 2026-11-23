import { MomentoRetrato, NotificationType, StatusVendaCanal, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { competenciaDe as competenciaTexto } from "../dominio/imposto";
import { fimDoMes, inicioDoMes, somarMeses } from "../dominio/periodo";
import { calcularIndicadores, obterConfigRelatorio, type ConfigRelatorio } from "../relatorios/motor";

export const VERSAO_RECALCULO_CICLO19 = 11;
export const MESES_DO_RETRATO = 14;
export const DIFERENCA_MINIMA_AVISO_CENTAVOS = 100;
const STATUS_VALIDOS: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];

export function configDasRegrasAntigas(config: ConfigRelatorio): ConfigRelatorio {
  return { ...config, notaIncluiFrete: false, aliquotas: { padrao: config.aliquotaImposto, porCompetencia: {} } };
}

export interface ValoresDoRetrato {
  competencia: string;
  faturamento: number;
  faturamentoComFrete: number;
  frete: number;
  imposto: number;
  custo: number;
  margem: number;
  lucro: number;
}

export function mesesDoRetrato(agora: Date, quantidade = MESES_DO_RETRATO): Date[] {
  return Array.from({ length: quantidade }, (_, i) => inicioDoMes(somarMeses(agora, -i))).reverse();
}

export async function calcularRetrato(userId: string, momento: MomentoRetrato, agora: Date = new Date()): Promise<ValoresDoRetrato[]> {
  const configAtual = await obterConfigRelatorio(userId);
  const config = momento === MomentoRetrato.ANTES ? configDasRegrasAntigas(configAtual) : configAtual;
  const resultado: ValoresDoRetrato[] = [];
  for (const inicio of mesesDoRetrato(agora)) {
    const fim = fimDoMes(inicio);
    const [indicadores, fretes] = await Promise.all([
      calcularIndicadores(userId, inicio, fim, { config }),
      prisma.vendaCanal.aggregate({
        where: { userId, status: { in: STATUS_VALIDOS }, dataVenda: { gte: inicio, lte: fim } },
        _sum: { freteComprador: true, freteVendedor: true },
      }),
    ]);
    const freteComprador = fretes._sum.freteComprador ?? 0;
    const freteVendedor = fretes._sum.freteVendedor ?? 0;
    resultado.push({
      competencia: competenciaTexto(inicio),
      faturamento: indicadores.faturamento,
      faturamentoComFrete:
        indicadores.faturamento + freteComprador + (momento === MomentoRetrato.ANTES ? freteVendedor : 0),
      frete: indicadores.custosVariaveis.frete,
      imposto: indicadores.impostos,
      custo: indicadores.cmv,
      margem: indicadores.margemContribuicao,
      lucro: indicadores.lucroLiquido,
    });
  }
  return resultado;
}

export async function gravarRetrato(
  userId: string,
  versao: number,
  momento: MomentoRetrato,
  agora: Date = new Date()
): Promise<boolean> {
  const existente = await prisma.retratoFinanceiroMensal.count({ where: { userId, versao, momento } });
  if (existente > 0) return false;
  const valores = await calcularRetrato(userId, momento, agora);
  await prisma.retratoFinanceiroMensal.createMany({
    data: valores.map((v) => ({ ...v, userId, versao, momento })),
    skipDuplicates: true,
  });
  return true;
}

export interface MesComparado {
  competencia: string;
  antes: ValoresDoRetrato;
  depois: ValoresDoRetrato | null;
}

export async function compararRetratos(userId: string, versao = VERSAO_RECALCULO_CICLO19): Promise<MesComparado[]> {
  const linhas = await prisma.retratoFinanceiroMensal.findMany({
    where: { userId, versao },
    orderBy: { competencia: "asc" },
  });
  const antes = linhas.filter((l) => l.momento === MomentoRetrato.ANTES);
  const depois = new Map(linhas.filter((l) => l.momento === MomentoRetrato.DEPOIS).map((l) => [l.competencia, l]));
  return antes.map((a) => ({ competencia: a.competencia, antes: a, depois: depois.get(a.competencia) ?? null }));
}

export function mesParaAviso(meses: MesComparado[], agora: Date = new Date()): MesComparado | null {
  const comDiferenca = meses.filter(
    (m) => m.depois && Math.abs(m.depois.lucro - m.antes.lucro) >= DIFERENCA_MINIMA_AVISO_CENTAVOS
  );
  if (comDiferenca.length === 0) return null;
  const mesPassado = competenciaTexto(somarMeses(agora, -1));
  return (
    comDiferenca.find((m) => m.competencia === mesPassado) ??
    [...comDiferenca].sort((a, b) => Math.abs(b.depois!.lucro - b.antes.lucro) - Math.abs(a.depois!.lucro - a.antes.lucro))[0]
  );
}

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function nomeDoMes(competencia: string): string {
  const [ano, mes] = competencia.split("-").map(Number);
  return new Date(Date.UTC(ano, mes - 1, 15)).toLocaleDateString("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function textoDoAviso(mes: MesComparado): string {
  return `Recalculamos frete, custo e imposto com os dados do Mercado Livre. O lucro de ${nomeDoMes(mes.competencia)} mudou de ${reais(
    mes.antes.lucro
  )} para ${reais(mes.depois!.lucro)}. Veja o que mudou.`;
}

export async function concluirRecalculoSeTerminou(
  userId: string,
  pendente: { tarefas: number; aguardandoDetalhes: number },
  agora: Date = new Date()
): Promise<boolean> {
  if (pendente.tarefas > 0 || pendente.aguardandoDetalhes > 0) return false;
  const versao = VERSAO_RECALCULO_CICLO19;
  const [antes, depois] = await Promise.all([
    prisma.retratoFinanceiroMensal.count({ where: { userId, versao, momento: MomentoRetrato.ANTES } }),
    prisma.retratoFinanceiroMensal.count({ where: { userId, versao, momento: MomentoRetrato.DEPOIS } }),
  ]);
  if (antes === 0 || depois > 0) return false;
  await gravarRetrato(userId, versao, MomentoRetrato.DEPOIS, agora);
  const mes = mesParaAviso(await compararRetratos(userId, versao), agora);
  if (!mes) return true;
  const destinatarios = await prisma.user.findMany({
    where: { OR: [{ id: userId }, { contaId: userId, role: UserRole.ADMIN }], bloqueadoEm: null },
    select: { id: true },
  });
  await prisma.notification.createMany({
    data: destinatarios.map((d) => ({
      userId: d.id,
      type: NotificationType.RECALCULO_FINANCEIRO,
      title: "Os números do Financeiro foram recalculados",
      body: textoDoAviso(mes),
      link: "/financeiro/o-que-mudou",
    })),
  });
  return true;
}
