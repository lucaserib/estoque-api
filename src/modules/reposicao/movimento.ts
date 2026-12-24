import { type ContextoOperacao, exigirEdicao } from "@/modules/operacao/contexto";
import { regraOperacao } from "@/modules/operacao/erros";
import { executarAcao, moverTarefa, obterCartao, type AcaoTarefa, type ResultadoMovimento } from "@/modules/operacao/tarefas";
import {
  aplicarMovimentoDoEnvio,
  cancelarEnvio,
  envioDoCartao,
  receberEnvioNaMao,
  reabrirEnvio,
  textoDoAlerta,
  validarMovimentoDoEnvio,
  type AlertaDoEnvio,
  type DadosDoMovimento,
} from "./envios";
import { papelDoCartao } from "./quadro";

export interface ResultadoMovimentoComEnvio extends ResultadoMovimento {
  alertaDoEnvio: AlertaDoEnvio | null;
  avisoDoEnvio: string | null;
}

export async function moverTarefaComEnvio(
  contexto: ContextoOperacao,
  id: string,
  destino: { colunaId: string; anteriorId?: string | null; seguinteId?: string | null },
  dados?: DadosDoMovimento,
  agora: Date = new Date()
): Promise<ResultadoMovimentoComEnvio> {
  const envio = await envioDoCartao(contexto.contaId, id);
  if (!envio) return { ...(await moverTarefa(contexto, id, destino)), alertaDoEnvio: null, avisoDoEnvio: null };
  exigirEdicao(contexto);
  const papel = await papelDoCartao(contexto.contaId, id, destino.colunaId);
  const acao = validarMovimentoDoEnvio(envio.situacao, papel, dados);
  const resultado = await moverTarefa(contexto, id, destino);
  if (!acao) return { ...resultado, alertaDoEnvio: null, avisoDoEnvio: null };
  const alertaDoEnvio = await aplicarMovimentoDoEnvio(contexto.contaId, envio.id, acao, dados, { id: contexto.userId, nome: contexto.nome }, agora);
  return { ...resultado, tarefa: await obterCartao(contexto, id), alertaDoEnvio, avisoDoEnvio: alertaDoEnvio ? textoDoAlerta(alertaDoEnvio) : null };
}

export async function executarAcaoComEnvio(contexto: ContextoOperacao, id: string, acao: AcaoTarefa, agora: Date = new Date()): Promise<ResultadoMovimento> {
  const envio = acao === "duplicar" ? null : await envioDoCartao(contexto.contaId, id);
  if (!envio) return executarAcao(contexto, id, acao);
  exigirEdicao(contexto);
  const aberto = ["A_AGENDAR", "AGENDADO", "A_CAMINHO", "RECEBENDO"].includes(envio.situacao);
  if (acao === "restaurar" && !aberto) throw regraOperacao("Este envio foi fechado. Se os produtos ainda precisarem ir ao Full, o Beto abre outro cartão.");
  if (acao === "reabrir" && !["A_AGENDAR", "AGENDADO", "A_CAMINHO"].includes(envio.situacao)) {
    throw regraOperacao("Este envio já está sendo recebido ou foi fechado. Não dá para voltar para a fila.");
  }
  const resultado = await executarAcao(contexto, id, acao);
  const autor = { id: contexto.userId, nome: contexto.nome };
  const opcoes = { agora, moverCartao: false };
  if (acao === "concluir") await receberEnvioNaMao(contexto.contaId, envio.id, autor, opcoes);
  if (acao === "reabrir") await reabrirEnvio(contexto.contaId, envio.id, autor, opcoes);
  if (acao === "arquivar") await cancelarEnvio(contexto.contaId, envio.id, autor, opcoes);
  if (acao === "restaurar") return resultado;
  return { ...resultado, tarefa: await obterCartao(contexto, id) };
}
