import type { RecursoIa } from "@prisma/client";
import { criarProvedorComChave, lerJsonDaResposta, obterProvedorIa, type MensagemParam, type ProvedorIa, type RespostaIa } from "@/modules/ia/cliente";
import { chaveAtivaDaConta, marcarFalhaDaChave } from "@/modules/ia/chavePropria";
import { prisma } from "@/lib/prisma";
import { modeloPrincipal, modeloRapido } from "@/modules/ia/config";
import { IaIndisponivelError } from "@/modules/ia/erros";
import { custoEmMicroCentavos, custoMaximoEmMicroCentavos, estimarTokensDeEntrada, obterTabelaPrecos } from "@/modules/ia/precos";
import { registrarUsoIa } from "@/modules/ia/uso";
import type { IdAgente } from "./agentes";
import { limitesDeVazao } from "./configuracao";
import { acertarOrcamento, reservarOrcamento, type DegrauOrcamento, type NivelModelo } from "./orcamento";
import type { PlanoDaConta } from "./plano";
import { registrarPasso } from "./rastro";
import { exigirVazao } from "./vazao";
import { CACHE_DO_RECURSO, ESFORCO_DO_RECURSO } from "./configDasTarefas";

export interface PedidoChamada {
  contaId: string;
  agente: IdAgente;
  trabalhoId: string;
  chave: string;
  recurso: RecursoIa;
  nivel: NivelModelo;
  plano: PlanoDaConta;
  sistemaFixo: string;
  sistemaDaLoja?: string;
  sistemaVariavel?: string;
  mensagens: MensagemParam[];
  maxTokens: number;
  formato?: Record<string, unknown>;
  versaoPrompt: string;
  autorId?: string | null;
  provedor?: ProvedorIa;
  testeDoAdmin?: boolean;
  interativa?: boolean;
}

export const AGENTE_DO_TESTE_ADMIN = "teste-admin";

export type ResultadoChamada =
  | {
      ok: true;
      resposta: RespostaIa;
      json: unknown;
      modelo: string;
      custoMicro: number;
      degrau: DegrauOrcamento;
    }
  | {
      ok: false;
      motivo: "TETO" | "DISJUNTOR" | "NIVEL" | "SEM_PRECO" | "FALHA";
      degrau: DegrauOrcamento;
      erro?: string;
    };

async function gastoDoMesComChaveDaLoja(contaId: string, agora: Date = new Date()): Promise<number> {
  const inicio = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1));
  const soma = await prisma.usoIa.aggregate({ where: { userId: contaId, origemChave: "CLIENTE", createdAt: { gte: inicio } }, _sum: { custoMicroCentavos: true } });
  return Number(soma._sum.custoMicroCentavos ?? 0);
}

function limiteEmMicroCentavos(limiteDolarCentavos: number): number {
  const cotacao = Number(process.env.IA_COTACAO_DOLAR ?? 5.5);
  return Math.round(limiteDolarCentavos * (Number.isFinite(cotacao) && cotacao > 0 ? cotacao : 5.5) * 1_000_000);
}

export function modeloDoNivel(nivel: NivelModelo): string {
  return nivel === "PRINCIPAL" ? modeloPrincipal() : modeloRapido();
}

export async function chamarModelo(pedido: PedidoChamada): Promise<ResultadoChamada> {
  const modelo = modeloDoNivel(pedido.nivel);
  const tabela = await obterTabelaPrecos();
  const tokens = estimarTokensDeEntrada([pedido.sistemaFixo, pedido.sistemaDaLoja ?? "", pedido.sistemaVariavel ?? "", JSON.stringify(pedido.mensagens)]);
  const maximo = custoMaximoEmMicroCentavos(tabela, modelo, tokens, pedido.maxTokens);
  if (maximo === null) return { ok: false, motivo: "SEM_PRECO", degrau: "SO_CODIGO" };
  const comChaveDaLoja = Boolean(pedido.plano.chavePropria) && !pedido.testeDoAdmin;
  let provedor: ProvedorIa | undefined = pedido.provedor;
  if (comChaveDaLoja) {
    const chave = await chaveAtivaDaConta(pedido.contaId);
    if (!chave) return { ok: false, motivo: "FALHA", degrau: "SO_CODIGO", erro: "A chave própria da loja não está ativa." };
    if (chave.limiteMensalDolarCentavos !== null && (await gastoDoMesComChaveDaLoja(pedido.contaId)) + maximo > limiteEmMicroCentavos(chave.limiteMensalDolarCentavos)) {
      return { ok: false, motivo: "TETO", degrau: "SO_CODIGO" };
    }
    provedor = pedido.provedor ?? criarProvedorComChave(chave.apiKey);
  }
  if (!pedido.testeDoAdmin && !pedido.interativa && !comChaveDaLoja) await exigirVazao(`anthropic:${modelo}`, (await limitesDeVazao()).anthropicPorMinuto, 60_000);

  const reserva = pedido.testeDoAdmin || comChaveDaLoja
    ? ({ ok: true, degrau: pedido.nivel } as const)
    : await reservarOrcamento({
        contaId: pedido.contaId,
        chave: pedido.chave,
        ciclo: pedido.plano.ciclo,
        tetoMicro: pedido.plano.tetoMicro,
        nivel: pedido.nivel,
        maxMicro: maximo,
        temCreditoPago: pedido.plano.temCreditoPago,
      });
  if (!reserva.ok) {
    const motivo = reserva.motivo === "DISJUNTOR" ? "DISJUNTOR" : reserva.motivo === "NIVEL" ? "NIVEL" : "TETO";
    return { ok: false, motivo, degrau: reserva.degrau };
  }

  const inicio = Date.now();
  try {
    const resposta = await (provedor ?? obterProvedorIa()).criarMensagem({
      recurso: pedido.recurso,
      modelo,
      sistemaFixo: pedido.sistemaFixo,
      sistemaVariavel: pedido.sistemaVariavel,
      blocosSistema: [
        { texto: pedido.sistemaFixo, cache: CACHE_DO_RECURSO[pedido.recurso] ?? "5m" },
        ...(pedido.sistemaDaLoja ? [{ texto: pedido.sistemaDaLoja, cache: CACHE_DO_RECURSO[pedido.recurso] ?? ("5m" as const) }] : []),
        ...(pedido.sistemaVariavel ? [{ texto: pedido.sistemaVariavel, cache: null }] : []),
      ],
      cacheNaConversa: false,
      mensagens: pedido.mensagens,
      maxTokens: pedido.maxTokens,
      esforco: ESFORCO_DO_RECURSO[pedido.recurso] ?? "low",
      ...(pedido.nivel === "RAPIDO" ? { semRaciocinio: true } : {}),
      ...(pedido.formato ? { formato: pedido.formato } : {}),
      timeoutMs: 30_000,
      tentativas: 1,
    });
    const custoMicro = custoEmMicroCentavos(tabela, modelo, resposta.usage) ?? maximo;
    if (!pedido.testeDoAdmin && !comChaveDaLoja) await acertarOrcamento(pedido.chave, custoMicro);
    await registrarUsoIa({
      contaId: pedido.contaId,
      autorId: pedido.autorId ?? null,
      recurso: pedido.recurso,
      modelo,
      uso: resposta.usage,
      duracaoMs: Date.now() - inicio,
      sucesso: resposta.stop_reason !== "refusal" && resposta.stop_reason !== "max_tokens",
      codigoErro: resposta.stop_reason === "refusal" ? "RECUSA" : resposta.stop_reason === "max_tokens" ? "MAX_TOKENS" : null,
      versaoPrompt: pedido.versaoPrompt,
      custoMicroCentavos: custoMicro,
      agente: pedido.testeDoAdmin ? AGENTE_DO_TESTE_ADMIN : pedido.agente,
      trabalhoId: pedido.testeDoAdmin ? null : pedido.trabalhoId,
      origemChave: comChaveDaLoja ? "CLIENTE" : "PLATAFORMA",
    });
    await registrarPasso({
      trabalhoId: pedido.testeDoAdmin ? null : pedido.trabalhoId,
      contaId: pedido.contaId,
      tipo: "CHAMADA",
      inicio: new Date(inicio),
      duracaoMs: Date.now() - inicio,
      ok: resposta.stop_reason !== "refusal" && resposta.stop_reason !== "max_tokens",
      resumo: `${modelo} · ${pedido.recurso} · ${resposta.stop_reason ?? "sem motivo"} · degrau ${reserva.degrau}`,
      tokensEntrada: resposta.usage.input_tokens,
      tokensSaida: resposta.usage.output_tokens,
      tokensCacheLeitura: resposta.usage.cache_read_input_tokens ?? 0,
      custoMicro,
    });
    if (resposta.stop_reason === "refusal" || resposta.stop_reason === "max_tokens") {
      return {
        ok: false,
        motivo: "FALHA",
        degrau: reserva.degrau,
        erro: resposta.stop_reason,
      };
    }
    return {
      ok: true,
      resposta,
      json: pedido.formato ? lerJsonDaResposta(resposta) : null,
      modelo,
      custoMicro,
      degrau: reserva.degrau,
    };
  } catch (error) {
    if (!pedido.testeDoAdmin && !comChaveDaLoja) await acertarOrcamento(pedido.chave, maximo);
    if (comChaveDaLoja && error instanceof IaIndisponivelError) {
      const texto = `${error.detalhe ?? ""} ${error.tecnico ?? ""} ${error.message}`.toLowerCase();
      if (texto.includes("credit balance")) await marcarFalhaDaChave(pedido.contaId, "SEM_SALDO").catch(() => undefined);
      else if (error.detalhe === "CREDENCIAL") await marcarFalhaDaChave(pedido.contaId, "INVALIDA").catch(() => undefined);
    }
    await registrarUsoIa({
      contaId: pedido.contaId,
      autorId: pedido.autorId ?? null,
      recurso: pedido.recurso,
      modelo,
      uso: null,
      duracaoMs: Date.now() - inicio,
      sucesso: false,
      codigoErro: error instanceof IaIndisponivelError ? (error.detalhe ?? error.codigo) : "ERRO_INTERNO",
      versaoPrompt: pedido.versaoPrompt,
      custoMicroCentavos: 0,
      agente: pedido.testeDoAdmin ? AGENTE_DO_TESTE_ADMIN : pedido.agente,
      trabalhoId: pedido.testeDoAdmin ? null : pedido.trabalhoId,
      origemChave: comChaveDaLoja ? "CLIENTE" : "PLATAFORMA",
    });
    await registrarPasso({
      trabalhoId: pedido.testeDoAdmin ? null : pedido.trabalhoId,
      contaId: pedido.contaId,
      tipo: "CHAMADA",
      inicio: new Date(inicio),
      duracaoMs: Date.now() - inicio,
      ok: false,
      resumo: `${modelo} · ${pedido.recurso} · falhou (${error instanceof IaIndisponivelError ? error.codigo : "erro interno"})`,
    });
    return {
      ok: false,
      motivo: "FALHA",
      degrau: reserva.degrau,
      erro: error instanceof Error ? error.message : String(error),
    };
  }
}
