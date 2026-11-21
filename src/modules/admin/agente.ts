import type { Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { inicioDoMes } from "@/modules/financeiro/dominio/periodo";
import { RECURSOS_DO_AGENTE } from "@/modules/ia/uso";
import { limparCacheBaseAjuda, responderChamado } from "@/modules/agente/ajuda";
import { obterConfiguracaoAgente } from "@/modules/agente/configuracao";
import { apresentarPergunta, montarFila } from "@/modules/agente/fila";
import { interpretarResposta } from "@/modules/agente/interpretacao";
import { planejarOperacao } from "@/modules/agente/operacoes";
import { TIPOS_PERGUNTA, tipoDaPergunta } from "@/modules/agente/perguntas";
import { desfazer } from "@/modules/agente/sessao";
import type { ContextoAgente } from "@/modules/agente/tipos";
import { ErroAdmin } from "@/helpers/verifyAdminPlataforma";

const DIA_MS = 24 * 60 * 60 * 1000;

export interface RegistroAuditoria {
  acao: string;
  alvoTipo: string;
  alvoId: string | null;
  antes?: unknown;
  depois?: unknown;
}

function diaSp(data: Date): string {
  return data.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

function mediana(valores: number[]): number | null {
  if (valores.length === 0) return null;
  const ordenados = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ordenados.length / 2);
  return ordenados.length % 2 === 0 ? (ordenados[meio - 1] + ordenados[meio]) / 2 : ordenados[meio];
}

function tipoDaChave(chave: string): string {
  return chave.split(":")[0];
}

function taxa(parte: number, total: number): number | null {
  return total === 0 ? null : Math.round((parte / total) * 1000) / 10;
}

export async function visaoGeralAgente(dias = 30, agora: Date = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA_MS);
  const mes = inicioDoMes(agora);
  const [sessoes, mensagens, alteracoes, pulos, usos, concluidasNoMes] = await Promise.all([
    prisma.sessaoAgente.findMany({
      where: { iniciadaEm: { gte: desde } },
      select: { contaId: true, iniciadaEm: true, percentualInicial: true, percentualFinal: true, concluidaEm: true },
      orderBy: { iniciadaEm: "desc" },
    }),
    prisma.mensagemAgente.findMany({
      where: { autor: "CLIENTE", createdAt: { gte: desde }, canal: { not: null } },
      select: { createdAt: true, canal: true },
      take: 50_000,
    }),
    prisma.alteracaoAgente.findMany({
      where: { createdAt: { gte: desde } },
      select: { interpretadoPor: true, corrigidaEm: true, versaoPrompt: true, tipoPergunta: true, status: true },
    }),
    prisma.puloConfiguracao.findMany({
      where: { createdAt: { gte: desde }, motivo: { in: ["PULOU", "NAO_SEI"] } },
      select: { perguntaChave: true },
    }),
    prisma.usoIa.groupBy({
      by: ["recurso"],
      where: { recurso: { in: RECURSOS_DO_AGENTE }, createdAt: { gte: mes } },
      _sum: { custoCentavos: true },
      _count: { _all: true },
    }),
    prisma.sessaoAgente.findMany({
      where: { concluidaEm: { gte: mes }, percentualFinal: { gte: 100 } },
      select: { contaId: true },
      distinct: ["contaId"],
    }),
  ]);

  const ultimaPorConta = new Map<string, number>();
  for (const sessao of sessoes) {
    if (!ultimaPorConta.has(sessao.contaId)) ultimaPorConta.set(sessao.contaId, sessao.percentualFinal ?? sessao.percentualInicial);
  }
  const percentuais = [...ultimaPorConta.values()];

  const contasConcluidas = [...new Set(sessoes.filter((s) => s.concluidaEm && (s.percentualFinal ?? 0) >= 100).map((s) => s.contaId))];
  const historico = contasConcluidas.length
    ? await prisma.sessaoAgente.findMany({
        where: { contaId: { in: contasConcluidas } },
        select: { contaId: true, iniciadaEm: true, concluidaEm: true, percentualFinal: true },
        orderBy: { iniciadaEm: "asc" },
      })
    : [];
  const tempos: number[] = [];
  for (const contaId of contasConcluidas) {
    const daConta = historico.filter((h) => h.contaId === contaId);
    const primeira = daConta[0]?.iniciadaEm;
    const conclusao = daConta.find((h) => h.concluidaEm && (h.percentualFinal ?? 0) >= 100)?.concluidaEm;
    if (primeira && conclusao) tempos.push((conclusao.getTime() - primeira.getTime()) / DIA_MS);
  }

  type Canais = { BOTAO: number; TEXTO: number; AUDIO: number; FORMULARIO: number };
  const porDia = new Map<string, Canais>();
  for (let i = dias - 1; i >= 0; i--) porDia.set(diaSp(new Date(agora.getTime() - i * DIA_MS)), { BOTAO: 0, TEXTO: 0, AUDIO: 0, FORMULARIO: 0 });
  for (const mensagem of mensagens) {
    const dia = porDia.get(diaSp(mensagem.createdAt));
    if (dia && mensagem.canal) dia[mensagem.canal] += 1;
  }

  const porModelo = alteracoes.filter((a) => a.interpretadoPor === "MODELO").length;
  const corrigidas = alteracoes.filter((a) => a.corrigidaEm).length;
  const contagemPulos = new Map<string, number>();
  for (const pulo of pulos) contagemPulos.set(tipoDaChave(pulo.perguntaChave), (contagemPulos.get(tipoDaChave(pulo.perguntaChave)) ?? 0) + 1);

  const versoes = new Map<string, { total: number; corrigidas: number }>();
  for (const alteracao of alteracoes.filter((a) => a.interpretadoPor === "MODELO")) {
    const chave = alteracao.versaoPrompt ?? "sem versão";
    const atual = versoes.get(chave) ?? { total: 0, corrigidas: 0 };
    versoes.set(chave, { total: atual.total + 1, corrigidas: atual.corrigidas + (alteracao.corrigidaEm ? 1 : 0) });
  }

  const custoMes = usos.reduce((total, u) => total + (u._sum.custoCentavos ?? 0), 0);

  return {
    dias,
    contasAtendidas: ultimaPorConta.size,
    percentualMedio: percentuais.length ? Math.round(percentuais.reduce((a, b) => a + b, 0) / percentuais.length) : null,
    tempoMedianoAte100Dias: mediana(tempos),
    respostas: mensagens.length,
    respostasPorDia: [...porDia.entries()].map(([dia, canais]) => ({ dia, ...canais })),
    alteracoes: alteracoes.length,
    resolvidasSemModeloPercentual: taxa(alteracoes.length - porModelo, alteracoes.length),
    corrigidasPercentual: taxa(corrigidas, alteracoes.length),
    maisPuladas: [...contagemPulos.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tipo, quantidade]) => ({ tipo, titulo: tipoDaPergunta(tipo)?.titulo ?? tipo, quantidade })),
    custoMesCentavos: custoMes,
    custoPorRecurso: usos.map((u) => ({ recurso: u.recurso, custoCentavos: u._sum.custoCentavos ?? 0, chamadas: u._count._all })),
    lojasConcluidasNoMes: concluidasNoMes.length,
    custoPorLojaConcluidaCentavos: concluidasNoMes.length ? Math.round(custoMes / concluidasNoMes.length) : null,
    conversao: await conversaoComESemAgente(agora),
    correcaoPorVersao: [...versoes.entries()].map(([versao, v]) => ({ versao, total: v.total, corrigidas: v.corrigidas, taxa: taxa(v.corrigidas, v.total) })),
  };
}

async function conversaoComESemAgente(agora: Date) {
  const desde = new Date(agora.getTime() - 90 * DIA_MS);
  const contas = await prisma.user.findMany({
    where: { contaId: null, createdAt: { gte: desde, lte: new Date(agora.getTime() - 7 * DIA_MS) } },
    select: { id: true },
  });
  const ids = contas.map((c) => c.id);
  if (ids.length === 0) return { comAgente: { contas: 0, pagas: 0, taxa: null }, semAgente: { contas: 0, pagas: 0, taxa: null } };
  const [usaram, pagaram] = await Promise.all([
    prisma.sessaoAgente.findMany({ where: { contaId: { in: ids } }, select: { contaId: true }, distinct: ["contaId"] }),
    prisma.pagamentoPlataforma.findMany({
      where: { contaId: { in: ids }, aprovadoEm: { not: null } },
      select: { contaId: true },
      distinct: ["contaId"],
    }),
  ]);
  const comAgente = new Set(usaram.map((u) => u.contaId));
  const pagas = new Set(pagaram.map((p) => p.contaId));
  const grupo = (filtro: (id: string) => boolean) => {
    const lista = ids.filter(filtro);
    const pagasNoGrupo = lista.filter((id) => pagas.has(id)).length;
    return { contas: lista.length, pagas: pagasNoGrupo, taxa: taxa(pagasNoGrupo, lista.length) };
  };
  return { comAgente: grupo((id) => comAgente.has(id)), semAgente: grupo((id) => !comAgente.has(id)) };
}

export async function metricasPorTipo(dias = 30, agora: Date = new Date()) {
  const desde = new Date(agora.getTime() - dias * DIA_MS);
  const [perguntas, alteracoes, pulos] = await Promise.all([
    prisma.mensagemAgente.findMany({ where: { tipo: "PERGUNTA", createdAt: { gte: desde } }, select: { perguntaChave: true } }),
    prisma.alteracaoAgente.findMany({ where: { createdAt: { gte: desde } }, select: { tipoPergunta: true, status: true, corrigidaEm: true, propostaId: true } }),
    prisma.puloConfiguracao.findMany({ where: { createdAt: { gte: desde }, motivo: { in: ["PULOU", "NAO_SEI"] } }, select: { perguntaChave: true } }),
  ]);
  return Object.fromEntries(
    Object.keys(TIPOS_PERGUNTA).map((tipo) => {
      const doTipo = alteracoes.filter((a) => a.tipoPergunta === tipo);
      return [
        tipo,
        {
          feitas: perguntas.filter((p) => p.perguntaChave && tipoDaChave(p.perguntaChave) === tipo).length,
          respondidas: new Set(doTipo.filter((a) => a.status === "APLICADA").map((a) => a.propostaId)).size,
          puladas: pulos.filter((p) => tipoDaChave(p.perguntaChave) === tipo).length,
          corrigidas: new Set(doTipo.filter((a) => a.corrigidaEm).map((a) => a.propostaId)).size,
        },
      ];
    })
  );
}

export interface FiltroConversas {
  busca?: string | null;
  desde?: Date | null;
  ate?: Date | null;
  concluida?: boolean | null;
  comChamado?: boolean | null;
  pagina?: number;
}

export async function listarConversas(filtro: FiltroConversas) {
  const porPagina = 25;
  const pagina = Math.max(1, filtro.pagina ?? 1);
  const comChamado = filtro.comChamado
    ? (await prisma.chamadoSuporte.findMany({ where: { sessaoId: { not: null } }, select: { sessaoId: true } })).map((c) => c.sessaoId!)
    : null;
  const busca = filtro.busca?.trim();
  const where: Prisma.SessaoAgenteWhereInput = {
    ...(busca
      ? { OR: [{ conta: { email: { contains: busca, mode: "insensitive" } } }, { conta: { name: { contains: busca, mode: "insensitive" } } }, { autor: { email: { contains: busca, mode: "insensitive" } } }] }
      : {}),
    ...(filtro.desde || filtro.ate ? { iniciadaEm: { ...(filtro.desde ? { gte: filtro.desde } : {}), ...(filtro.ate ? { lte: filtro.ate } : {}) } } : {}),
    ...(filtro.concluida === true ? { concluidaEm: { not: null } } : filtro.concluida === false ? { concluidaEm: null } : {}),
    ...(comChamado ? { id: { in: comChamado } } : {}),
  };
  const [total, sessoes] = await Promise.all([
    prisma.sessaoAgente.count({ where }),
    prisma.sessaoAgente.findMany({
      where,
      orderBy: { ultimaAtividadeEm: "desc" },
      skip: (pagina - 1) * porPagina,
      take: porPagina,
      include: {
        conta: { select: { email: true, name: true } },
        autor: { select: { email: true, name: true, role: true } },
        _count: { select: { mensagens: true, alteracoes: true } },
      },
    }),
  ]);
  return { total, pagina, porPagina, sessoes };
}

export async function detalharConversa(sessaoId: string) {
  const sessao = await prisma.sessaoAgente.findUnique({
    where: { id: sessaoId },
    include: {
      conta: { select: { email: true, name: true } },
      autor: { select: { email: true, name: true, role: true } },
      mensagens: { orderBy: { createdAt: "asc" } },
      alteracoes: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!sessao) throw new ErroAdmin("Conversa não encontrada.", 404);
  const chamados = await prisma.chamadoSuporte.findMany({ where: { sessaoId }, orderBy: { createdAt: "asc" } });
  return { ...sessao, chamados };
}

export async function desfazerAlteracaoPeloAdmin(adminEmail: string, sessaoId: string, propostaId: string) {
  const sessao = await prisma.sessaoAgente.findUnique({ where: { id: sessaoId }, select: { contaId: true, userId: true } });
  if (!sessao) throw new ErroAdmin("Conversa não encontrada.", 404);
  const antes = await prisma.alteracaoAgente.findMany({ where: { propostaId, sessaoId }, select: { id: true, status: true, antes: true, depois: true } });
  if (antes.length === 0) throw new ErroAdmin("Alteração não encontrada.", 404);
  const contexto: ContextoAgente = { contaId: sessao.contaId, userId: sessao.userId, papel: "ADMIN" };
  const resultado = await desfazer(contexto, { propostaId, sessaoId, porAdmin: adminEmail }).catch((error: Error) => {
    throw new ErroAdmin(error.message, 409);
  });
  return {
    resultado,
    auditoria: { acao: "AGENTE_ALTERACAO_DESFEITA", alvoTipo: "ALTERACAO_AGENTE", alvoId: propostaId, antes, depois: { desfeitas: resultado.desfeitas } } satisfies RegistroAuditoria,
  };
}

export async function buscarContas(busca: string) {
  const termo = busca.trim();
  if (termo.length < 2) return [];
  return prisma.user.findMany({
    where: { contaId: null, OR: [{ email: { contains: termo, mode: "insensitive" } }, { name: { contains: termo, mode: "insensitive" } }] },
    select: { id: true, email: true, name: true },
    take: 10,
    orderBy: { createdAt: "desc" },
  });
}

const VARIAVEIS_DE_EXEMPLO: Record<string, string | number> = {
  produto: "Copo Térmico 500ml",
  sku: "COPO-500",
  n: 12,
  vendas: "vendeu 12 vezes em 30 dias",
  fornecedor: "Distribuidora Norte",
  marca: "Termix",
  titulo: "Copo Térmico Inox 500ml com Tampa",
  dias: 7,
  x: "R$ 3,10",
  c: "R$ 52,00",
  item: "COPO TERMICO 500ML",
  valor: "R$ 12,40",
};

export async function amostraDePergunta(tipo: string, contaId: string | null) {
  const definicao = tipoDaPergunta(tipo);
  if (!definicao) throw new ErroAdmin("Tipo de pergunta desconhecido.", 404);
  if (contaId) {
    const fila = await montarFila({ contaId, userId: contaId, papel: "ADMIN" }, new Date(), { incluirTodas: true });
    const pergunta = fila.perguntas.find((p) => p.tipo === tipo);
    if (pergunta) return { origem: "CONTA" as const, variaveis: pergunta.variaveis };
  }
  return { origem: "EXEMPLO" as const, variaveis: Object.fromEntries(definicao.variaveisDisponiveis.map((v) => [v, VARIAVEIS_DE_EXEMPLO[v] ?? v])) };
}

export async function testarResposta(entrada: { contaId: string; papel: UserRole; perguntaChave?: string | null; texto?: string | null }) {
  const conta = await prisma.user.findFirst({ where: { id: entrada.contaId, contaId: null }, select: { id: true, email: true } });
  if (!conta) throw new ErroAdmin("Conta não encontrada.", 404);
  const contexto: ContextoAgente = { contaId: conta.id, userId: conta.id, papel: entrada.papel };
  const [configuracao, fila] = await Promise.all([obterConfiguracaoAgente(), montarFila(contexto, new Date(), { incluirTodas: true })]);
  const apresentadas = fila.perguntas.slice(0, 15).map((p) => apresentarPergunta(p, configuracao));
  const pergunta = entrada.perguntaChave ? fila.perguntas.find((p) => p.chave === entrada.perguntaChave) ?? null : fila.perguntas[0] ?? null;
  if (!pergunta || !entrada.texto?.trim()) {
    return { percentual: fila.percentual, pendentes: fila.total, fila: apresentadas, pergunta: pergunta ? apresentarPergunta(pergunta, configuracao) : null, interpretacao: null, plano: [] };
  }
  const apresentada = apresentarPergunta(pergunta, configuracao);
  const interpretacao = await interpretarResposta({
    contexto,
    pergunta,
    textoDaPergunta: apresentada.texto,
    resposta: { tipo: "TEXTO", texto: entrada.texto },
    configuracao,
  });
  const tipo = tipoDaPergunta(pergunta.tipo)!;
  const operacoes = interpretacao.intencao === "RESPOSTA" ? tipo.paraOperacoes?.(interpretacao.campos, pergunta) ?? [] : [];
  const plano = [];
  for (const operacao of operacoes) plano.push(await planejarOperacao(conta.id, operacao));
  return { percentual: fila.percentual, pendentes: fila.total, fila: apresentadas, pergunta: apresentada, interpretacao, plano };
}

export async function listarSuporte() {
  const [chamados, duvidas, artigos] = await Promise.all([
    prisma.chamadoSuporte.findMany({
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
      include: { conta: { select: { email: true, name: true } }, autor: { select: { email: true, name: true } } },
    }),
    prisma.duvidaAjuda.findMany({ where: { status: "PENDENTE" }, orderBy: { createdAt: "desc" }, take: 100, include: { conta: { select: { email: true } } } }),
    prisma.artigoAjuda.findMany({ orderBy: [{ ativo: "desc" }, { updatedAt: "desc" }] }),
  ]);
  return { chamados, duvidas, artigos };
}

export async function responderChamadoPeloAdmin(adminEmail: string, chamadoId: string, texto: string) {
  try {
    const resultado = await responderChamado(adminEmail, chamadoId, texto);
    return { resultado, auditoria: { acao: "AGENTE_CHAMADO_RESPONDIDO", alvoTipo: "CHAMADO_SUPORTE", alvoId: chamadoId, antes: resultado.antes, depois: resultado.depois } satisfies RegistroAuditoria };
  } catch (error) {
    throw new ErroAdmin(error instanceof Error ? error.message : "Não foi possível responder.", 400);
  }
}

export async function fecharChamado(chamadoId: string) {
  const antes = await prisma.chamadoSuporte.findUnique({ where: { id: chamadoId }, select: { status: true } });
  if (!antes) throw new ErroAdmin("Chamado não encontrado.", 404);
  await prisma.chamadoSuporte.update({ where: { id: chamadoId }, data: { status: "FECHADO" } });
  return { resultado: { ok: true }, auditoria: { acao: "AGENTE_CHAMADO_FECHADO", alvoTipo: "CHAMADO_SUPORTE", alvoId: chamadoId, antes, depois: { status: "FECHADO" } } satisfies RegistroAuditoria };
}

export interface DadosArtigo {
  pergunta: string;
  resposta: string;
  tags: string[];
  tela: string | null;
  ativo: boolean;
}

function validarArtigo(dados: DadosArtigo): DadosArtigo {
  const pergunta = dados.pergunta?.trim();
  const resposta = dados.resposta?.trim();
  if (!pergunta || pergunta.length < 5 || pergunta.length > 200) throw new ErroAdmin("A pergunta precisa ter de 5 a 200 caracteres.");
  if (!resposta || resposta.length < 10 || resposta.length > 2000) throw new ErroAdmin("A resposta precisa ter de 10 a 2.000 caracteres.");
  const tela = dados.tela?.trim() || null;
  if (tela && !/^\/[a-z0-9/?=&_-]*$/i.test(tela)) throw new ErroAdmin("A tela precisa ser um caminho interno, como /integracoes.");
  return { pergunta, resposta, tela, ativo: dados.ativo !== false, tags: (dados.tags ?? []).map((t) => t.trim()).filter(Boolean).slice(0, 12) };
}

export async function criarArtigo(adminEmail: string, dados: DadosArtigo, duvidaId?: string | null) {
  const valido = validarArtigo(dados);
  const artigo = await prisma.artigoAjuda.create({ data: { ...valido, atualizadoPor: adminEmail } });
  if (duvidaId) await prisma.duvidaAjuda.updateMany({ where: { id: duvidaId }, data: { status: "VIROU_ARTIGO", artigoId: artigo.id } });
  limparCacheBaseAjuda();
  return { resultado: artigo, auditoria: { acao: "AGENTE_ARTIGO_CRIADO", alvoTipo: "ARTIGO_AJUDA", alvoId: artigo.id, depois: artigo } satisfies RegistroAuditoria };
}

export async function atualizarArtigo(adminEmail: string, id: string, dados: DadosArtigo) {
  const antes = await prisma.artigoAjuda.findUnique({ where: { id } });
  if (!antes) throw new ErroAdmin("Artigo não encontrado.", 404);
  const artigo = await prisma.artigoAjuda.update({ where: { id }, data: { ...validarArtigo(dados), atualizadoPor: adminEmail } });
  limparCacheBaseAjuda();
  return { resultado: artigo, auditoria: { acao: "AGENTE_ARTIGO_ATUALIZADO", alvoTipo: "ARTIGO_AJUDA", alvoId: id, antes, depois: artigo } satisfies RegistroAuditoria };
}

export async function ignorarDuvida(id: string) {
  const antes = await prisma.duvidaAjuda.findUnique({ where: { id }, select: { status: true, pergunta: true } });
  if (!antes) throw new ErroAdmin("Dúvida não encontrada.", 404);
  await prisma.duvidaAjuda.update({ where: { id }, data: { status: "IGNORADA" } });
  return { resultado: { ok: true }, auditoria: { acao: "AGENTE_DUVIDA_IGNORADA", alvoTipo: "DUVIDA_AJUDA", alvoId: id, antes, depois: { status: "IGNORADA" } } satisfies RegistroAuditoria };
}
