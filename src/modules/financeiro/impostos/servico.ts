import { AnexoSimples, OpcaoIbsCbs, OrigemAliquota, Prisma, RegimeTributario, StatusVendaCanal } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { invalidarCacheFinanceiro } from "../relatorios/cache";
import { buscarVendasParaCalculo, calcularVenda, obterConfigRelatorio } from "../relatorios/motor";
import { inicioDoMes } from "../dominio/periodo";
import {
  competenciaAnterior,
  competenciaDe,
  lerAliquotasPorTributo,
  resolverAliquota,
  somarTributos,
  type AliquotasPorTributo,
  type OrigemAliquotaUsada,
} from "../dominio/imposto";
import { aliquotaEfetivaAnexoI, type FaixaSimples } from "../dominio/simplesNacional";

export const DIVERGENCIA_MAXIMA_PONTOS = 0.005;
const STATUS_RECEITA: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];
const UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

export class ImpostoError extends Error {}

export interface PerfilFiscal {
  regimeTributario: RegimeTributario;
  anexoSimples: AnexoSimples;
  uf: string | null;
  notaIncluiFrete: boolean;
  opcaoIbsCbs2027: OpcaoIbsCbs;
  aliquotaPadrao: number;
  aliquotasPorTributo: AliquotasPorTributo;
  somaTributos: number;
  aliquotasPorUfDestino: Record<string, number>;
}

function lerPorUf(valor: unknown): Record<string, number> {
  if (!valor || typeof valor !== "object") return {};
  return Object.fromEntries(
    Object.entries(valor as Record<string, unknown>).filter(
      ([uf, v]) => UFS.has(uf) && typeof v === "number" && v >= 0 && v < 1
    ) as Array<[string, number]>
  );
}

export async function obterPerfilFiscal(userId: string): Promise<PerfilFiscal> {
  const config = await prisma.configuracaoGeral.findUnique({ where: { userId } });
  const tributos = lerAliquotasPorTributo(config?.aliquotasPorTributo);
  return {
    regimeTributario: config?.regimeTributario ?? RegimeTributario.SIMPLES,
    anexoSimples: config?.anexoSimples ?? AnexoSimples.I,
    uf: config?.uf ?? null,
    notaIncluiFrete: config?.notaIncluiFrete ?? true,
    opcaoIbsCbs2027: config?.opcaoIbsCbs2027 ?? OpcaoIbsCbs.NAO_INFORMADO,
    aliquotaPadrao: config?.aliquotaImposto ?? 0,
    aliquotasPorTributo: tributos,
    somaTributos: somarTributos(tributos),
    aliquotasPorUfDestino: lerPorUf(config?.aliquotasPorUfDestino),
  };
}

export interface EntradaPerfilFiscal {
  regimeTributario?: RegimeTributario;
  anexoSimples?: AnexoSimples;
  uf?: string | null;
  notaIncluiFrete?: boolean;
  opcaoIbsCbs2027?: OpcaoIbsCbs;
  aliquotaPadrao?: number;
  aliquotasPorTributo?: AliquotasPorTributo;
  aliquotasPorUfDestino?: Record<string, number>;
}

function aliquotaValida(valor: unknown, campo: string): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor >= 1) {
    throw new ImpostoError(`${campo} deve ser um número entre 0 e 1`);
  }
  return valor;
}

export async function salvarPerfilFiscal(userId: string, entrada: EntradaPerfilFiscal): Promise<PerfilFiscal> {
  const dados: Prisma.ConfiguracaoGeralUncheckedUpdateInput = {};
  if (entrada.regimeTributario !== undefined) {
    if (!Object.values(RegimeTributario).includes(entrada.regimeTributario)) throw new ImpostoError("Regime inválido");
    dados.regimeTributario = entrada.regimeTributario;
  }
  if (entrada.anexoSimples !== undefined) {
    if (!Object.values(AnexoSimples).includes(entrada.anexoSimples)) throw new ImpostoError("Anexo inválido");
    dados.anexoSimples = entrada.anexoSimples;
  }
  if (entrada.uf !== undefined) {
    const uf = entrada.uf ? entrada.uf.toUpperCase() : null;
    if (uf && !UFS.has(uf)) throw new ImpostoError("UF inválida");
    dados.uf = uf;
  }
  if (entrada.notaIncluiFrete !== undefined) dados.notaIncluiFrete = Boolean(entrada.notaIncluiFrete);
  if (entrada.opcaoIbsCbs2027 !== undefined) {
    if (!Object.values(OpcaoIbsCbs).includes(entrada.opcaoIbsCbs2027)) throw new ImpostoError("Opção do IBS/CBS inválida");
    dados.opcaoIbsCbs2027 = entrada.opcaoIbsCbs2027;
  }
  if (entrada.aliquotaPadrao !== undefined) dados.aliquotaImposto = aliquotaValida(entrada.aliquotaPadrao, "aliquotaPadrao");
  if (entrada.aliquotasPorTributo !== undefined) {
    const tributos = lerAliquotasPorTributo(entrada.aliquotasPorTributo);
    dados.aliquotasPorTributo = tributos as Prisma.InputJsonValue;
  }
  if (entrada.aliquotasPorUfDestino !== undefined) {
    dados.aliquotasPorUfDestino = lerPorUf(entrada.aliquotasPorUfDestino) as Prisma.InputJsonValue;
  }
  await prisma.configuracaoGeral.upsert({
    where: { userId },
    create: { ...(dados as Prisma.ConfiguracaoGeralUncheckedCreateInput), userId },
    update: dados,
  });
  await invalidarCacheFinanceiro(userId);
  return obterPerfilFiscal(userId);
}

function inicioDaCompetencia(competencia: string): Date {
  const [ano, mes] = competencia.split("-").map(Number);
  return inicioDoMes(new Date(Date.UTC(ano, mes - 1, 15, 12)));
}

export async function receitaBrutaDoPeriodo(userId: string, desde: Date, ate: Date, notaIncluiFrete: boolean): Promise<number> {
  const soma = await prisma.vendaCanal.aggregate({
    where: { userId, status: { in: STATUS_RECEITA }, dataVenda: { gte: desde, lt: ate } },
    _sum: { faturamentoBruto: true, valorEstornado: true, freteComprador: true },
  });
  return (
    (soma._sum.faturamentoBruto ?? 0) -
    (soma._sum.valorEstornado ?? 0) +
    (notaIncluiFrete ? soma._sum.freteComprador ?? 0 : 0)
  );
}

export async function rbt12(userId: string, competencia: string, notaIncluiFrete: boolean): Promise<number> {
  return receitaBrutaDoPeriodo(
    userId,
    inicioDaCompetencia(competenciaAnterior(competencia, 12)),
    inicioDaCompetencia(competencia),
    notaIncluiFrete
  );
}

export type TipoAvisoImposto = "DIVERGE_DO_CONTADOR" | "MUDOU_DE_FAIXA" | "SEM_ALIQUOTA_DO_MES" | "ACIMA_DO_SIMPLES";

export interface AvisoImposto {
  tipo: TipoAvisoImposto;
  mensagem: string;
}

export interface LinhaAliquotaMensal {
  competencia: string;
  informada: { aliquota: number; origem: OrigemAliquota; observacao: string | null } | null;
  usada: { aliquota: number; origem: OrigemAliquotaUsada; competenciaFonte: string | null; estimada: boolean };
  calculada: { aliquota: number; rbt12: number; faixa: FaixaSimples } | null;
  receitaDoMes: number;
  impostoEstimado: number;
  dasPago: number | null;
  diferencaDas: number | null;
  avisos: AvisoImposto[];
}

function pontos(aliquota: number): string {
  return `${(aliquota * 100).toFixed(2).replace(".", ",")}%`;
}

export async function tabelaDeAliquotas(userId: string, meses = 12, agora: Date = new Date()): Promise<LinhaAliquotaMensal[]> {
  const perfil = await obterPerfilFiscal(userId);
  const config = await obterConfigRelatorio(userId);
  const atual = competenciaDe(agora);
  const competencias = Array.from({ length: meses }, (_, i) => competenciaAnterior(atual, i));
  const maisAntiga = competencias[competencias.length - 1];

  const [informadas, vendas] = await Promise.all([
    prisma.aliquotaMensal.findMany({ where: { userId, competencia: { in: competencias } } }),
    buscarVendasParaCalculo(userId, inicioDaCompetencia(maisAntiga), agora, {}),
  ]);
  const porCompetencia = new Map(informadas.map((a) => [a.competencia, a]));

  const porMes = new Map<string, { receita: number; imposto: number }>();
  for (const venda of vendas) {
    const calculo = calcularVenda(venda, config);
    if (!calculo.valida) continue;
    const c = competenciaDe(venda.dataVenda);
    const atualMes = porMes.get(c) ?? { receita: 0, imposto: 0 };
    atualMes.receita += calculo.memoriaImposto.base;
    atualMes.imposto += calculo.imposto;
    porMes.set(c, atualMes);
  }

  const usaSimplesAnexoI = perfil.regimeTributario === RegimeTributario.SIMPLES && perfil.anexoSimples === AnexoSimples.I;
  const calculadas = new Map<string, { aliquota: number; rbt12: number; faixa: FaixaSimples } | null>();
  const alvoCalculo = usaSimplesAnexoI ? [...competencias, competenciaAnterior(maisAntiga)] : [];
  await Promise.all(
    alvoCalculo.map(async (c) => {
      const receita = await rbt12(userId, c, perfil.notaIncluiFrete);
      const efetiva = aliquotaEfetivaAnexoI(receita);
      calculadas.set(c, efetiva ? { aliquota: efetiva.aliquota, rbt12: receita, faixa: efetiva.faixa } : null);
    })
  );

  return competencias.map((competencia) => {
    const informada = porCompetencia.get(competencia) ?? null;
    const usada = resolverAliquota(competencia, config.aliquotas ?? { padrao: config.aliquotaImposto, porCompetencia: {} });
    const calculada = calculadas.get(competencia) ?? null;
    const anterior = calculadas.get(competenciaAnterior(competencia)) ?? null;
    const mes = porMes.get(competencia) ?? { receita: 0, imposto: 0 };
    const avisos: AvisoImposto[] = [];

    if (!informada) {
      avisos.push({
        tipo: "SEM_ALIQUOTA_DO_MES",
        mensagem: usada.competenciaFonte
          ? `Sem alíquota de ${competencia}: usando a de ${usada.competenciaFonte} (${pontos(usada.aliquota)}) como estimativa.`
          : `Sem alíquota de ${competencia}: usando a alíquota padrão (${pontos(usada.aliquota)}) como estimativa.`,
      });
    }
    if (usaSimplesAnexoI && calculadas.has(competencia) && calculada == null) {
      avisos.push({ tipo: "ACIMA_DO_SIMPLES", mensagem: "Receita dos últimos 12 meses acima de R$ 4,8 milhões, o teto do Simples Nacional." });
    }
    if (informada && calculada && Math.abs(informada.aliquota - calculada.aliquota) > DIVERGENCIA_MAXIMA_PONTOS) {
      avisos.push({
        tipo: "DIVERGE_DO_CONTADOR",
        mensagem: `A alíquota informada (${pontos(informada.aliquota)}) está a mais de 0,5 ponto da calculada pelo faturamento do Skubo (${pontos(
          calculada.aliquota
        )}). Vale confirmar com o contador.`,
      });
    }
    if (calculada && anterior && calculada.faixa.ordem !== anterior.faixa.ordem) {
      avisos.push({
        tipo: "MUDOU_DE_FAIXA",
        mensagem: `A loja passou da ${anterior.faixa.ordem}ª para a ${calculada.faixa.ordem}ª faixa do Anexo I. A alíquota do contador deve mudar.`,
      });
    }

    const dasPago = informada?.dasPagoCentavos ?? null;
    return {
      competencia,
      informada: informada ? { aliquota: informada.aliquota, origem: informada.origem, observacao: informada.observacao } : null,
      usada: { aliquota: usada.aliquota, origem: usada.origem, competenciaFonte: usada.competenciaFonte, estimada: usada.estimada },
      calculada,
      receitaDoMes: mes.receita,
      impostoEstimado: mes.imposto,
      dasPago,
      diferencaDas: dasPago == null ? null : dasPago - mes.imposto,
      avisos,
    };
  });
}

export interface EntradaAliquotaMensal {
  competencia: string;
  aliquota: number;
  origem?: OrigemAliquota;
  observacao?: string | null;
  dasPagoCentavos?: number | null;
}

export async function salvarAliquotaMensal(userId: string, entrada: EntradaAliquotaMensal) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(entrada.competencia)) throw new ImpostoError("Competência no formato AAAA-MM");
  const aliquota = aliquotaValida(entrada.aliquota, "aliquota");
  const origem = entrada.origem && Object.values(OrigemAliquota).includes(entrada.origem) ? entrada.origem : OrigemAliquota.CONTADOR;
  const das = entrada.dasPagoCentavos;
  if (das != null && (!Number.isInteger(das) || das < 0)) throw new ImpostoError("DAS pago deve ser em centavos, inteiro e positivo");
  const observacao = entrada.observacao?.trim().slice(0, 300) || null;
  const salvo = await prisma.aliquotaMensal.upsert({
    where: { userId_competencia: { userId, competencia: entrada.competencia } },
    create: { userId, competencia: entrada.competencia, aliquota, origem, observacao, dasPagoCentavos: das ?? null },
    update: { aliquota, origem, observacao, ...(das !== undefined ? { dasPagoCentavos: das } : {}) },
  });
  await invalidarCacheFinanceiro(userId);
  return salvo;
}

export async function removerAliquotaMensal(userId: string, competencia: string): Promise<void> {
  await prisma.aliquotaMensal.deleteMany({ where: { userId, competencia } });
  await invalidarCacheFinanceiro(userId);
}
