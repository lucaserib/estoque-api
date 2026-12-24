import { ErroApiOperacao } from "@/components/operacao/api";
import type { AlertaDoEnvio, EnvioDetalhado } from "@/modules/reposicao/envios";

export interface RespostaDoEnvio {
  envio: EnvioDetalhado;
  podeAgir: boolean;
  alerta?: AlertaDoEnvio | null;
}

export type AcaoNoEnvio =
  | { acao: "agendar"; dataAgendada: string; numeroEnvioMl?: string | null }
  | { acao: "despachar"; dataDespacho: string }
  | { acao: "cancelar" }
  | { acao: "reabrir" };

async function chamarEnvio(envioId: string, corpo?: AcaoNoEnvio): Promise<RespostaDoEnvio> {
  const resposta = await fetch(`/api/reposicao/envios/${encodeURIComponent(envioId)}`, {
    method: corpo === undefined ? "GET" : "POST",
    cache: "no-store",
    headers: corpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = await resposta.json().catch(() => null);
  if (!resposta.ok) {
    throw new ErroApiOperacao(dados?.error ?? "Não foi possível concluir agora.", resposta.status, dados?.code ?? null);
  }
  return dados as RespostaDoEnvio;
}

export function buscarEnvio(envioId: string): Promise<RespostaDoEnvio> {
  return chamarEnvio(envioId);
}

export function agirNoEnvio(envioId: string, acao: AcaoNoEnvio): Promise<RespostaDoEnvio> {
  return chamarEnvio(envioId, acao);
}
