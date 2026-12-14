import type { OrigemChaveIa } from "@prisma/client";
import { prisma, type ClienteTransacao } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { urlDoApp } from "@/modules/email/config";
import { MICRO_POR_CENTAVO, somarCustoMicroCentavos } from "@/modules/ia/precos";
import { tetoDiarioPlataformaCentavos, tetoMensalPlataformaCentavos } from "./config";
import { AGORA_UTC, emUtc } from "./sql";
import type { IdAgente } from "./agentes";

export type DegrauOrcamento = "PRINCIPAL" | "RAPIDO" | "FOLGA" | "SO_CODIGO";
export type NivelModelo = "PRINCIPAL" | "RAPIDO";

const FRACAO_PRINCIPAL = 0.8;
const FRACAO_FOLGA = 1.1;
const DIA_MS = 24 * 60 * 60 * 1000;

export interface CicloOrcamento {
  chave: string;
  inicio: Date;
  fim: Date;
}

export interface EntradaDegrau {
  usadoMicro: number;
  tetoMicro: number;
  temCreditoPago: boolean;
  disjuntorDesligado: boolean;
}

export function degrauDoConsumo(entrada: EntradaDegrau): DegrauOrcamento {
  if (entrada.disjuntorDesligado || entrada.tetoMicro <= 0) return "SO_CODIGO";
  if (entrada.usadoMicro < entrada.tetoMicro * FRACAO_PRINCIPAL) return "PRINCIPAL";
  if (entrada.usadoMicro < entrada.tetoMicro) return "RAPIDO";
  if (entrada.temCreditoPago && entrada.usadoMicro < entrada.tetoMicro * FRACAO_FOLGA) return "FOLGA";
  return "SO_CODIGO";
}

export function limiteParaNivel(nivel: NivelModelo, tetoMicro: number, temCreditoPago: boolean): number {
  if (nivel === "PRINCIPAL") return Math.floor(tetoMicro * FRACAO_PRINCIPAL);
  return Math.floor(tetoMicro * (temCreditoPago ? FRACAO_FOLGA : 1));
}

export function nivelDoDisjuntor(usado: number, teto: number): 0 | 50 | 80 | 100 {
  if (teto <= 0) return 0;
  const fracao = usado / teto;
  if (fracao >= 1) return 100;
  if (fracao >= 0.8) return 80;
  if (fracao >= 0.5) return 50;
  return 0;
}

const competenciaSp = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });

function partesSp(data: Date): { ano: number; mes: number; dia: number } {
  const [ano, mes, dia] = competenciaSp.format(data).split("-").map(Number);
  return { ano, mes, dia };
}

function inicioSp(ano: number, mes: number, dia = 1): Date {
  return new Date(Date.UTC(ano, mes - 1, dia, 3, 0, 0));
}

export function cicloDoMes(agora: Date): CicloOrcamento {
  const { ano, mes } = partesSp(agora);
  const inicio = inicioSp(ano, mes);
  const fim = mes === 12 ? inicioSp(ano + 1, 1) : inicioSp(ano, mes + 1);
  return { chave: `mes:${ano}-${String(mes).padStart(2, "0")}`, inicio, fim };
}

export function inicioDoDiaSp(agora: Date): Date {
  const { ano, mes, dia } = partesSp(agora);
  return inicioSp(ano, mes, dia);
}

export interface EstadoDisjuntor {
  dia: { usadoMicro: number; tetoMicro: number; nivel: 0 | 50 | 80 | 100 };
  mes: { usadoMicro: number; tetoMicro: number; nivel: 0 | 50 | 80 | 100 };
  desligado: boolean;
}

const memoria = globalThis as typeof globalThis & { __disjuntorEquipeIa?: { valor: EstadoDisjuntor; expiraEm: number } | null };

export function invalidarDisjuntor(): void {
  memoria.__disjuntorEquipeIa = null;
}

async function avisarDisjuntor(janela: "dia" | "mes", referencia: string, nivel: 50 | 80 | 100, usadoMicro: number, tetoMicro: number) {
  const reais = (micro: number) => (micro / MICRO_POR_CENTAVO / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const titulo =
    nivel === 100
      ? `Equipe IA parou: o teto ${janela === "dia" ? "diário" : "mensal"} da plataforma acabou`
      : `Equipe IA usou ${nivel}% do teto ${janela === "dia" ? "diário" : "mensal"} da plataforma`;
  const texto =
    nivel === 100
      ? `O custo de IA da Equipe chegou a ${reais(usadoMicro)} de ${reais(tetoMicro)}. Todas as lojas foram para o modo só código, menos as de chave própria. As perguntas continuam chegando para as pessoas.`
      : `O custo de IA da Equipe está em ${reais(usadoMicro)} de ${reais(tetoMicro)}.`;
  for (const email of emailsAdminPlataforma()) {
    await enviarEmailSemFalhar({
      para: email,
      modelo: "aviso-plataforma",
      dados: { titulo, texto, link: `${urlDoApp()}/admin/equipe-ia`, rotuloLink: "Abrir a Equipe IA no admin" },
      chaveIdempotencia: `equipe-ia-disjuntor:${janela}:${referencia}:${nivel}:${email}`,
      categoria: "TRANSACIONAL",
    });
  }
}

export async function estadoDoDisjuntor(agora: Date = new Date(), usarCache = true): Promise<EstadoDisjuntor> {
  const cache = memoria.__disjuntorEquipeIa;
  if (usarCache && cache && cache.expiraEm > agora.getTime()) return cache.valor;
  const inicioDia = inicioDoDiaSp(agora);
  const ciclo = cicloDoMes(agora);
  const filtro = { agente: { not: null }, origemChave: "PLATAFORMA" as OrigemChaveIa };
  const [usadoDia, usadoMes] = await Promise.all([
    somarCustoMicroCentavos({ ...filtro, createdAt: { gte: inicioDia } }),
    somarCustoMicroCentavos({ ...filtro, createdAt: { gte: ciclo.inicio } }),
  ]);
  const tetoDia = tetoDiarioPlataformaCentavos() * MICRO_POR_CENTAVO;
  const tetoMes = tetoMensalPlataformaCentavos() * MICRO_POR_CENTAVO;
  const valor: EstadoDisjuntor = {
    dia: { usadoMicro: usadoDia, tetoMicro: tetoDia, nivel: nivelDoDisjuntor(usadoDia, tetoDia) },
    mes: { usadoMicro: usadoMes, tetoMicro: tetoMes, nivel: nivelDoDisjuntor(usadoMes, tetoMes) },
    desligado: false,
  };
  valor.desligado = valor.dia.nivel === 100 || valor.mes.nivel === 100;
  memoria.__disjuntorEquipeIa = { valor, expiraEm: agora.getTime() + 30_000 };
  if (valor.dia.nivel > 0) await avisarDisjuntor("dia", inicioDia.toISOString().slice(0, 10), valor.dia.nivel as 50 | 80 | 100, usadoDia, tetoDia);
  if (valor.mes.nivel > 0) await avisarDisjuntor("mes", ciclo.chave, valor.mes.nivel as 50 | 80 | 100, usadoMes, tetoMes);
  return valor;
}

export interface PedidoReserva {
  contaId: string;
  chave: string;
  ciclo: CicloOrcamento;
  tetoMicro: number;
  nivel: NivelModelo;
  maxMicro: number;
  temCreditoPago: boolean;
  origemChave?: OrigemChaveIa;
  agora?: Date;
}

export interface ResultadoReserva {
  ok: boolean;
  degrau: DegrauOrcamento;
  reservaId: string | null;
  motivo: "OK" | "DISJUNTOR" | "TETO" | "NIVEL" | "REPETIDA";
}

interface LinhaOrcamento {
  id: string;
  tetoMicroCentavos: bigint;
  reservadoMicroCentavos: bigint;
  gastoMicroCentavos: bigint;
  folgaAvisadaEm: Date | null;
}

async function linhaTravada(tx: ClienteTransacao, contaId: string, ciclo: CicloOrcamento, tetoMicro: number): Promise<LinhaOrcamento> {
  await tx.$executeRaw`
    INSERT INTO "orcamentos_ia_conta" ("id", "contaId", "ciclo", "inicio", "fim", "tetoMicroCentavos", "updatedAt")
    VALUES (gen_random_uuid()::text, ${contaId}, ${ciclo.chave}, ${emUtc(ciclo.inicio)}, ${emUtc(ciclo.fim)}, ${BigInt(Math.round(tetoMicro))}, ${AGORA_UTC})
    ON CONFLICT ("contaId", "ciclo") DO UPDATE SET "tetoMicroCentavos" = EXCLUDED."tetoMicroCentavos", "updatedAt" = ${AGORA_UTC}`;
  const [linha] = await tx.$queryRaw<LinhaOrcamento[]>`
    SELECT "id", "tetoMicroCentavos", "reservadoMicroCentavos", "gastoMicroCentavos", "folgaAvisadaEm"
    FROM "orcamentos_ia_conta" WHERE "contaId" = ${contaId} AND "ciclo" = ${ciclo.chave}
    FOR UPDATE`;
  return linha;
}

async function avisarFolga(contaId: string, orcamentoId: string): Promise<void> {
  const { count } = await prisma.orcamentoIaConta.updateMany({ where: { id: orcamentoId, folgaAvisadaEm: null }, data: { folgaAvisadaEm: new Date() } });
  if (count === 0) return;
  for (const email of emailsAdminPlataforma()) {
    await enviarEmailSemFalhar({
      para: email,
      modelo: "aviso-plataforma",
      dados: {
        titulo: "Loja passou do teto de custo e segue na folga",
        texto: `A conta ${contaId} chegou ao teto de custo de IA do ciclo, mas ainda tem crédito pago. O modelo rápido segue atendendo com folga de 10% do teto.`,
        link: `${urlDoApp()}/admin/equipe-ia`,
        rotuloLink: "Ver a conta no admin",
      },
      chaveIdempotencia: `equipe-ia-folga:${orcamentoId}:${email}`,
      categoria: "TRANSACIONAL",
    });
  }
}

export async function reservarOrcamento(pedido: PedidoReserva): Promise<ResultadoReserva> {
  if (pedido.origemChave === "CLIENTE") return { ok: true, degrau: "PRINCIPAL", reservaId: null, motivo: "OK" };
  const existente = await prisma.reservaOrcamentoIa.findUnique({ where: { chave: pedido.chave } });
  if (existente) return { ok: existente.acertadaEm === null, degrau: "RAPIDO", reservaId: existente.id, motivo: "REPETIDA" };

  const disjuntor = await estadoDoDisjuntor(pedido.agora ?? new Date());
  if (disjuntor.desligado) return { ok: false, degrau: "SO_CODIGO", reservaId: null, motivo: "DISJUNTOR" };

  const resultado = await prisma.$transaction(async (tx) => {
    const linha = await linhaTravada(tx, pedido.contaId, pedido.ciclo, pedido.tetoMicro);
    const usado = Number(linha.gastoMicroCentavos) + Number(linha.reservadoMicroCentavos);
    const teto = Number(linha.tetoMicroCentavos);
    const degrau = degrauDoConsumo({ usadoMicro: usado, tetoMicro: teto, temCreditoPago: pedido.temCreditoPago, disjuntorDesligado: false });
    if (degrau === "SO_CODIGO") return { ok: false, degrau, reservaId: null, motivo: "TETO" as const, orcamentoId: linha.id };
    if (pedido.nivel === "PRINCIPAL" && degrau !== "PRINCIPAL") return { ok: false, degrau, reservaId: null, motivo: "NIVEL" as const, orcamentoId: linha.id };
    const limite = limiteParaNivel(pedido.nivel, teto, pedido.temCreditoPago);
    if (usado + pedido.maxMicro > limite) return { ok: false, degrau, reservaId: null, motivo: "TETO" as const, orcamentoId: linha.id };
    await tx.orcamentoIaConta.update({
      where: { id: linha.id },
      data: { reservadoMicroCentavos: { increment: BigInt(Math.round(pedido.maxMicro)) } },
    });
    const reserva = await tx.reservaOrcamentoIa.create({
      data: {
        contaId: pedido.contaId,
        orcamentoId: linha.id,
        chave: pedido.chave,
        valorMicroCentavos: BigInt(Math.round(pedido.maxMicro)),
      },
    });
    const folga = usado + pedido.maxMicro > teto;
    return { ok: true, degrau: folga ? ("FOLGA" as const) : degrau, reservaId: reserva.id, motivo: "OK" as const, orcamentoId: linha.id };
  });

  if (resultado.degrau === "FOLGA") await avisarFolga(pedido.contaId, resultado.orcamentoId).catch(() => undefined);
  return { ok: resultado.ok, degrau: resultado.degrau, reservaId: resultado.reservaId, motivo: resultado.motivo };
}

export async function acertarOrcamento(chave: string, gastoMicro: number): Promise<boolean> {
  const reserva = await prisma.reservaOrcamentoIa.findUnique({ where: { chave } });
  if (!reserva || reserva.acertadaEm) return false;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "orcamentos_ia_conta" WHERE "id" = ${reserva.orcamentoId} FOR UPDATE`;
    const { count } = await tx.reservaOrcamentoIa.updateMany({
      where: { id: reserva.id, acertadaEm: null },
      data: { acertadaEm: new Date(), gastoMicroCentavos: BigInt(Math.max(0, Math.round(gastoMicro))) },
    });
    if (count === 0) return false;
    await tx.orcamentoIaConta.update({
      where: { id: reserva.orcamentoId },
      data: {
        reservadoMicroCentavos: { decrement: reserva.valorMicroCentavos },
        gastoMicroCentavos: { increment: BigInt(Math.max(0, Math.round(gastoMicro))) },
      },
    });
    return true;
  });
}

export async function liberarReservasVencidas(agora: Date = new Date(), minutos = 15): Promise<number> {
  const vencidas = await prisma.reservaOrcamentoIa.findMany({
    where: { acertadaEm: null, createdAt: { lt: new Date(agora.getTime() - minutos * 60_000) } },
    take: 200,
  });
  let liberadas = 0;
  for (const reserva of vencidas) {
    if (await acertarOrcamento(reserva.chave, Number(reserva.valorMicroCentavos))) liberadas++;
  }
  return liberadas;
}

export interface ConsumoDoCiclo {
  ciclo: CicloOrcamento;
  tetoMicro: number;
  gastoMicro: number;
  reservadoMicro: number;
  percentual: number;
}

export async function consumoDoCiclo(contaId: string, ciclo: CicloOrcamento, tetoMicro: number): Promise<ConsumoDoCiclo> {
  const linha = await prisma.orcamentoIaConta.findUnique({ where: { contaId_ciclo: { contaId, ciclo: ciclo.chave } } });
  const gasto = Number(linha?.gastoMicroCentavos ?? 0);
  const reservado = Number(linha?.reservadoMicroCentavos ?? 0);
  const teto = linha ? Number(linha.tetoMicroCentavos) : tetoMicro;
  return {
    ciclo,
    tetoMicro: teto,
    gastoMicro: gasto,
    reservadoMicro: reservado,
    percentual: teto > 0 ? Math.min(999, Math.round(((gasto + reservado) / teto) * 100)) : 100,
  };
}

export function diasRestantes(ciclo: CicloOrcamento, agora: Date): number {
  return Math.max(0, Math.ceil((ciclo.fim.getTime() - agora.getTime()) / DIA_MS));
}

export async function agenteAcimaDaFatia(contaId: string, agente: IdAgente, agora: Date = new Date()): Promise<boolean> {
  const { planoDaConta } = await import("./plano");
  const plano = await planoDaConta(contaId, agora);
  const fatia = plano.tetoMicro * (plano.oferta.fracaoPorAgente[agente] ?? 1);
  const usado = await prisma.usoIa.aggregate({ where: { userId: contaId, agente, createdAt: { gte: plano.ciclo.inicio } }, _sum: { custoMicroCentavos: true } });
  return Number(usado._sum.custoMicroCentavos ?? 0) > fatia;
}
