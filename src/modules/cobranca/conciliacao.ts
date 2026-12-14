import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { linhaDoPagamento } from "@/modules/comercial/linhas";
import { MercadoPagoService, type PagamentoMercadoPago } from "@/services/mercadoPagoService";
import { compararPagamentos } from "./comparacao";
import { competenciaDe, lancarCustoDeIa } from "./livro";
import { lerReferencia } from "./referencia";
import { registrarAlerta } from "./registro";
import { rotearPagamento } from "./roteador";

export type TipoDivergencia = "FALTA_NO_SKUBO" | "FALTA_NO_MP" | "SITUACAO_DIFERENTE" | "VALOR_DIFERENTE";

const POR_PAGINA = 100;
const MAX_PAGINAS = 50;
const DIA_MS = 86_400_000;
const FOLGA_MS = 60 * 60_000;

export interface ResultadoConciliacao {
  verificados: number;
  faltaNoSkubo: number;
  faltaNoMp: number;
  situacaoDiferente: number;
  valorDiferente: number;
}

function retrato(status: string, valorCentavos: number) {
  return { status, valorCentavos } as Prisma.InputJsonValue;
}

async function registrarDivergencia(tipo: TipoDivergencia, mpPaymentId: string, dados: { contaId?: string | null; linha?: string | null; noMp?: Prisma.InputJsonValue; noSkubo?: Prisma.InputJsonValue; situacao?: string }): Promise<boolean> {
  try {
    await prisma.divergenciaPagamento.create({
      data: { chave: `${tipo}:${mpPaymentId}`, tipo, mpPaymentId, contaId: dados.contaId ?? null, linha: dados.linha ?? null, noMp: dados.noMp, noSkubo: dados.noSkubo, situacao: dados.situacao ?? "ABERTA", resolvidaEm: dados.situacao === "REPROCESSADA" ? new Date() : null, resolvidaPor: dados.situacao === "REPROCESSADA" ? "conciliacao" : null },
    });
    return true;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return false;
    throw error;
  }
}

async function pagamentosDoMp(desde: Date, ate: Date): Promise<PagamentoMercadoPago[]> {
  const todos: PagamentoMercadoPago[] = [];
  for (let pagina = 0; pagina < MAX_PAGINAS; pagina++) {
    const busca = await MercadoPagoService.buscarPagamentos({ desde, ate, offset: pagina * POR_PAGINA, limit: POR_PAGINA });
    todos.push(...busca.results);
    if (busca.results.length < POR_PAGINA || todos.length >= busca.paging.total) break;
  }
  return todos;
}

function ehDoSkubo(pagamento: PagamentoMercadoPago): boolean {
  return Boolean(lerReferencia(pagamento.external_reference));
}

export async function reprocessarDivergencia(id: string, agora: Date = new Date()): Promise<string> {
  const divergencia = await prisma.divergenciaPagamento.findUniqueOrThrow({ where: { id } });
  const resultado = await rotearPagamento(await MercadoPagoService.getPayment(divergencia.mpPaymentId), agora);
  return resultado;
}

export async function conciliarPagamentos(agora: Date = new Date(), dias = 1): Promise<ResultadoConciliacao> {
  const desde = new Date(agora.getTime() - dias * DIA_MS - FOLGA_MS);
  const resultado: ResultadoConciliacao = { verificados: 0, faltaNoSkubo: 0, faltaNoMp: 0, situacaoDiferente: 0, valorDiferente: 0 };
  const noMp = (await pagamentosDoMp(desde, agora)).filter(ehDoSkubo);
  const ids = noMp.map((p) => String(p.id));
  const doSkubo = new Map((await prisma.pagamentoPlataforma.findMany({ where: { mpPaymentId: { in: ids } } })).map((p) => [p.mpPaymentId, p]));

  const valorNoMp = (pagamento: PagamentoMercadoPago) => Math.round((pagamento.transaction_amount ?? 0) * 100);
  const comparacao = compararPagamentos(
    noMp.map((p) => ({ id: String(p.id), status: p.status, valorCentavos: valorNoMp(p) })),
    [...doSkubo.values()].map((p) => ({ id: p.mpPaymentId, status: p.status, valorCentavos: p.valorCentavos }))
  );
  const faltam = new Set(comparacao.faltaNoSkubo);
  const valorErrado = new Set(comparacao.valorDiferente);
  const situacaoErrada = new Set(comparacao.situacaoDiferente);
  for (const pagamento of noMp) {
    resultado.verificados++;
    const id = String(pagamento.id);
    const valorMp = valorNoMp(pagamento);
    const gravado = doSkubo.get(id);
    if (faltam.has(id) || !gravado) {
      resultado.faltaNoSkubo++;
      let situacao = "ABERTA";
      try {
        const processado = await rotearPagamento(pagamento, agora);
        if (processado !== "GRAVACAO_PENDENTE") situacao = "REPROCESSADA";
      } catch {
        situacao = "ABERTA";
      }
      const linha = await prisma.pagamentoPlataforma.findUnique({ where: { mpPaymentId: id }, select: { contaId: true, linha: true } });
      await registrarDivergencia("FALTA_NO_SKUBO", id, { contaId: linha?.contaId ?? null, linha: linha?.linha ?? null, noMp: retrato(pagamento.status, valorMp), situacao });
      continue;
    }
    if (valorErrado.has(id)) {
      resultado.valorDiferente++;
      if (await registrarDivergencia("VALOR_DIFERENTE", id, { contaId: gravado.contaId, linha: gravado.linha, noMp: retrato(pagamento.status, valorMp), noSkubo: retrato(gravado.status, gravado.valorCentavos) })) {
        await registrarAlerta({ tipo: "DIVERGENCIA", chave: `divergencia:VALOR_DIFERENTE:${id}`, mpPaymentId: id, contaId: gravado.contaId, referencia: pagamento.external_reference, detalhe: { noMp: valorMp, noSkubo: gravado.valorCentavos } });
      }
    } else if (situacaoErrada.has(id)) {
      resultado.situacaoDiferente++;
      if (await registrarDivergencia("SITUACAO_DIFERENTE", id, { contaId: gravado.contaId, linha: gravado.linha, noMp: retrato(pagamento.status, valorMp), noSkubo: retrato(gravado.status, gravado.valorCentavos) })) {
        await registrarAlerta({ tipo: "DIVERGENCIA", chave: `divergencia:SITUACAO_DIFERENTE:${id}`, mpPaymentId: id, contaId: gravado.contaId, referencia: pagamento.external_reference, detalhe: { noMp: pagamento.status, noSkubo: gravado.status } });
      }
    }
  }

  const vistos = new Set(ids);
  const recentes = await prisma.pagamentoPlataforma.findMany({ where: { updatedAt: { gte: desde, lte: agora }, mpPaymentId: { notIn: ids.length ? ids : ["-"] } }, take: 500 });
  for (const gravado of recentes) {
    if (vistos.has(gravado.mpPaymentId)) continue;
    resultado.verificados++;
    let naoExiste = false;
    try {
      await MercadoPagoService.getPayment(gravado.mpPaymentId);
    } catch (erro) {
      naoExiste = /respondeu 404|não existe/.test(erro instanceof Error ? erro.message : String(erro));
    }
    if (!naoExiste) continue;
    resultado.faltaNoMp++;
    if (await registrarDivergencia("FALTA_NO_MP", gravado.mpPaymentId, { contaId: gravado.contaId, linha: gravado.linha ?? linhaDoPagamento(gravado), noSkubo: retrato(gravado.status, gravado.valorCentavos) })) {
      await registrarAlerta({ tipo: "DIVERGENCIA", chave: `divergencia:FALTA_NO_MP:${gravado.mpPaymentId}`, mpPaymentId: gravado.mpPaymentId, contaId: gravado.contaId, detalhe: { noSkubo: gravado.status } });
    }
  }

  await lancarCustoDeIa(competenciaDe(agora));
  return resultado;
}
