import { prisma } from "@/lib/prisma";
import { provedorDeTranscricao } from "@/modules/agente/transcricao";
import { tetoMensalCentavos as tetoDoKubo } from "@/modules/agente/limites";
import { AGENTES } from "@/modules/equipeIa/agentes";
import {
  audioDaEquipeLigado,
  contasLiberadasDaEquipe,
  degustacaoGeralLigada,
  equipeIaLigadaNoServidor,
  escritaNoMlLigada,
  mlProvedorFalso,
  tetoDiarioPlataformaCentavos,
  tetoMensalPlataformaCentavos,
} from "@/modules/equipeIa/config";
import { obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { estadoDoDisjuntor } from "@/modules/equipeIa/orcamento";
import { DEPENDENCIAS_CICLO_20, prontidaoDosAgentes } from "@/modules/equipeIa/prontidao";
import { iaConfigurada, iaDesligada, modeloPrincipal, modeloRapido, usarProvedorFalso } from "@/modules/ia/config";
import { listarVersoesPrecos, MICRO_POR_CENTAVO, obterTabelaPrecos, precoDoModelo } from "@/modules/ia/precos";

export type SituacaoItem = "ok" | "aviso" | "erro";

export interface ItemProntidao {
  id: string;
  grupo: string;
  titulo: string;
  situacao: SituacaoItem;
  detalhe: string;
  comando?: string;
}

const MINUTOS_DE_ATRASO = 5;

function emProducao(): boolean {
  return process.env.VERCEL_ENV === "production";
}

function decimal(valor: number): string {
  return valor.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
}

function reais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export async function montarProntidao(agora: Date = new Date()) {
  const limiteAtraso = new Date(agora.getTime() - MINUTOS_DE_ATRASO * 60_000);
  const seteDias = new Date(agora.getTime() - 7 * 86_400_000);
  const [plataforma, tabela, versoes, disjuntor, atrasados, ultimoIniciado, contasMl, avisosPergunta, avisosMensagem] = await Promise.all([
    obterConfiguracaoPlataforma(),
    obterTabelaPrecos(),
    listarVersoesPrecos(10),
    estadoDoDisjuntor(agora, false),
    prisma.trabalhoEquipeIa.count({ where: { status: "NA_FILA", OR: [{ proximaTentativaEm: { lt: limiteAtraso } }, { proximaTentativaEm: null, createdAt: { lt: limiteAtraso } }] } }),
    prisma.trabalhoEquipeIa.findFirst({ where: { iniciadoEm: { not: null } }, orderBy: { iniciadoEm: "desc" }, select: { iniciadoEm: true } }),
    prisma.mercadoLivreAccount.count(),
    prisma.mercadoLivreWebhook.count({ where: { topic: "questions", receivedAt: { gte: seteDias } } }),
    prisma.mercadoLivreWebhook.count({ where: { topic: "messages", receivedAt: { gte: seteDias } } }),
  ]);

  const itens: ItemProntidao[] = [];
  const add = (item: ItemProntidao) => itens.push(item);

  add({ id: "servidor", grupo: "Chaves", titulo: "EQUIPE_IA no servidor", situacao: equipeIaLigadaNoServidor() ? "ok" : "aviso", detalhe: equipeIaLigadaNoServidor() ? "Ligada." : "Desligada: nenhuma loja vê a Equipe IA." });
  add({ id: "plataforma", grupo: "Chaves", titulo: "Interruptor geral do admin", situacao: plataforma.ligada ? "ok" : "aviso", detalhe: plataforma.ligada ? "Ligado." : "Desligado em todas as lojas." });
  add({
    id: "liberacao",
    grupo: "Chaves",
    titulo: "Quem pode usar",
    situacao: "ok",
    detalhe: plataforma.liberarTodas
      ? "Todas as lojas."
      : degustacaoGeralLigada()
        ? "Todas as lojas com assinatura ativa, pela degustação geral."
        : `${plataforma.contasLiberadas.length + contasLiberadasDaEquipe().size} conta(s) na lista (admin e EQUIPE_IA_CONTAS_LIBERADAS).`,
  });
  add({
    id: "degustacao-geral",
    grupo: "Chaves",
    titulo: "EQUIPE_IA_DEGUSTACAO_GERAL (degustação para todo assinante)",
    situacao: "ok",
    detalhe: degustacaoGeralLigada()
      ? "Ligada: toda loja com assinatura ativa entra, e o site e o app anunciam a equipe incluída."
      : "Desligada: só entram as lojas da lista, e o site não fala da equipe incluída.",
  });
  add({
    id: "escrita",
    grupo: "Chaves",
    titulo: "EQUIPE_IA_ESCRITA (enviar ao Mercado Livre)",
    situacao: escritaNoMlLigada() ? "aviso" : "ok",
    detalhe: escritaNoMlLigada() ? "Ligada: respostas aprovadas vão para o Mercado Livre." : "Desligada: aprovar grava uma simulação e nada sai.",
  });

  const falsos = [
    { nome: "IA_PROVEDOR_FALSO", ligado: usarProvedorFalso() },
    { nome: "ML_PROVEDOR_FALSO", ligado: mlProvedorFalso() || ["1", "true", "sim"].includes(process.env.ML_PROVEDOR_FALSO?.trim().toLowerCase() ?? "") },
    { nome: "MP_PROVEDOR_FALSO", ligado: ["1", "true", "sim"].includes(process.env.MP_PROVEDOR_FALSO?.trim().toLowerCase() ?? "") },
  ].filter((f) => f.ligado);
  add({
    id: "falsos",
    grupo: "Chaves",
    titulo: "Provedores falsos",
    situacao: falsos.length === 0 ? "ok" : emProducao() ? "erro" : "aviso",
    detalhe: falsos.length === 0 ? "Nenhum ligado." : `Ligados: ${falsos.map((f) => f.nome).join(", ")}.${emProducao() ? " Desligue em produção." : " Normal fora da produção."}`,
  });
  add({
    id: "anthropic",
    grupo: "Modelos e preços",
    titulo: "Chave da Anthropic",
    situacao: iaDesligada() ? "erro" : iaConfigurada() || usarProvedorFalso() ? "ok" : "erro",
    detalhe: iaDesligada() ? "IA_DESLIGADA está ligada." : iaConfigurada() ? "Configurada." : usarProvedorFalso() ? "Sem chave, usando o provedor falso." : "ANTHROPIC_API_KEY ausente.",
  });
  for (const [rotulo, modelo] of [
    ["Modelo principal", modeloPrincipal()],
    ["Modelo rápido", modeloRapido()],
  ] as const) {
    const preco = precoDoModelo(tabela, modelo);
    add({
      id: `preco-${modelo}`,
      grupo: "Modelos e preços",
      titulo: `${rotulo}: ${modelo}`,
      situacao: preco ? "ok" : "erro",
      detalhe: preco
        ? `US$ ${decimal(preco.entrada)} entrada e US$ ${decimal(preco.saida)} saída por milhão de tokens (tabela v${tabela.versao}${tabela.versao === 0 ? ", das variáveis IA_PRECO_*" : ""}).`
        : "Sem preço na tabela: a Equipe IA fica no modo só código até o preço entrar.",
    });
  }
  add({ id: "cotacao", grupo: "Modelos e preços", titulo: "Cotação do dólar", situacao: tabela.cotacaoDolar >= 5 ? "ok" : "aviso", detalhe: `R$ ${tabela.cotacaoDolar.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} por dólar. Use uma cotação com folga.` });

  add({
    id: "teto-dia",
    grupo: "Tetos",
    titulo: "Teto diário da plataforma",
    situacao: disjuntor.dia.nivel >= 100 ? "erro" : disjuntor.dia.nivel >= 80 ? "aviso" : "ok",
    detalhe: `${reais(Math.round(disjuntor.dia.usadoMicro / MICRO_POR_CENTAVO))} de ${reais(tetoDiarioPlataformaCentavos())} hoje (EQUIPE_IA_TETO_DIARIO_CENTAVOS).`,
  });
  add({
    id: "teto-mes",
    grupo: "Tetos",
    titulo: "Teto mensal da plataforma",
    situacao: disjuntor.mes.nivel >= 100 ? "erro" : disjuntor.mes.nivel >= 80 ? "aviso" : "ok",
    detalhe: `${reais(Math.round(disjuntor.mes.usadoMicro / MICRO_POR_CENTAVO))} de ${reais(tetoMensalPlataformaCentavos())} no mês (EQUIPE_IA_TETO_MENSAL_CENTAVOS). Ponha também um limite de gasto no Console da Anthropic.`,
  });
  add({ id: "teto-kubo", grupo: "Tetos", titulo: "Teto do Kubo que configura a loja", situacao: "ok", detalhe: `${reais(tetoDoKubo())} por mês (AGENTE_TETO_MENSAL_CENTAVOS), separado da Equipe IA.` });

  add({
    id: "cron",
    grupo: "Fila",
    titulo: "Cron da fila (a cada minuto)",
    situacao: !process.env.CRON_SECRET?.trim() ? "erro" : atrasados > 0 ? "aviso" : "ok",
    detalhe: !process.env.CRON_SECRET?.trim()
      ? "CRON_SECRET ausente: o cron /api/cron/equipe-ia-fila recusa as chamadas."
      : `${atrasados} trabalho(s) esperando há mais de ${MINUTOS_DE_ATRASO} minutos. Último trabalho iniciado: ${ultimoIniciado?.iniciadoEm ? ultimoIniciado.iniciadoEm.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "nenhum ainda"}.`,
  });

  const transcricao = provedorDeTranscricao();
  add({
    id: "audio",
    grupo: "Áudio",
    titulo: "Pedido por áudio",
    situacao: !audioDaEquipeLigado() ? "ok" : transcricao ? "ok" : "aviso",
    detalhe: !audioDaEquipeLigado()
      ? "EQUIPE_IA_AUDIO desligado: o microfone não aparece. Ligado, usa o ditado do navegador e, sem ele, a transcrição do servidor."
      : transcricao
        ? `Transcrição pelo ${transcricao}${tabela.transcricaoDolarPorMinuto ? `, US$ ${decimal(tabela.transcricaoDolarPorMinuto)} por minuto` : ", sem preço na tabela"}.`
        : "Ligado, sem provedor de transcrição: só o ditado do navegador funciona.",
  });

  add({
    id: "ml-contas",
    grupo: "Mercado Livre",
    titulo: "Avisos de perguntas e mensagens",
    situacao: contasMl === 0 ? "aviso" : avisosPergunta > 0 ? "ok" : "aviso",
    detalhe: `${contasMl} conta(s) do ML conectada(s). Últimos 7 dias: ${avisosPergunta} aviso(s) de questions e ${avisosMensagem} de messages.${avisosPergunta === 0 ? " Confira se o tópico questions está assinado no DevCenter." : ""}`,
  });
  add({
    id: "ml-permissoes",
    grupo: "Mercado Livre",
    titulo: "Permissões do app no DevCenter",
    situacao: "aviso",
    detalhe: "Responder perguntas e mensagens exige as permissões funcionais e os tópicos questions, messages, claims e claims_actions. O app não lê essa tela; a prova roda na sua máquina, só leitura.",
    comando: "npx vercel env pull .env.producao --environment production && npm run verificar:ciclo21 && rm .env.producao",
  });

  for (const dependencia of DEPENDENCIAS_CICLO_20) {
    const presente = dependencia.presente();
    add({
      id: `ciclo20-${dependencia.id}`,
      grupo: "Ciclo 20",
      titulo: dependencia.descricao,
      situacao: presente ? "ok" : "aviso",
      detalhe: presente ? "No código." : "Fora do código: Duda e Téo ficam travados em Observa.",
    });
  }

  return {
    itens,
    agentes: prontidaoDosAgentes().map((p) => ({ ...p, nome: AGENTES[p.agente].nome })),
    precos: { atual: tabela, versoes: versoes.map((v) => ({ versao: v.versao, vigenteDesde: v.vigenteDesde?.toISOString() ?? null, criadaPor: v.criadaPor ?? null, observacao: v.observacao ?? null })) },
    plataforma: { ligada: plataforma.ligada, liberarTodas: plataforma.liberarTodas, contasLiberadas: plataforma.contasLiberadas, contasDoAmbiente: [...contasLiberadasDaEquipe()] },
    vazao: plataforma.vazao,
  };
}
