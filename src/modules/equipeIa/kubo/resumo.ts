import type { TrabalhoEquipeIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeVer } from "@/lib/permissoes";
import { humanizarTexto, REGRA_TEXTO_HUMANO } from "@/lib/textoHumano";
import { calcularIndicadores } from "@/modules/financeiro/relatorios/motor";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { embrulharDadosExternos } from "@/modules/ia/seguranca";
import { textoDaResposta } from "@/modules/ia/cliente";
import { obterAcessoEquipe } from "../acesso";
import { chamarModelo, type PedidoChamada, type ResultadoChamada } from "../chamada";
import { obterConfiguracaoDaLoja } from "../configuracao";
import { registrarEvento } from "../eventos";
import type { ResultadoTrabalho } from "../fila";
import { inicioDoDiaSp } from "../orcamento";
import { planoDaConta } from "../plano";
import { mediana } from "../diagnostico/volume";
import { prazosAbertos } from "@/modules/reposicao/envios";
import { quadroDeReposicaoAtual } from "@/modules/reposicao/quadro";

const DIA_MS = 24 * 60 * 60 * 1000;
export const VERSAO_PROMPT_RESUMO = "resumo-2026-12-08";

export interface NumerosDoDia {
  respondidas: number;
  medianaMinutos: number | null;
  esperando: number;
  prazosAteAmanha: number;
  pedidos: number;
  faturamentoCentavos: number;
  sobraCentavos: number | null;
  acao: { rotulo: string; link: string } | null;
}

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export async function numerosDoDia(contaId: string, desde: Date, ate: Date): Promise<NumerosDoDia> {
  const [respondidas, perguntas, esperando, urgente, indicadores, prazos, quadro] = await Promise.all([
    prisma.propostaEquipeIa.count({ where: { contaId, tipoAcao: { in: ["RESPONDER_PERGUNTA", "RESPONDER_MENSAGEM"] }, status: { in: ["EXECUTADA", "SIMULADA"] }, executadaEm: { gte: desde, lt: ate } } }),
    prisma.perguntaMl.findMany({ where: { contaId, respondidaPeloSkubo: true, respondidaEm: { gte: desde, lt: ate } }, select: { criadaNoMlEm: true, respondidaEm: true } }),
    prisma.propostaEquipeIa.count({ where: { contaId, status: "ABERTA" } }),
    prisma.propostaEquipeIa.findFirst({ where: { contaId, status: "ABERTA" }, orderBy: [{ expiraEm: "asc" }, { createdAt: "asc" }], select: { id: true, titulo: true } }),
    calcularIndicadores(contaId, desde, new Date(ate.getTime() - 1)).catch(() => null),
    prazosAbertos(contaId, ate, 1).catch(() => []),
    quadroDeReposicaoAtual(contaId).catch(() => null),
  ]);
  const minutos = perguntas.filter((p) => p.respondidaEm).map((p) => (p.respondidaEm!.getTime() - p.criadaNoMlEm.getTime()) / 60_000);
  return {
    respondidas,
    medianaMinutos: mediana(minutos),
    esperando,
    prazosAteAmanha: prazos.length,
    pedidos: indicadores?.pedidos ?? 0,
    faturamentoCentavos: indicadores?.faturamento ?? 0,
    sobraCentavos: indicadores && indicadores.vendas ? indicadores.margemContribuicao : null,
    acao: urgente
      ? { rotulo: "Ver o que espera você", link: `/equipe-ia/aprovacoes?proposta=${urgente.id}` }
      : prazos.length > 0
        ? { rotulo: "Abrir o quadro de reposição", link: quadro ? `/operacao/quadros/${quadro.id}` : "/operacao/quadros" }
        : null,
  };
}

export function textoDoResumoPorCodigo(numeros: NumerosDoDia, comCusto: boolean): string {
  const partes: string[] = [];
  if (numeros.pedidos > 0) {
    partes.push(
      comCusto && numeros.sobraCentavos !== null
        ? `Ontem sobraram ${reais(numeros.sobraCentavos)} de ${numeros.pedidos} ${numeros.pedidos === 1 ? "venda" : "vendas"}.`
        : `Ontem foram ${numeros.pedidos} ${numeros.pedidos === 1 ? "venda" : "vendas"}, ${reais(numeros.faturamentoCentavos)} de faturamento.`
    );
  } else {
    partes.push("Ontem não houve venda registrada.");
  }
  partes.push(numeros.respondidas > 0 ? `A equipe respondeu ${numeros.respondidas} ${numeros.respondidas === 1 ? "pergunta" : "perguntas"}.` : "A equipe não respondeu pergunta ontem.");
  if (numeros.medianaMinutos !== null) partes.push(`Tempo mediano até a resposta: ${Math.round(numeros.medianaMinutos)} min.`);
  partes.push(numeros.esperando > 0 ? `${numeros.esperando} ${numeros.esperando === 1 ? "coisa espera" : "coisas esperam"} por você.` : "Nada parado esperando você.");
  if (numeros.prazosAteAmanha > 0) {
    partes.push(numeros.prazosAteAmanha === 1 ? "1 prazo de reposição vence até amanhã." : `${numeros.prazosAteAmanha} prazos de reposição vencem até amanhã.`);
  }
  return partes.join(" ");
}

const PROMPT_RESUMO = [
  "Você é o Kubo, gerente da equipe de uma loja no Mercado Livre. Escreva o bom-dia da loja em até três frases curtas, com os números que estão em <dados_da_loja> e nenhum outro.",
  "Comece com \"Bom dia!\". Não invente número, não dê conselho genérico.",
  REGRA_TEXTO_HUMANO,
].join("\n");

export async function gerarResumoDoDia(
  trabalho: Pick<TrabalhoEquipeIa, "id" | "contaId" | "tentativas">,
  agora: Date,
  chamar: (pedido: PedidoChamada) => Promise<ResultadoChamada> = chamarModelo
): Promise<{ texto: string; textoComCusto: string; numeros: NumerosDoDia }> {
  const hoje = inicioDoDiaSp(agora);
  const ontem = new Date(hoje.getTime() - DIA_MS);
  const numeros = await numerosDoDia(trabalho.contaId, ontem, hoje);
  const semCusto = textoDoResumoPorCodigo(numeros, false);
  const comCusto = textoDoResumoPorCodigo(numeros, true);
  const plano = await planoDaConta(trabalho.contaId, agora);
  const resultado = await chamar({
    contaId: trabalho.contaId,
    agente: "kubo",
    trabalhoId: trabalho.id,
    chave: `${trabalho.id}:${trabalho.tentativas}:resumo`,
    recurso: "EQUIPE_RESUMO",
    nivel: "RAPIDO",
    plano,
    sistemaFixo: PROMPT_RESUMO,
    mensagens: [{ role: "user", content: embrulharDadosExternos({ resumo_por_codigo: semCusto }) }],
    maxTokens: 250,
    versaoPrompt: VERSAO_PROMPT_RESUMO,
  });
  const doModelo = resultado.ok ? humanizarTexto(textoDaResposta(resultado.resposta)).trim() : "";
  const texto = doModelo && doModelo.length <= 600 ? doModelo : `Bom dia! ${semCusto}`;
  return { texto, textoComCusto: `Bom dia! ${comCusto}`, numeros };
}

export async function processarResumo(trabalho: TrabalhoEquipeIa, agora: Date = new Date()): Promise<ResultadoTrabalho> {
  const acesso = await obterAcessoEquipe(trabalho.contaId, agora);
  if (!acesso.disponivel) return { status: "CANCELADO", motivo: acesso.texto ?? "Equipe indisponível." };
  const config = await obterConfiguracaoDaLoja(trabalho.contaId);
  const { texto, textoComCusto, numeros } = await gerarResumoDoDia(trabalho, agora);
  await registrarEvento({
    contaId: trabalho.contaId,
    agente: "kubo",
    tipo: "RESUMO",
    texto,
    custoTexto: textoComCusto,
    trabalhoId: trabalho.id,
    dados: { acao: numeros.acao },
  });
  const pessoas = await prisma.user.findMany({
    where: { OR: [{ id: trabalho.contaId }, { id: { in: config.avisarUsuarioIds } }], bloqueadoEm: null },
    select: { id: true, role: true, email: true, name: true },
  });
  for (const pessoa of pessoas) {
    const doPapel = podeVer(pessoa.role, "VER_CUSTO") ? textoComCusto : texto;
    await prisma.notification.create({
      data: { userId: pessoa.id, type: "EQUIPE_IA", title: "Resumo do dia da equipe", body: doPapel.slice(0, 300), link: numeros.acao?.link ?? "/equipe-ia" },
    });
    if (config.resumoPorEmail && pessoa.email) {
      await enviarEmailSemFalhar({
        para: pessoa.email,
        modelo: "equipe-resumo",
        dados: { nome: pessoa.name, texto: doPapel, acao: numeros.acao },
        chaveIdempotencia: `equipe-resumo:${trabalho.id}:${pessoa.id}`,
        contaId: trabalho.contaId,
        userId: pessoa.id,
      });
    }
  }
  if (trabalho.chaveIdempotencia.startsWith("resumo:")) {
    await prisma.configuracaoEquipeIa.update({ where: { contaId: trabalho.contaId }, data: { ultimoResumoEm: agora } });
  }
  return { status: "CONCLUIDO" };
}

export function horaEmSaoPaulo(agora: Date): number {
  return Number(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "numeric", hourCycle: "h23" })) % 24;
}

