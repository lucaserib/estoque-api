import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { criarAprendizado } from "./aprendizados";
import type { IdAgente } from "./agentes";
import { executar, recusarProposta, type ResultadoExecucao } from "./executor";
import { ehAcaoLocal, executarAcaoLocal, type ResultadoAcaoLocal } from "./acoesLocais";
import { fecharPedidoParaPessoa, type ResultadoPedidoParaPessoa } from "./quadro/pedidos";
import { registrarDecisaoDoAgente } from "./propostas";
import { atualizarResumoDoDia } from "./resumoDiario";

export interface PedidoAprovacao {
  contaId: string;
  propostaId: string;
  autor: { id: string; role: UserRole };
  texto?: string | null;
  usarSempre?: boolean;
  corrigiuFato?: boolean;
}

export class PropostaNaoEncontradaError extends Error {
  readonly code = "PROPOSTA_NAO_ENCONTRADA";

  constructor() {
    super("Proposta não encontrada.");
    this.name = "PropostaNaoEncontradaError";
  }
}

async function marcarPrimeiraAprovacao(contaId: string, userId: string): Promise<void> {
  const { registrarEvento: registrarEventoDoFunil } = await import("@/modules/clientes/eventos");
  await registrarEventoDoFunil(contaId, "EQUIPE_PRIMEIRA_APROVACAO", { userId }).catch(() => false);
}

export async function aprovar(pedido: PedidoAprovacao): Promise<(ResultadoExecucao | ResultadoPedidoParaPessoa | ResultadoAcaoLocal) & { aprendizado: string | null }> {
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: pedido.propostaId, contaId: pedido.contaId } });
  if (!proposta) throw new PropostaNaoEncontradaError();
  if (proposta.tipoAcao === "PEDIDO_PARA_PESSOA") return { ...(await fecharPedidoParaPessoa(pedido.contaId, proposta.id, pedido.autor, true)), aprendizado: null };
  if (ehAcaoLocal(proposta.tipoAcao)) {
    const local = await executarAcaoLocal(pedido.contaId, proposta.id, pedido.autor);
    await marcarPrimeiraAprovacao(pedido.contaId, pedido.autor.id);
    return { ...local, aprendizado: null };
  }
  const original = typeof (proposta.depois as Record<string, unknown> | null)?.texto === "string" ? String((proposta.depois as Record<string, unknown>).texto) : "";
  const texto = pedido.texto?.trim() || null;
  const mudou = Boolean(texto && texto !== original.trim());
  const resultado = await executar(proposta.id, { aprovador: pedido.autor, textoAjustado: texto });
  let aprendizado: string | null = null;
  if (resultado.status === "EXECUTADA" || resultado.status === "SIMULADA") {
    await marcarPrimeiraAprovacao(pedido.contaId, pedido.autor.id);
    if (original) await registrarDecisaoDoAgente(pedido.contaId, proposta.agente as IdAgente, { aprovada: true, mudou, correcaoDeFato: Boolean(pedido.corrigiuFato) });
    if (pedido.usarSempre && mudou && texto) {
      const pergunta = typeof (proposta.depois as Record<string, unknown>)?.pergunta === "string" ? String((proposta.depois as Record<string, unknown>).pergunta) : proposta.titulo;
      const criado = await criarAprendizado({
        contaId: pedido.contaId,
        agente: proposta.agente,
        regra: `Para perguntas como "${pergunta.slice(0, 120)}", responda assim: "${texto.slice(0, 300)}"`,
        autorId: pedido.autor.id,
        origemPropostaId: proposta.id,
      }).catch((erro: Error) => ({ regra: null, erro: erro.message }));
      aprendizado = "regra" in criado && criado.regra ? criado.regra : null;
    }
  }
  return { ...resultado, aprendizado };
}

export async function recusar(contaId: string, propostaId: string, autor: { id: string; role: UserRole }, motivo: string): Promise<ResultadoExecucao | ResultadoPedidoParaPessoa> {
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: propostaId, contaId }, select: { agente: true, depois: true, tipoAcao: true } });
  if (!proposta) throw new PropostaNaoEncontradaError();
  if (proposta.tipoAcao === "PEDIDO_PARA_PESSOA") return fecharPedidoParaPessoa(contaId, propostaId, autor, false, motivo);
  const resultado = await recusarProposta(propostaId, contaId, autor, motivo);
  const tinhaRascunho = Boolean((proposta?.depois as Record<string, unknown> | null)?.texto);
  if (resultado.status === "RECUSADA" && tinhaRascunho) {
    await registrarDecisaoDoAgente(contaId, proposta.agente as IdAgente, { aprovada: false, mudou: false, correcaoDeFato: false });
  }
  await atualizarResumoDoDia(contaId).catch(() => undefined);
  return resultado;
}
