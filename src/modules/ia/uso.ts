import { type OrigemChaveIa, PapelMensagemIa, RecursoIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { fimDoMes, inicioDoMes } from "@/modules/financeiro/dominio/periodo";
import {
  DIAS_TESTE,
  TESTE_MENSAGENS_SEM_PRECO,
  cotacaoDolar,
  mensagensMensais,
  orcamentoMensalCentavos,
  precosConfigurados,
  precosDoModelo,
  testeOrcamentoCentavos,
} from "./config";
import { IaIndisponivelError } from "./erros";
import { MICRO_POR_CENTAVO, custoEmMicroCentavos, obterTabelaPrecos, somarCustoMicroCentavos } from "./precos";

const DIA_MS = 24 * 60 * 60 * 1000;
const RECURSOS_QUE_CONTAM_COMO_MENSAGEM = [RecursoIa.ANALISE_CONTROLE, RecursoIa.EXPLICACAO, RecursoIa.RESUMO_SEMANAL];
export const RECURSOS_DO_AGENTE: RecursoIa[] = [RecursoIa.AGENTE_INTERPRETACAO, RecursoIa.AGENTE_SUPORTE, RecursoIa.AGENTE_TRANSCRICAO];

export interface UsoTokens {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
}

export function estimarCustoCentavos(modelo: string, uso: UsoTokens): number | null {
  const precos = precosDoModelo(modelo);
  if (!precos) return null;
  const dolares =
    (uso.input_tokens * precos.entrada +
      uso.output_tokens * precos.saida +
      (uso.cache_read_input_tokens ?? 0) * precos.cacheLeitura +
      (uso.cache_creation_input_tokens ?? 0) * precos.cacheEscrita) /
    1_000_000;
  return Math.round(dolares * cotacaoDolar() * 100);
}

export interface RegistroUsoIa {
  contaId: string;
  autorId: string | null;
  recurso: RecursoIa;
  modelo: string;
  uso: UsoTokens | null;
  duracaoMs: number;
  sucesso: boolean;
  codigoErro?: string | null;
  versaoPrompt?: string | null;
  custoCentavos?: number | null;
  custoMicroCentavos?: number | null;
  agente?: string | null;
  trabalhoId?: string | null;
  origemChave?: OrigemChaveIa;
}

async function calcularCustos(registro: RegistroUsoIa): Promise<{ centavos: number | null; micro: number | null }> {
  if (registro.custoMicroCentavos !== undefined && registro.custoMicroCentavos !== null) {
    return { centavos: Math.round(registro.custoMicroCentavos / MICRO_POR_CENTAVO), micro: registro.custoMicroCentavos };
  }
  if (registro.custoCentavos !== undefined) {
    return { centavos: registro.custoCentavos, micro: registro.custoCentavos === null ? null : registro.custoCentavos * MICRO_POR_CENTAVO };
  }
  if (!registro.uso) return { centavos: null, micro: null };
  const tabela = await obterTabelaPrecos();
  const micro = custoEmMicroCentavos(tabela, registro.modelo, registro.uso);
  if (micro === null) {
    const antigo = estimarCustoCentavos(registro.modelo, registro.uso);
    return { centavos: antigo, micro: antigo === null ? null : antigo * MICRO_POR_CENTAVO };
  }
  return { centavos: Math.round(micro / MICRO_POR_CENTAVO), micro };
}

export async function registrarUsoIa(registro: RegistroUsoIa): Promise<string | null> {
  const uso = registro.uso;
  if (process.env.NODE_ENV !== "test") {
    console.info("[IA_USO]", {
      conta: registro.contaId,
      autor: registro.autorId,
      recurso: registro.recurso,
      modelo: registro.modelo,
      tokensEntrada: uso?.input_tokens ?? 0,
      tokensSaida: uso?.output_tokens ?? 0,
      tokensCacheLeitura: uso?.cache_read_input_tokens ?? 0,
      duracaoMs: Math.round(registro.duracaoMs),
      sucesso: registro.sucesso,
      codigoErro: registro.codigoErro ?? null,
    });
  }
  try {
    const custos = await calcularCustos(registro);
    const criado = await prisma.usoIa.create({
      data: {
        userId: registro.contaId,
        autorId: registro.autorId,
        recurso: registro.recurso,
        modelo: registro.modelo,
        tokensEntrada: uso?.input_tokens ?? 0,
        tokensSaida: uso?.output_tokens ?? 0,
        tokensCacheLeitura: uso?.cache_read_input_tokens ?? 0,
        tokensCacheEscrita: uso?.cache_creation_input_tokens ?? 0,
        custoCentavos: custos.centavos,
        custoMicroCentavos: custos.micro === null ? null : BigInt(Math.round(custos.micro)),
        agente: registro.agente ?? null,
        trabalhoId: registro.trabalhoId ?? null,
        origemChave: registro.origemChave ?? "PLATAFORMA",
        duracaoMs: Math.max(0, Math.round(registro.duracaoMs)),
        sucesso: registro.sucesso,
        codigoErro: registro.codigoErro ?? null,
        versaoPrompt: registro.versaoPrompt ?? null,
      },
      select: { id: true },
    });
    return criado.id;
  } catch (error) {
    console.error("[IA_USO] Falha ao registrar uso", {
      conta: registro.contaId,
      recurso: registro.recurso,
      erro: error instanceof Error ? error.name : "desconhecido",
    });
    return null;
  }
}

export interface ConsumoIa {
  base: "CUSTO" | "MENSAGENS";
  custoCentavos: number | null;
  mensagens: number;
  orcamentoCentavos: number;
  limiteMensagens: number;
  percentual: number;
  esgotado: boolean;
  desde: string;
  renovaEm: string;
}

export interface OpcoesConsumo {
  agora?: Date;
  testeIniciadoEm?: Date | null;
  orcamentoCentavos?: number | null;
}

export async function obterConsumoDoMes(contaId: string, opcoes: OpcoesConsumo = {}): Promise<ConsumoIa> {
  const agora = opcoes.agora ?? new Date();
  const emTeste = Boolean(opcoes.testeIniciadoEm);
  const desde = emTeste ? opcoes.testeIniciadoEm! : inicioDoMes(agora);
  const renovaEm = emTeste
    ? new Date(opcoes.testeIniciadoEm!.getTime() + DIAS_TESTE * DIA_MS)
    : new Date(fimDoMes(agora).getTime() + 1);

  const [custoMicro, perguntas, outrosUsos] = await Promise.all([
    somarCustoMicroCentavos({ userId: contaId, createdAt: { gte: desde }, recurso: { notIn: RECURSOS_DO_AGENTE }, agente: null }),
    prisma.mensagemIa.count({
      where: { papel: PapelMensagemIa.USUARIO, createdAt: { gte: desde }, conversa: { userId: contaId } },
    }),
    prisma.usoIa.count({
      where: {
        userId: contaId,
        createdAt: { gte: desde },
        sucesso: true,
        recurso: { in: RECURSOS_QUE_CONTAM_COMO_MENSAGEM },
      },
    }),
  ]);

  const base = precosConfigurados() ? "CUSTO" : "MENSAGENS";
  const orcamentoCentavos = emTeste ? testeOrcamentoCentavos() : opcoes.orcamentoCentavos ?? orcamentoMensalCentavos();
  const limiteMensagens = emTeste ? TESTE_MENSAGENS_SEM_PRECO : mensagensMensais();
  const custoExato = custoMicro / MICRO_POR_CENTAVO;
  const custoCentavos = base === "CUSTO" || custoMicro > 0 ? Math.round(custoExato) : null;
  const mensagens = perguntas + outrosUsos;
  const fracao = base === "CUSTO" ? custoExato / Math.max(1, orcamentoCentavos) : mensagens / Math.max(1, limiteMensagens);

  return {
    base,
    custoCentavos,
    mensagens,
    orcamentoCentavos,
    limiteMensagens,
    percentual: Math.min(100, Math.round(fracao * 100)),
    esgotado: fracao >= 1,
    desde: desde.toISOString(),
    renovaEm: renovaEm.toISOString(),
  };
}

export function verificarOrcamento(consumo: ConsumoIa): void {
  if (!consumo.esgotado) return;
  const data = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit" }).format(
    new Date(consumo.renovaEm)
  );
  throw new IaIndisponivelError(`Você usou todo o limite de IA do período. Ele renova em ${data}.`, "LIMITE");
}
