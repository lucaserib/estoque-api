import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { criarFiltroDeTextoHumano, humanizarTexto } from "@/lib/textoHumano";
import { obterProvedorIa, type BlocoConteudoParam, type MensagemParam, type ProvedorIa, type RespostaIa, type ResultadoFerramentaParam } from "@/modules/ia/cliente";
import { IaCanceladaError, IaIndisponivelError } from "@/modules/ia/erros";
import { definicoesParaApi, executarFerramenta, ferramentasDoPapel, montarContextoFerramenta } from "@/modules/ia/ferramentas/registro";
import { custoEmMicroCentavos, custoMaximoEmMicroCentavos, estimarTokensDeEntrada, obterTabelaPrecos } from "@/modules/ia/precos";
import { registrarUsoIa } from "@/modules/ia/uso";
import { obterAcessoEquipe } from "../acesso";
import { AGENTES, nomeDoAgente, type IdAgente } from "../agentes";
import { modeloDoNivel } from "../chamada";
import { agentesDaLoja, obterConfiguracaoDaLoja, obterConfiguracaoPlataforma } from "../configuracao";
import { cobrarTrabalho, devolverTrabalho } from "../creditos";
import { registrarEvento } from "../eventos";
import { acertarOrcamento, reservarOrcamento, type NivelModelo } from "../orcamento";
import { planoDaConta, type PlanoDaConta } from "../plano";
import { executarFerramentaDaEquipe, FERRAMENTAS_DA_EQUIPE, NOMES_FERRAMENTAS_DA_EQUIPE, type ContextoDaFerramentaDaEquipe } from "./ferramentas";
import { montarContextoDaOrdem, PROMPT_KUBO_GERENTE, VERSAO_PROMPT_KUBO } from "./prompt";
import { atualizarResumoDoDia } from "../resumoDiario";

export const MAX_ITERACOES_ORDEM = 4;
const MAX_TOKENS_ORDEM = 1200;

export type EventoOrdem =
  | { tipo: "ordem"; id: string }
  | { tipo: "texto"; delta: string }
  | { tipo: "ferramenta"; rotulo: string; estado: "inicio" | "fim" | "erro" }
  | { tipo: "trabalho"; trabalhoId: string; agente: IdAgente; titulo: string }
  | { tipo: "opcoes"; pergunta: string; opcoes: string[] }
  | { tipo: "fim"; ordemId: string; trabalhos: number; creditos: number }
  | { tipo: "erro"; codigo: string; mensagem: string };

export interface PedidoOrdem {
  usuario: { id: string; contaId: string; role: UserRole };
  texto: string;
  origem: "TEXTO" | "AUDIO";
  pagina?: string | null;
  emitir: (evento: EventoOrdem) => void;
  sinal?: AbortSignal;
  provedor?: ProvedorIa;
  agora?: Date;
}

async function reservarParaOrdem(
  plano: PlanoDaConta,
  contaId: string,
  chave: string,
  tokens: number,
  niveis: NivelModelo[]
): Promise<{ nivel: NivelModelo; modelo: string; maximo: number } | null> {
  const tabela = await obterTabelaPrecos();
  for (const nivel of niveis) {
    const modelo = modeloDoNivel(nivel);
    const maximo = custoMaximoEmMicroCentavos(tabela, modelo, tokens, MAX_TOKENS_ORDEM);
    if (maximo === null) continue;
    const reserva = await reservarOrcamento({
      contaId,
      chave: `${chave}:${nivel}`,
      ciclo: plano.ciclo,
      tetoMicro: plano.tetoMicro,
      nivel,
      maxMicro: maximo,
      temCreditoPago: plano.temCreditoPago,
    });
    if (reserva.ok) return { nivel, modelo, maximo };
    if (reserva.motivo === "DISJUNTOR") return null;
  }
  return null;
}

export async function executarOrdem(pedido: PedidoOrdem): Promise<{ ordemId: string | null; resposta: string; trabalhos: number }> {
  const { usuario, emitir } = pedido;
  const agora = pedido.agora ?? new Date();
  const provedor = pedido.provedor ?? obterProvedorIa();
  const texto = pedido.texto.trim().slice(0, 1000);
  const acesso = await obterAcessoEquipe(usuario.contaId, agora);
  if (!acesso.disponivel) {
    emitir({ tipo: "erro", codigo: acesso.motivo ?? "INDISPONIVEL", mensagem: acesso.texto ?? "A Equipe IA não está disponível." });
    return { ordemId: null, resposta: "", trabalhos: 0 };
  }

  const plataforma = await obterConfiguracaoPlataforma();
  if (!plataforma.agentes.kubo.ligado) {
    emitir({ tipo: "erro", codigo: "KUBO_DESLIGADO", mensagem: "O Kubo está desligado pela equipe Skubo agora. As perguntas continuam chegando para você em Aprovações." });
    return { ordemId: null, resposta: "", trabalhos: 0 };
  }
  const niveis: NivelModelo[] = plataforma.agentes.kubo.modelo === "PRINCIPAL" ? ["PRINCIPAL", "RAPIDO"] : ["RAPIDO"];
  const [config, agentes, dono] = await Promise.all([
    obterConfiguracaoDaLoja(usuario.contaId),
    agentesDaLoja(usuario.contaId, plataforma),
    prisma.configuracaoGeral.findUnique({ where: { userId: usuario.contaId }, select: { nomeLoja: true } }),
  ]);
  const ordem = await prisma.ordemEquipeIa.create({
    data: { contaId: usuario.contaId, autorId: usuario.id, texto, origem: pedido.origem, pagina: pedido.pagina?.slice(0, 200) ?? null },
  });
  emitir({ tipo: "ordem", id: ordem.id });
  const nomes = config.nomes as Record<string, unknown>;
  const pausada = config.pausada || Boolean(config.pausadaPeloAdminEm);
  const filtro = criarFiltroDeTextoHumano((delta) => emitir({ tipo: "texto", delta }));
  let recebido = "";
  const emitirTexto = (delta: string) => {
    recebido += delta;
    filtro.adicionar(delta);
  };

  const plano = await planoDaConta(usuario.contaId, agora);
  const cobranca = await cobrarTrabalho(usuario.contaId, ordem.id, "ordem", "EQUIPE_ORDEM", plano, usuario.id);
  if (!cobranca.ok) {
    emitirTexto(`Seus créditos da Equipe IA acabaram. As perguntas continuam chegando para você em Aprovações, e dá para comprar um pacote em Planos.`);
    const resposta = filtro.terminar().trim();
    await prisma.ordemEquipeIa.update({ where: { id: ordem.id }, data: { status: "SEM_CREDITO", resposta } });
    emitir({ tipo: "fim", ordemId: ordem.id, trabalhos: 0, creditos: 0 });
    return { ordemId: ordem.id, resposta, trabalhos: 0 };
  }

  const contextoEquipe: ContextoDaFerramentaDaEquipe = { contaId: usuario.contaId, autorId: usuario.id, ordemId: ordem.id, pausada, desligados: agentes.filter((a) => !a.ligado).map((a) => a.agente), criados: [] };
  const definicoes = ferramentasDoPapel(usuario.role);
  const ferramentas = [...definicoesParaApi(definicoes), ...FERRAMENTAS_DA_EQUIPE];
  const contextoLeitura = montarContextoFerramenta(usuario, agora);
  const sistemaVariavel = montarContextoDaOrdem({
    agora,
    nomeDaLoja: dono?.nomeLoja ?? null,
    pagina: pedido.pagina ?? null,
    pausada,
    agentes: agentes.map((a) => ({ id: a.agente, nome: nomeDoAgente(a.agente, nomes), papel: AGENTES[a.agente].papel, nivel: a.nivel, ligado: a.ligado })),
  });
  const mensagens: MensagemParam[] = [{ role: "user", content: texto }];
  let usouIa = false;
  let parou = false;

  try {
    for (let iteracao = 0; iteracao < MAX_ITERACOES_ORDEM && !parou; iteracao++) {
      const ultima = iteracao === MAX_ITERACOES_ORDEM - 1;
      const tokens = estimarTokensDeEntrada([PROMPT_KUBO_GERENTE, sistemaVariavel, JSON.stringify(mensagens), JSON.stringify(ferramentas)]);
      const chave = `ordem:${ordem.id}:${iteracao}`;
      const reserva = await reservarParaOrdem(plano, usuario.contaId, chave, tokens, niveis);
      if (!reserva) {
        if (!usouIa) emitirTexto("O teto de custo da equipe chegou. Agora eu só faço o que é conta, sem IA. As perguntas continuam chegando para você em Aprovações.");
        break;
      }
      const inicio = Date.now();
      let resposta: RespostaIa;
      try {
        resposta = await provedor.transmitirMensagem(
          {
            recurso: "EQUIPE_ORDEM",
            modelo: reserva.modelo,
            sistemaFixo: PROMPT_KUBO_GERENTE,
            sistemaVariavel,
            mensagens,
            ferramentas,
            semFerramentas: ultima,
            maxTokens: MAX_TOKENS_ORDEM,
            esforco: "low",
            sinal: pedido.sinal,
          },
          emitirTexto
        );
      } catch (error) {
        await acertarOrcamento(`${chave}:${reserva.nivel}`, reserva.maximo);
        await registrarUsoIa({
          contaId: usuario.contaId,
          autorId: usuario.id,
          recurso: "EQUIPE_ORDEM",
          modelo: reserva.modelo,
          uso: null,
          duracaoMs: Date.now() - inicio,
          sucesso: false,
          codigoErro: error instanceof IaCanceladaError ? "CANCELADO" : error instanceof IaIndisponivelError ? error.detalhe ?? error.codigo : "ERRO_INTERNO",
          versaoPrompt: VERSAO_PROMPT_KUBO,
          custoMicroCentavos: 0,
          agente: "kubo",
          trabalhoId: ordem.id,
        });
        throw error;
      }
      usouIa = true;
      const custo = custoEmMicroCentavos(await obterTabelaPrecos(), reserva.modelo, resposta.usage) ?? reserva.maximo;
      await acertarOrcamento(`${chave}:${reserva.nivel}`, custo);
      await registrarUsoIa({
        contaId: usuario.contaId,
        autorId: usuario.id,
        recurso: "EQUIPE_ORDEM",
        modelo: reserva.modelo,
        uso: resposta.usage,
        duracaoMs: Date.now() - inicio,
        sucesso: resposta.stop_reason !== "refusal",
        versaoPrompt: VERSAO_PROMPT_KUBO,
        custoMicroCentavos: custo,
        agente: "kubo",
        trabalhoId: ordem.id,
      });
      if (resposta.stop_reason === "refusal") {
        emitirTexto("Não consigo ajudar com esse pedido.");
        break;
      }
      const usos = resposta.content.filter(
        (bloco): bloco is Extract<RespostaIa["content"][number], { type: "tool_use" }> => bloco.type === "tool_use"
      );
      if (usos.length === 0 || ultima || resposta.stop_reason === "max_tokens") break;
      mensagens.push({ role: "assistant", content: resposta.content as unknown as BlocoConteudoParam[] });
      if (recebido && !recebido.endsWith("\n")) emitirTexto("\n\n");
      const resultados: ResultadoFerramentaParam[] = [];
      for (const uso of usos) {
        if (NOMES_FERRAMENTAS_DA_EQUIPE.has(uso.name)) {
          const r = await executarFerramentaDaEquipe(uso.name, uso.input, contextoEquipe);
          if (r.trabalho) emitir({ tipo: "trabalho", ...r.trabalho });
          if (r.esclarecimento) {
            emitir({ tipo: "opcoes", ...r.esclarecimento });
            emitirTexto(r.esclarecimento.pergunta);
            parou = true;
          }
          resultados.push({ type: "tool_result", tool_use_id: uso.id, content: r.conteudo, ...(r.erro ? { is_error: true } : {}) });
        } else {
          emitir({ tipo: "ferramenta", rotulo: "Consultando os dados da loja", estado: "inicio" });
          const r = await executarFerramenta(uso.name, uso.input, contextoLeitura);
          emitir({ tipo: "ferramenta", rotulo: r.rotulo, estado: r.erro ? "erro" : "fim" });
          resultados.push({ type: "tool_result", tool_use_id: uso.id, content: r.conteudo, ...(r.erro ? { is_error: true } : {}) });
        }
      }
      if (pedido.sinal?.aborted) throw new IaCanceladaError();
      mensagens.push({ role: "user", content: resultados });
    }

    let resposta = humanizarTexto(filtro.terminar().trim());
    if (!resposta) resposta = contextoEquipe.criados.length > 0 ? "Passei o pedido para a equipe." : "Não consegui entender o pedido. Pode dizer de outro jeito?";
    if (!usouIa) await devolverTrabalho(ordem.id);
    const trabalhos = contextoEquipe.criados.length;
    await prisma.ordemEquipeIa.update({
      where: { id: ordem.id },
      data: { resposta, trabalhos, status: "CONCLUIDA", creditos: usouIa ? cobranca.creditos : 0 },
    });
    await atualizarResumoDoDia(usuario.contaId).catch(() => undefined);
    await registrarEvento({
      contaId: usuario.contaId,
      agente: "kubo",
      tipo: trabalhos > 0 ? "TRABALHO_CRIADO" : "PRONTO",
      texto: trabalhos > 0 ? `recebeu seu pedido e dividiu entre a equipe (${trabalhos} ${trabalhos === 1 ? "trabalho" : "trabalhos"}).` : "respondeu seu pedido.",
      dados: { ordemId: ordem.id },
    });
    emitir({ tipo: "fim", ordemId: ordem.id, trabalhos, creditos: usouIa ? cobranca.creditos : 0 });
    return { ordemId: ordem.id, resposta, trabalhos };
  } catch (error) {
    await devolverTrabalho(ordem.id).catch(() => 0);
    await prisma.ordemEquipeIa.update({ where: { id: ordem.id }, data: { status: "FALHOU" } }).catch(() => null);
    if (!(error instanceof IaCanceladaError)) {
      emitir({ tipo: "erro", codigo: "FALHA", mensagem: "O Kubo não conseguiu responder agora. Tente de novo em instantes." });
    }
    return { ordemId: ordem.id, resposta: "", trabalhos: contextoEquipe.criados.length };
  }
}
