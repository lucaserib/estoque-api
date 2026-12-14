import { textoSemDadosPessoais } from "@/modules/ia/seguranca";
import { indexarDocumento } from "./busca";

export async function lembrarRespostaAprovada(entrada: { contaId: string; propostaId: string; pergunta: string; resposta: string; validoAte: Date | null }): Promise<void> {
  const pergunta = textoSemDadosPessoais(entrada.pergunta).trim();
  const resposta = textoSemDadosPessoais(entrada.resposta).trim();
  if (!pergunta || !resposta) return;
  await indexarDocumento({
    contaId: entrada.contaId,
    camada: "MEMORIA_LOJA",
    origemTipo: "RESPOSTA_APROVADA",
    origemId: entrada.propostaId,
    titulo: pergunta,
    texto: `Pergunta: ${pergunta}\nResposta aprovada: ${resposta}`,
    validoAte: entrada.validoAte,
  });
}
