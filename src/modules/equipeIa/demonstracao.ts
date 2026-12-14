import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "./acesso";
import { obterClienteMl } from "./clienteMl";
import { obterConfiguracaoDaLoja } from "./configuracao";
import { cobrarTrabalho, devolverTrabalho } from "./creditos";
import { planoDaConta } from "./plano";
import { montarContextoDaPergunta } from "./nina/contexto";
import { registrarPerguntaDoMl } from "./nina/entrada";
import { gerarRascunhoDaPergunta } from "./nina/rascunho";
import { lerModelosDeResposta } from "./nina/regrasLocais";

export type ResultadoDemonstracao =
  | { tipo: "ABERTA"; mensagem: string }
  | { tipo: "SEM_PERGUNTA"; mensagem: string }
  | { tipo: "DEMONSTRACAO"; pergunta: string; respostaDaLoja: string; respostaDaNina: string; precisaPessoa: boolean; motivo: string | null };

export async function demonstrarNina(contaId: string, autorId: string, agora: Date = new Date()): Promise<ResultadoDemonstracao> {
  const acesso = await obterAcessoEquipe(contaId, agora);
  if (!acesso.disponivel) return { tipo: "SEM_PERGUNTA", mensagem: acesso.texto ?? "A Equipe IA não está disponível." };
  const aberta = await prisma.perguntaMl.findFirst({ where: { contaId, status: "UNANSWERED" }, select: { id: true } });
  if (aberta) return { tipo: "ABERTA", mensagem: "Você tem pergunta em aberto: a Nina já está cuidando dela em Aprovações." };

  const cliente = obterClienteMl();
  let pergunta = await prisma.perguntaMl.findFirst({
    where: { contaId, status: "ANSWERED", respondidaPeloSkubo: false, texto: { not: null }, resposta: { not: null } },
    orderBy: { criadaNoMlEm: "desc" },
  });
  if (!pergunta) {
    const contas = await prisma.mercadoLivreAccount.findMany({ where: { userId: contaId, isActive: true }, select: { id: true, mlUserId: true } });
    for (const conta of contas) {
      const respondidas = await cliente.listarPerguntasRespondidas(conta.id, conta.mlUserId, 5);
      const escolhida = respondidas.find((p) => p.texto && p.resposta && p.itemId);
      if (escolhida) {
        pergunta = await registrarPerguntaDoMl(contaId, conta.id, escolhida, agora);
        break;
      }
    }
  }
  if (!pergunta || !pergunta.texto || !pergunta.resposta) {
    return { tipo: "SEM_PERGUNTA", mensagem: "Sua loja ainda não tem pergunta respondida. Quando chegar a primeira, a Nina mostra aqui como responderia." };
  }

  const config = await obterConfiguracaoDaLoja(contaId);
  const contexto = await montarContextoDaPergunta(pergunta, config, cliente);
  const plano = await planoDaConta(contaId, agora);
  const chave = `demonstracao:${pergunta.id}:${agora.getTime()}`;
  const cobranca = await cobrarTrabalho(contaId, chave, "resposta", "EQUIPE_RESPOSTA", plano, autorId);
  const rascunho = await gerarRascunhoDaPergunta({
    contexto,
    modelos: lerModelosDeResposta(config.modelosResposta),
    base: { contaId, agente: "nina", trabalhoId: chave, plano },
    prefixo: chave,
    podeUsarIa: cobranca.ok,
  });
  if (cobranca.ok && !rascunho.usouIa) await devolverTrabalho(chave);
  return {
    tipo: "DEMONSTRACAO",
    pergunta: pergunta.texto,
    respostaDaLoja: pergunta.resposta,
    respostaDaNina: rascunho.texto,
    precisaPessoa: rascunho.precisaPessoa,
    motivo: rascunho.motivoPessoa,
  };
}
