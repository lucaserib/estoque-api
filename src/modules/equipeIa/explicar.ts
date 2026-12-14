import type { PropostaEquipeIa } from "@prisma/client";
import { humanizarTexto, REGRA_TEXTO_HUMANO } from "@/lib/textoHumano";
import { textoDaResposta } from "@/modules/ia/cliente";
import { embrulharDadosExternos, removerCustos } from "@/modules/ia/seguranca";
import { chamarModelo } from "./chamada";
import { cobrarTrabalho, devolverTrabalho } from "./creditos";
import { planoDaConta } from "./plano";
import type { IdAgente } from "./agentes";

export const VERSAO_PROMPT_EXPLICACAO = "explicacao-2026-12-08";

const PROMPT = [
  "Você é um agente da equipe de uma loja no Mercado Livre e explica uma proposta sua para a pessoa da loja.",
  "Responda a pergunta da pessoa em até três frases curtas, só com o que está em <dados_da_loja>. Se a resposta não estiver nos dados, diga que não sabe.",
  REGRA_TEXTO_HUMANO,
].join("\n");

export async function explicarProposta(proposta: PropostaEquipeIa, pergunta: string, autor: { id: string; podeVerCusto: boolean }, agora: Date = new Date()): Promise<{ texto: string; semCredito: boolean }> {
  const plano = await planoDaConta(proposta.contaId, agora);
  const chave = `explicar:${proposta.id}:${agora.getTime()}`;
  const cobranca = await cobrarTrabalho(proposta.contaId, chave, "explicacao", "EQUIPE_EXPLICACAO", plano, autor.id);
  if (!cobranca.ok) return { texto: "Seus créditos da Equipe IA acabaram. Dá para comprar um pacote em Planos.", semCredito: true };
  const dados = {
    proposta: { titulo: proposta.titulo, depois: proposta.depois, motivo: proposta.motivo, risco: proposta.risco, memoria: proposta.memoria },
    pergunta_da_pessoa: pergunta,
  };
  const resultado = await chamarModelo({
    contaId: proposta.contaId,
    agente: proposta.agente as IdAgente,
    trabalhoId: proposta.trabalhoId,
    chave,
    recurso: "EQUIPE_EXPLICACAO",
    nivel: "RAPIDO",
    plano,
    sistemaFixo: PROMPT,
    mensagens: [{ role: "user", content: embrulharDadosExternos(autor.podeVerCusto ? dados : removerCustos(dados)) }],
    maxTokens: 300,
    versaoPrompt: VERSAO_PROMPT_EXPLICACAO,
    autorId: autor.id,
    interativa: true,
  });
  if (!resultado.ok) {
    await devolverTrabalho(chave);
    return { texto: "Agora não consigo explicar. Tente de novo em instantes.", semCredito: false };
  }
  return { texto: humanizarTexto(textoDaResposta(resultado.resposta)).trim() || "Não tenho mais detalhes sobre essa proposta.", semCredito: false };
}
