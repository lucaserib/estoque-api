import { prisma } from "@/lib/prisma";
import { NOME_DA_LINHA, type LinhaReceita } from "@/modules/comercial/linhas";
import type { PagamentoMercadoPago } from "@/services/mercadoPagoService";
import { registrarAlerta } from "./registro";

export type SituacaoNota = "PROCESSANDO" | "EMITIDA" | "CANCELADA" | "ERRO";

export interface DadosDaNota {
  referencia: string;
  valorCentavos: number;
  discriminacao: string;
  tomador: { nome: string; email: string };
}

export interface NotaEmitida {
  situacao: "EMITIDA" | "PROCESSANDO";
  numero: string | null;
  url: string | null;
}

export interface EmissorNotaServico {
  nome: string;
  emitir(dados: DadosDaNota): Promise<NotaEmitida>;
  consultar(referencia: string): Promise<{ situacao: SituacaoNota; numero: string | null; url: string | null }>;
  cancelar(referencia: string, motivo: string): Promise<void>;
}

const MAX_TENTATIVAS = 10;
const ESPERA_MS = 30 * 60_000;

function criarEmissorFalso() {
  let falhas = 0;
  let emitidas = 0;
  let canceladas = 0;
  const notas = new Map<string, { numero: string; url: string; situacao: SituacaoNota }>();
  const emissor: EmissorNotaServico & { reiniciar(): void; falharProximas(n: number): void; emitidas(): number; canceladas(): number } = {
    nome: "falso",
    async emitir(dados) {
      if (falhas > 0) {
        falhas--;
        throw new Error("Emissor falso fora do ar");
      }
      const existente = notas.get(dados.referencia);
      if (existente) return { situacao: "EMITIDA", numero: existente.numero, url: existente.url };
      emitidas++;
      const numero = String(1000 + emitidas);
      const nota = { numero, url: `https://nfse.exemplo.test/nota-falsa/${encodeURIComponent(dados.referencia)}.pdf`, situacao: "EMITIDA" as const };
      notas.set(dados.referencia, nota);
      return { situacao: "EMITIDA", numero, url: nota.url };
    },
    async consultar(referencia) {
      const nota = notas.get(referencia);
      return nota ? { situacao: nota.situacao, numero: nota.numero, url: nota.url } : { situacao: "ERRO", numero: null, url: null };
    },
    async cancelar(referencia) {
      const nota = notas.get(referencia);
      if (nota && nota.situacao !== "CANCELADA") {
        nota.situacao = "CANCELADA";
        canceladas++;
      }
    },
    reiniciar() {
      falhas = 0;
      emitidas = 0;
      canceladas = 0;
      notas.clear();
    },
    falharProximas(n) {
      falhas = n;
    },
    emitidas: () => emitidas,
    canceladas: () => canceladas,
  };
  return emissor;
}

export const emissorFalso = criarEmissorFalso();

function cabecalhosDaFocus(): Record<string, string> {
  const token = process.env.NFSE_FOCUS_TOKEN ?? "";
  return { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${token}:`).toString("base64")}` };
}

function baseDaFocus(): string {
  return process.env.NFSE_FOCUS_AMBIENTE === "producao" ? "https://api.focusnfe.com.br" : "https://homologacao.focusnfe.com.br";
}

const SITUACAO_DA_FOCUS: Record<string, SituacaoNota> = {
  processando_autorizacao: "PROCESSANDO",
  autorizado: "EMITIDA",
  cancelado: "CANCELADA",
  erro_autorizacao: "ERRO",
};

export const emissorFocus: EmissorNotaServico = {
  nome: "focus",
  async emitir(dados) {
    const corpo = {
      data_emissao: new Date().toISOString(),
      prestador: { cnpj: process.env.NFSE_CNPJ, inscricao_municipal: process.env.NFSE_INSCRICAO_MUNICIPAL, codigo_municipio: process.env.NFSE_CODIGO_MUNICIPIO },
      tomador: { razao_social: dados.tomador.nome.slice(0, 115), email: dados.tomador.email },
      servico: {
        aliquota: Number(process.env.NFSE_ALIQUOTA ?? 0),
        discriminacao: dados.discriminacao.slice(0, 2000),
        iss_retido: false,
        item_lista_servico: process.env.NFSE_ITEM_LISTA_SERVICO,
        valor_servicos: dados.valorCentavos / 100,
      },
    };
    const resposta = await fetch(`${baseDaFocus()}/v2/nfse?ref=${encodeURIComponent(dados.referencia)}`, { method: "POST", headers: cabecalhosDaFocus(), body: JSON.stringify(corpo) });
    if (!resposta.ok) throw new Error(`Focus NFe respondeu ${resposta.status} ao emitir`);
    const lido = (await resposta.json().catch(() => ({}))) as { status?: string; numero?: string; url?: string };
    return { situacao: SITUACAO_DA_FOCUS[lido.status ?? ""] === "EMITIDA" ? "EMITIDA" : "PROCESSANDO", numero: lido.numero ?? null, url: lido.url ?? null };
  },
  async consultar(referencia) {
    const resposta = await fetch(`${baseDaFocus()}/v2/nfse/${encodeURIComponent(referencia)}`, { headers: cabecalhosDaFocus() });
    if (!resposta.ok) throw new Error(`Focus NFe respondeu ${resposta.status} ao consultar`);
    const lido = (await resposta.json().catch(() => ({}))) as { status?: string; numero?: string; url?: string };
    return { situacao: SITUACAO_DA_FOCUS[lido.status ?? ""] ?? "PROCESSANDO", numero: lido.numero ?? null, url: lido.url ?? null };
  },
  async cancelar(referencia, motivo) {
    const resposta = await fetch(`${baseDaFocus()}/v2/nfse/${encodeURIComponent(referencia)}`, { method: "DELETE", headers: cabecalhosDaFocus(), body: JSON.stringify({ justificativa: motivo.slice(0, 255) }) });
    if (!resposta.ok) throw new Error(`Focus NFe respondeu ${resposta.status} ao cancelar`);
  },
};

export function emissorAtual(): EmissorNotaServico | null {
  const provedor = process.env.NFSE_PROVEDOR?.trim().toLowerCase();
  if (provedor === "falso" && process.env.VERCEL_ENV !== "production") return emissorFalso;
  if (provedor === "focus") return emissorFocus;
  return null;
}

function textoDoErro(erro: unknown): string {
  return (erro instanceof Error ? erro.message : String(erro)).slice(0, 500);
}

async function dadosDaNota(nota: { referencia: string; contaId: string; linha: string; valorCentavos: number; createdAt: Date }): Promise<DadosDaNota> {
  const [dono, configuracao] = await Promise.all([
    prisma.user.findUnique({ where: { id: nota.contaId }, select: { name: true, email: true } }),
    prisma.configuracaoGeral.findUnique({ where: { userId: nota.contaId }, select: { nomeLoja: true } }),
  ]);
  const mes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "America/Sao_Paulo" }).format(nota.createdAt);
  return {
    referencia: nota.referencia,
    valorCentavos: nota.valorCentavos,
    discriminacao: `Skubo: ${NOME_DA_LINHA[nota.linha as LinhaReceita] ?? nota.linha}, ${mes}.`,
    tomador: { nome: configuracao?.nomeLoja || dono?.name || dono?.email || "Cliente Skubo", email: dono?.email ?? "" },
  };
}

async function tentarEmitir(id: string, emissor: EmissorNotaServico, agora: Date): Promise<boolean> {
  const nota = await prisma.notaServico.findUniqueOrThrow({ where: { id } });
  try {
    const emitida = await emissor.emitir(await dadosDaNota(nota));
    await prisma.notaServico.update({ where: { id }, data: { situacao: emitida.situacao, numero: emitida.numero, url: emitida.url, emitidaEm: emitida.situacao === "EMITIDA" ? agora : null, ultimoErro: null } });
    return emitida.situacao === "EMITIDA";
  } catch (erro) {
    const tentativas = nota.tentativas + 1;
    await prisma.notaServico.update({ where: { id }, data: { situacao: "ERRO", tentativas, proximaTentativa: new Date(agora.getTime() + ESPERA_MS), ultimoErro: textoDoErro(erro) } });
    if (tentativas >= MAX_TENTATIVAS) {
      await registrarAlerta({ tipo: "GRAVACAO_FALHOU", chave: `nota:${nota.mpPaymentId}`, mpPaymentId: nota.mpPaymentId, contaId: nota.contaId, detalhe: { nota: "não emitida", erro: textoDoErro(erro) } }).catch(() => false);
    }
    return false;
  }
}

export async function emitirNotaDoPagamento(pagamento: PagamentoMercadoPago, contaId: string, linha: LinhaReceita, agora: Date = new Date()): Promise<void> {
  const emissor = emissorAtual();
  if (!emissor || pagamento.status !== "approved") return;
  const valorCentavos = Math.round((pagamento.transaction_amount ?? 0) * 100);
  if (valorCentavos <= 0) return;
  const mpPaymentId = String(pagamento.id);
  const existente = await prisma.notaServico.findUnique({ where: { mpPaymentId } });
  if (existente && existente.situacao !== "ERRO" && existente.situacao !== "PENDENTE") return;
  const nota = existente ?? (await prisma.notaServico.create({ data: { mpPaymentId, contaId, linha, valorCentavos, provedor: emissor.nome, referencia: `skubo-${mpPaymentId}` } }).catch(() => null));
  if (!nota) return;
  await tentarEmitir(nota.id, emissor, agora);
}

export async function cancelarNotaDoPagamento(pagamento: PagamentoMercadoPago, motivo: string, agora: Date = new Date()): Promise<void> {
  const emissor = emissorAtual();
  const nota = await prisma.notaServico.findUnique({ where: { mpPaymentId: String(pagamento.id) } });
  if (!emissor || !nota || (nota.situacao !== "EMITIDA" && nota.situacao !== "PROCESSANDO")) return;
  try {
    await emissor.cancelar(nota.referencia, motivo);
    await prisma.notaServico.update({ where: { id: nota.id }, data: { situacao: "CANCELADA", canceladaEm: agora } });
  } catch (erro) {
    await prisma.notaServico.update({ where: { id: nota.id }, data: { ultimoErro: textoDoErro(erro) } });
    await registrarAlerta({ tipo: "GRAVACAO_FALHOU", chave: `nota-cancelar:${nota.mpPaymentId}`, mpPaymentId: nota.mpPaymentId, contaId: nota.contaId, detalhe: { nota: "não cancelada", erro: textoDoErro(erro) } }).catch(() => false);
  }
}

export async function reemitirNotasPendentes(agora: Date = new Date(), limite = 50): Promise<{ emitidas: number; falharam: number }> {
  const emissor = emissorAtual();
  if (!emissor) return { emitidas: 0, falharam: 0 };
  const pendentes = await prisma.notaServico.findMany({
    where: { situacao: { in: ["ERRO", "PENDENTE", "PROCESSANDO"] }, proximaTentativa: { lte: agora }, tentativas: { lt: MAX_TENTATIVAS } },
    orderBy: { proximaTentativa: "asc" },
    take: limite,
  });
  let emitidas = 0;
  let falharam = 0;
  for (const nota of pendentes) {
    if (nota.situacao === "PROCESSANDO") {
      const consulta = await emissor.consultar(nota.referencia).catch(() => null);
      if (consulta && consulta.situacao !== "PROCESSANDO") {
        await prisma.notaServico.update({ where: { id: nota.id }, data: { situacao: consulta.situacao, numero: consulta.numero, url: consulta.url, emitidaEm: consulta.situacao === "EMITIDA" ? agora : null } });
        if (consulta.situacao === "EMITIDA") emitidas++;
      }
      continue;
    }
    if (await tentarEmitir(nota.id, emissor, agora)) emitidas++;
    else falharam++;
  }
  return { emitidas, falharam };
}

export async function notasDaConta(contaId: string): Promise<Map<string, string>> {
  const notas = await prisma.notaServico.findMany({ where: { contaId, situacao: "EMITIDA", url: { not: null } }, select: { mpPaymentId: true, url: true } });
  return new Map(notas.map((n) => [n.mpPaymentId, n.url!]));
}
