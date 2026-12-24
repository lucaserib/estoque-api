import { Prisma, type EnvioFull, type EnvioFullItem, type SituacaoEnvioFull } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { humanizarTexto } from "@/lib/textoHumano";
import { proximoNumero } from "@/modules/operacao/contexto";
import { ErroOperacao, naoEncontrada, regraOperacao } from "@/modules/operacao/erros";
import { calcularReposicaoConta, type SugestaoReposicao } from "@/services/reposicaoService";
import { avisarAgendamentoTardio, fecharPropostasDoEnvio } from "./avisosDaEquipe";
import { chegadaDoEnvio, conferirChegadaNoFull, PRAZOS_PADRAO, type ModoEnvio, type PrazosDaLoja } from "./dominio/dataLimite";
import { diaComSemana, diaCurto, diaDe, diasEntre, ehDia, somarDias, type Dia } from "./dominio/dias";
import { planejarEnvios, prioridadeDoLimite, type CandidatoAEnvio, type PlanoDeEnvio } from "./dominio/plano";
import { mesmosPrazos, prazosEfetivos } from "./dominio/prazosDaLoja";
import { chaveDoEnvio, hrefDoEnvio, type PapelNoQuadro } from "./dominio/quadro";
import {
  comentarioDeMudancaDePrazo,
  descricaoDoEnvio,
  emDias,
  emProdutos,
  emUnidades,
  fraseDoAtraso,
  linhaDoItem,
  motivoDaMudanca,
  ROTULO_DA_SITUACAO_DO_ENVIO,
  semPontoDuplo,
  tituloDoEnvio,
  type RetratoDoItem,
} from "./dominio/textos";
import { arquivarCartao, atualizarCartao, comentarDoBeto, criarCartao, moverCartaoPara, sincronizarChecklist } from "./quadro";

export const DIAS_DE_SILENCIO_APOS_CANCELAR = 3;
const SITUACOES_ABERTAS: SituacaoEnvioFull[] = ["A_AGENDAR", "AGENDADO", "A_CAMINHO", "RECEBENDO"];

export interface RetratoDoEnvio {
  prazos: PrazosDaLoja;
  itens: Record<string, RetratoDoItem>;
}

export interface AlertaDoEnvio {
  chegada: Dia;
  diasSemEstoque: number;
  unidadesPerdidas: number;
  valorPerdidoCentavos: number | null;
  itens: Array<{ produtoId: string; nome: string; ruptura: Dia; diasSemEstoque: number; unidadesPerdidas: number }>;
}

export interface AutorDaAcao {
  id: string;
  nome: string;
}

export interface OpcoesDaAcao {
  agora?: Date;
  moverCartao?: boolean;
}

type EnvioComItens = EnvioFull & { itens: EnvioFullItem[] };

function lerRetrato(valor: Prisma.JsonValue | null): RetratoDoEnvio {
  const bruto = valor !== null && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : {};
  const prazos = bruto.prazos !== null && typeof bruto.prazos === "object" ? (bruto.prazos as PrazosDaLoja) : PRAZOS_PADRAO;
  const itens = bruto.itens !== null && typeof bruto.itens === "object" ? (bruto.itens as Record<string, RetratoDoItem>) : {};
  return { prazos, itens };
}

export function lerAlerta(valor: Prisma.JsonValue | null): AlertaDoEnvio | null {
  if (valor === null || typeof valor !== "object" || Array.isArray(valor)) return null;
  const bruto = valor as Record<string, unknown>;
  return typeof bruto.chegada === "string" && Array.isArray(bruto.itens) ? (bruto as unknown as AlertaDoEnvio) : null;
}

export function candidatosAEnvio(sugestoes: SugestaoReposicao[]): CandidatoAEnvio[] {
  return sugestoes.flatMap((s) => {
    const envio = s.prazo?.envio;
    if (!envio || envio.quantidade <= 0 || !s.contaMlId) return [];
    return [
      {
        produtoId: s.produtoId,
        nome: s.nome,
        sku: s.sku,
        contaMlId: s.contaMlId,
        inventoryId: s.inventoryIds?.[0] ?? null,
        quantidade: envio.quantidade,
        ruptura: envio.ruptura,
        disponivelAte: envio.disponivelAte,
        despacharAte: envio.despacharAte,
        agendarAte: envio.agendarAte,
        situacao: envio.situacao,
        confianca: envio.confianca,
        vendaDia: s.vendaDiaFull ?? 0,
        saldoFull: s.estoqueFullDisponivel + s.estoqueFullEmTransito,
      },
    ];
  });
}

async function registrarHistorico(envioId: string, tipo: string, texto: string, autorId: string | null = null, agora: Date = new Date()): Promise<void> {
  await prisma.envioFullEvento.create({ data: { envioId, tipo, texto: semPontoDuplo(humanizarTexto(texto)).slice(0, 500), autorId, createdAt: agora } });
}

async function nomesDasContasMl(contaId: string): Promise<Map<string, string>> {
  const contas = await prisma.mercadoLivreAccount.findMany({ where: { userId: contaId }, select: { id: true, nickname: true } });
  return new Map(contas.map((c) => [c.id, c.nickname]));
}

function retratoDoPlano(plano: PlanoDeEnvio, prazos: PrazosDaLoja): RetratoDoEnvio {
  return { prazos, itens: Object.fromEntries(plano.itens.map((item) => [item.produtoId, { vendaDia: item.vendaDia, saldoFull: item.saldoFull }])) };
}

function textosDoPlano(plano: PlanoDeEnvio, contaMl: string | null) {
  const unidades = plano.itens.reduce((total, item) => total + item.quantidade, 0);
  return {
    titulo: tituloDoEnvio({ situacao: "A_AGENDAR", agendarAte: plano.agendarAte, produtos: plano.itens.length, unidades }),
    descricao: descricaoDoEnvio({
      contaMl,
      agendarAte: plano.agendarAte,
      despacharAte: plano.despacharAte,
      disponivelAte: plano.disponivelAte,
      itens: plano.itens,
      tambemVale: plano.tambemVale,
    }),
    unidades,
  };
}

async function criarEnvio(contaId: string, plano: PlanoDeEnvio, prazos: PrazosDaLoja, contaMl: string | null, agora: Date): Promise<string> {
  const hoje = diaDe(agora);
  const envio = await prisma.$transaction(async (tx) => {
    const numero = await proximoNumero(tx, contaId, "envio-full");
    return tx.envioFull.create({
      data: {
        contaId,
        numero,
        mercadoLivreAccountId: plano.contaMlId,
        rupturaPrevista: plano.ruptura,
        agendarAte: plano.agendarAte,
        despacharAte: plano.despacharAte,
        disponivelAte: plano.disponivelAte,
        prazosUsados: retratoDoPlano(plano, prazos) as unknown as Prisma.InputJsonValue,
        itens: {
          create: plano.itens.map((item) => ({
            produtoId: item.produtoId,
            inventoryId: item.inventoryId,
            quantidadePlanejada: item.quantidade,
            rupturaPrevista: item.ruptura,
            agendarAte: item.agendarAte,
          })),
        },
      },
      select: { id: true },
    });
  });
  const textos = textosDoPlano(plano, contaMl);
  const cartao = await criarCartao(contaId, {
    chave: chaveDoEnvio(envio.id),
    titulo: textos.titulo,
    descricao: textos.descricao,
    prazo: plano.agendarAte,
    prioridade: prioridadeDoLimite(hoje, plano.agendarAte),
    checklist: plano.itens.map(linhaDoItem),
    vinculo: { tipo: "TELA", id: envio.id, rotulo: "Envio ao Full", href: hrefDoEnvio(envio.id) },
  });
  await prisma.envioFull.update({ where: { id: envio.id }, data: { tarefaId: cartao.tarefaId } });
  for (const [indice, item] of plano.itens.entries()) {
    const itemChecklistId = cartao.itens[indice]?.id;
    if (itemChecklistId) await prisma.envioFullItem.updateMany({ where: { envioId: envio.id, produtoId: item.produtoId }, data: { itemChecklistId } });
  }
  await registrarHistorico(envio.id, "CRIADO", `O Beto abriu o envio: ${emProdutos(plano.itens.length)}, ${emUnidades(textos.unidades)}. Agendar até ${diaComSemana(plano.agendarAte)}.`, null, agora);
  return envio.id;
}

async function atualizarEnvioPlanejado(contaId: string, envio: EnvioComItens, plano: PlanoDeEnvio, prazos: PrazosDaLoja, contaMl: string | null, agora: Date): Promise<{ comentou: boolean; mudou: boolean }> {
  const hoje = diaDe(agora);
  const antes = lerRetrato(envio.prazosUsados);
  const atuais = new Map(envio.itens.map((item) => [item.produtoId, item]));
  const noPlano = new Set(plano.itens.map((item) => item.produtoId));
  const removidos = envio.itens.filter((item) => !noPlano.has(item.produtoId));
  let mudou = removidos.length > 0;

  for (const item of plano.itens) {
    const atual = atuais.get(item.produtoId);
    if (!atual) {
      await prisma.envioFullItem.create({
        data: { envioId: envio.id, produtoId: item.produtoId, inventoryId: item.inventoryId, quantidadePlanejada: item.quantidade, rupturaPrevista: item.ruptura, agendarAte: item.agendarAte },
      });
      mudou = true;
    } else if (atual.quantidadePlanejada !== item.quantidade || atual.rupturaPrevista !== item.ruptura || atual.agendarAte !== item.agendarAte || atual.inventoryId !== item.inventoryId) {
      await prisma.envioFullItem.update({
        where: { id: atual.id },
        data: { quantidadePlanejada: item.quantidade, rupturaPrevista: item.ruptura, agendarAte: item.agendarAte, inventoryId: item.inventoryId },
      });
      mudou = true;
    }
  }
  if (removidos.length > 0) await prisma.envioFullItem.deleteMany({ where: { id: { in: removidos.map((item) => item.id) } } });

  const prazoMudou = envio.agendarAte !== plano.agendarAte;
  const datasMudaram = prazoMudou || envio.despacharAte !== plano.despacharAte || envio.disponivelAte !== plano.disponivelAte || envio.rupturaPrevista !== plano.ruptura;
  await prisma.envioFull.update({
    where: { id: envio.id },
    data: {
      rupturaPrevista: plano.ruptura,
      agendarAte: plano.agendarAte,
      despacharAte: plano.despacharAte,
      disponivelAte: plano.disponivelAte,
      prazosUsados: retratoDoPlano(plano, prazos) as unknown as Prisma.InputJsonValue,
    },
  });

  let comentou = false;
  if (envio.tarefaId) {
    const textos = textosDoPlano(plano, contaMl);
    const checklist = await sincronizarChecklist(
      envio.tarefaId,
      plano.itens.map((item) => ({ chave: item.produtoId, texto: linhaDoItem(item), itemChecklistId: atuais.get(item.produtoId)?.itemChecklistId ?? null })),
      removidos.flatMap((item) => (item.itemChecklistId ? [item.itemChecklistId] : []))
    );
    for (const [produtoId, itemChecklistId] of checklist) {
      if (atuais.get(produtoId)?.itemChecklistId !== itemChecklistId) await prisma.envioFullItem.updateMany({ where: { envioId: envio.id, produtoId }, data: { itemChecklistId } });
    }
    await atualizarCartao(envio.tarefaId, { titulo: textos.titulo, descricao: textos.descricao, prazo: plano.agendarAte, prioridade: prioridadeDoLimite(hoje, plano.agendarAte) });
    if (prazoMudou) {
      const guia = plano.itens.find((item) => item.confianca === "FIRME") ?? plano.itens[0];
      const prazosMudaram = !mesmosPrazos(antes.prazos, prazos);
      const motivo = motivoDaMudanca(antes.itens[guia.produtoId] ?? null, { vendaDia: guia.vendaDia, saldoFull: guia.saldoFull }, prazosMudaram, plano.agendarAte < envio.agendarAte);
      const texto = comentarioDeMudancaDePrazo(envio.agendarAte, plano.agendarAte, motivo);
      comentou = await comentarDoBeto(envio.tarefaId, texto, { agora, umPorDia: true });
      if (comentou) await registrarHistorico(envio.id, "PRAZO", texto, null, agora);
    }
  }
  return { comentou, mudou: mudou || datasMudaram };
}

async function fecharSemMotivo(contaId: string, envio: EnvioComItens, agora: Date): Promise<void> {
  const texto = "Fechei este envio: nenhum produto dele precisa mais ir ao Full agora. O estoque chegou por outro caminho ou o produto parou de vender.";
  await prisma.envioFull.update({ where: { id: envio.id }, data: { situacao: "CANCELADO", fechadoEm: agora } });
  await registrarHistorico(envio.id, "SEM_MOTIVO", texto, null, agora);
  await fecharPropostasDoEnvio(contaId, envio.id, agora);
  if (envio.tarefaId) {
    await comentarDoBeto(envio.tarefaId, texto, { agora });
    await arquivarCartao(contaId, envio.tarefaId);
  }
}

export interface ResumoDosEnvios {
  criados: number;
  atualizados: number;
  fechados: number;
  comentarios: number;
}

export async function sincronizarEnviosPlanejados(contaId: string, sugestoes: SugestaoReposicao[], prazos: PrazosDaLoja, agora: Date): Promise<ResumoDosEnvios> {
  const resumo: ResumoDosEnvios = { criados: 0, atualizados: 0, fechados: 0, comentarios: 0 };
  const noBanco = await prisma.envioFull.findMany({
    where: { contaId, situacao: "A_AGENDAR" },
    include: { itens: true, tarefa: { select: { id: true, arquivadaEm: true } } },
    orderBy: { createdAt: "asc" },
  });
  const abertos: Array<(typeof noBanco)[number]> = [];
  for (const envio of noBanco) {
    if (envio.tarefaId && envio.tarefa && !envio.tarefa.arquivadaEm) {
      abertos.push(envio);
      continue;
    }
    await prisma.envioFull.update({ where: { id: envio.id }, data: { situacao: "CANCELADO", fechadoEm: agora } });
    await registrarHistorico(envio.id, "CANCELADO_PELA_PESSOA", "O cartão deste envio foi arquivado no quadro.", null, agora);
    await fecharPropostasDoEnvio(contaId, envio.id, agora);
    resumo.fechados++;
  }

  const silenciados = new Set(
    (
      await prisma.envioFullItem.findMany({
        where: {
          envio: {
            contaId,
            situacao: "CANCELADO",
            eventos: { some: { tipo: "CANCELADO_PELA_PESSOA", createdAt: { gte: new Date(agora.getTime() - DIAS_DE_SILENCIO_APOS_CANCELAR * 86_400_000) } } },
          },
        },
        select: { produtoId: true },
      })
    ).map((item) => item.produtoId)
  );
  const aCaminho = await prisma.envioFullItem.findMany({ where: { envio: { contaId, situacao: { in: ["AGENDADO", "A_CAMINHO", "RECEBENDO"] } } }, select: { produtoId: true } });
  for (const item of aCaminho) silenciados.add(item.produtoId);
  const candidatos = candidatosAEnvio(sugestoes).filter((c) => !silenciados.has(c.produtoId));
  const { planos, semMotivo } = planejarEnvios(
    candidatos,
    abertos.map((envio) => ({ id: envio.id, contaMlId: envio.mercadoLivreAccountId, produtoIds: envio.itens.map((item) => item.produtoId) }))
  );
  const contasMl = await nomesDasContasMl(contaId);
  const porId = new Map(abertos.map((envio) => [envio.id, envio]));

  for (const id of semMotivo) {
    const envio = porId.get(id);
    if (!envio) continue;
    await fecharSemMotivo(contaId, envio, agora);
    resumo.fechados++;
  }
  for (const plano of planos) {
    const contaMl = contasMl.get(plano.contaMlId) ?? null;
    const existente = plano.envioId ? porId.get(plano.envioId) : undefined;
    if (!existente) {
      await criarEnvio(contaId, plano, prazos, contaMl, agora);
      resumo.criados++;
      continue;
    }
    const resultado = await atualizarEnvioPlanejado(contaId, existente, plano, prazos, contaMl, agora);
    if (resultado.mudou) resumo.atualizados++;
    if (resultado.comentou) resumo.comentarios++;
  }
  return resumo;
}

export async function saldoNoFullPorProduto(contaId: string, produtoIds: string[]): Promise<Map<string, number>> {
  if (produtoIds.length === 0) return new Map();
  const anuncios = await prisma.produtoMercadoLivre.findMany({
    where: { produtoId: { in: produtoIds }, mercadoLivreAccount: { userId: contaId }, mlLogisticType: "fulfillment", mlStatus: "active" },
    orderBy: { mlItemId: "asc" },
    select: { produtoId: true, mlItemId: true, mlInventoryId: true, mlFullDisponivel: true, mlFullIndisponivel: true },
  });
  const vistos = new Set<string>();
  const saldo = new Map<string, number>();
  for (const anuncio of anuncios) {
    const chave = `${anuncio.produtoId}:${anuncio.mlInventoryId ?? anuncio.mlItemId}`;
    if (vistos.has(chave) || !anuncio.produtoId) continue;
    vistos.add(chave);
    saldo.set(anuncio.produtoId, (saldo.get(anuncio.produtoId) ?? 0) + (anuncio.mlFullDisponivel ?? 0) + (anuncio.mlFullIndisponivel ?? 0));
  }
  return saldo;
}

async function envioDaConta(contaId: string, envioId: string) {
  const envio = await prisma.envioFull.findFirst({ where: { id: envioId, contaId }, include: { itens: { include: { produto: { select: { nome: true, sku: true } } } } } });
  if (!envio) throw naoEncontrada("Envio");
  return envio;
}

async function prazosDaConta(contaId: string): Promise<PrazosDaLoja> {
  return prazosEfetivos(await prisma.configuracaoGeral.findUnique({ where: { userId: contaId } }));
}

function exigirDia(valor: unknown, mensagem: string, codigo: string): Dia {
  if (!ehDia(valor)) throw new ErroOperacao(422, codigo, mensagem);
  return valor;
}

function exigirJanela(dia: Dia, hoje: Dia, antes: number, depois: number, mensagem: string): void {
  const distancia = diasEntre(hoje, dia);
  if (distancia < -antes || distancia > depois) throw regraOperacao(mensagem);
}

function unidadesDoEnvio(envio: { itens: Array<{ quantidadePlanejada: number }> }): number {
  return envio.itens.reduce((total, item) => total + item.quantidadePlanejada, 0);
}

async function guardarSaldoNoDespacho(contaId: string, envio: { id: string; itens: Array<{ id: string; produtoId: string }> }): Promise<void> {
  const saldos = await saldoNoFullPorProduto(contaId, envio.itens.map((item) => item.produtoId));
  for (const item of envio.itens) {
    await prisma.envioFullItem.update({ where: { id: item.id }, data: { saldoFullNoDespacho: saldos.get(item.produtoId) ?? 0 } });
  }
}

export async function conferirAgendamento(contaId: string, envioId: string, agora: Date, sugestoes?: SugestaoReposicao[]): Promise<AlertaDoEnvio | null> {
  const envio = await envioDaConta(contaId, envioId);
  const prazos = await prazosDaConta(contaId);
  const chegada = chegadaDoEnvio(prazos, envio);
  if (!chegada || !["AGENDADO", "A_CAMINHO"].includes(envio.situacao)) return null;
  const hoje = diaDe(agora);
  const lista = sugestoes ?? (await calcularReposicaoConta(contaId, agora)).sugestoes;
  const porProduto = new Map(lista.map((s) => [s.produtoId, s]));
  const itens: AlertaDoEnvio["itens"] = [];
  let valor: number | null = 0;
  for (const item of envio.itens) {
    const entrada = porProduto.get(item.produtoId)?.entradaDoPrazo;
    if (!entrada || !entrada.temFull) continue;
    const atraso = conferirChegadaNoFull(entrada, hoje, chegada);
    if (!atraso || atraso.diasSemEstoque <= 0) continue;
    itens.push({ produtoId: item.produtoId, nome: item.produto.nome, ruptura: atraso.ruptura, diasSemEstoque: atraso.diasSemEstoque, unidadesPerdidas: atraso.unidadesPerdidas });
    valor = valor === null || atraso.valorPerdidoCentavos === null ? null : valor + atraso.valorPerdidoCentavos;
  }
  const anterior = lerAlerta(envio.alerta);
  if (itens.length === 0) {
    if (anterior) await prisma.envioFull.update({ where: { id: envio.id }, data: { alerta: Prisma.DbNull } });
    return null;
  }
  const alerta: AlertaDoEnvio = {
    chegada,
    diasSemEstoque: Math.max(...itens.map((i) => i.diasSemEstoque)),
    unidadesPerdidas: itens.reduce((total, i) => total + i.unidadesPerdidas, 0),
    valorPerdidoCentavos: valor,
    itens,
  };
  await prisma.envioFull.update({ where: { id: envio.id }, data: { alerta: alerta as unknown as Prisma.InputJsonValue } });
  const jaAvisado = anterior !== null && anterior.chegada === alerta.chegada && anterior.itens.length === alerta.itens.length;
  if (!jaAvisado) {
    const texto = textoDoAlerta(alerta);
    await registrarHistorico(envio.id, "CHEGA_TARDE", texto, null, agora);
    if (envio.tarefaId) await comentarDoBeto(envio.tarefaId, texto, { agora });
    await avisarAgendamentoTardio(contaId, { envioId: envio.id, numero: envio.numero, chegada, produtoIds: itens.map((i) => i.produtoId), diasSemEstoque: alerta.diasSemEstoque, texto }, agora);
  }
  return alerta;
}


export function textoDoAlerta(alerta: AlertaDoEnvio): string {
  const quem = alerta.itens.length === 1 ? alerta.itens[0].nome : emProdutos(alerta.itens.length);
  const primeira = alerta.itens.map((i) => i.ruptura).reduce((a, b) => (a <= b ? a : b));
  return [
    `A carga fica disponível em ${diaComSemana(alerta.chegada, "longa")}, depois que ${quem} ${alerta.itens.length === 1 ? "zera" : "zeram"} no Full (a partir de ${diaComSemana(primeira)}).`,
    fraseDoAtraso(alerta),
    "Dá para antecipar a data, mandar uma parte antes ou segurar o anúncio pago destes produtos até a carga chegar.",
  ].join(" ");
}

async function atualizarCartaoDoEnvio(contaId: string, envioId: string, papel: PapelNoQuadro | null, moverCartao: boolean): Promise<void> {
  const envio = await envioDaConta(contaId, envioId);
  if (!envio.tarefaId) return;
  const prazos = await prazosDaConta(contaId);
  const chegada = chegadaDoEnvio(prazos, envio);
  const titulo = tituloDoEnvio({
    situacao: envio.situacao,
    agendarAte: envio.agendarAte,
    dataAgendada: envio.dataAgendada,
    dataDespacho: envio.dataDespacho,
    chegadaPrevista: chegada,
    recebidoEm: envio.ultimoRecebimentoEm ? diaDe(envio.ultimoRecebimentoEm) : envio.fechadoEm ? diaDe(envio.fechadoEm) : null,
    produtos: envio.itens.length,
    unidades: unidadesDoEnvio(envio),
  });
  const prazo = envio.situacao === "AGENDADO" ? envio.dataAgendada : envio.situacao === "A_CAMINHO" || envio.situacao === "RECEBENDO" ? chegada : envio.situacao === "A_AGENDAR" ? envio.agendarAte : null;
  await atualizarCartao(envio.tarefaId, { titulo, ...(prazo ? { prazo, prioridade: envio.situacao === "A_AGENDAR" ? prioridadeDoLimite(diaDe(new Date()), prazo) : "MEDIA" } : {}) });
  if (papel && moverCartao) await moverCartaoPara(contaId, envio.tarefaId, papel);
}

export async function agendarEnvio(
  contaId: string,
  envioId: string,
  dados: { dataAgendada: unknown; numeroEnvioMl?: string | null },
  autor: AutorDaAcao,
  opcoes: OpcoesDaAcao = {}
): Promise<AlertaDoEnvio | null> {
  const agora = opcoes.agora ?? new Date();
  const hoje = diaDe(agora);
  const dataAgendada = exigirDia(dados.dataAgendada, "Informe para que dia ficou agendado.", "ENVIO_PRECISA_DATA");
  exigirJanela(dataAgendada, hoje, 60, 180, "A data agendada precisa estar entre 60 dias atrás e 180 dias à frente.");
  const envio = await envioDaConta(contaId, envioId);
  if (!["A_AGENDAR", "AGENDADO"].includes(envio.situacao)) throw regraOperacao("Este envio já saiu ou foi fechado. Não dá para agendar de novo.");
  const numeroEnvioMl = dados.numeroEnvioMl?.trim().slice(0, 40) || null;
  await prisma.envioFull.update({
    where: { id: envio.id },
    data: { situacao: "AGENDADO", dataAgendada, marcadoEm: agora, perguntouDespachoEm: null, ...(dados.numeroEnvioMl !== undefined ? { numeroEnvioMl } : {}) },
  });
  await guardarSaldoNoDespacho(contaId, envio);
  await registrarHistorico(envio.id, "AGENDADO", `${autor.nome} marcou o envio para ${diaComSemana(dataAgendada, "longa")}${numeroEnvioMl ? `, envio ${numeroEnvioMl} no Mercado Livre` : ""}.`, autor.id, agora);
  await atualizarCartaoDoEnvio(contaId, envio.id, "MARCADO", opcoes.moverCartao !== false);
  await fecharPropostasDoEnvio(contaId, envio.id, agora);
  return conferirAgendamento(contaId, envio.id, agora);
}

export async function despacharEnvio(contaId: string, envioId: string, dados: { dataDespacho: unknown }, autor: AutorDaAcao, opcoes: OpcoesDaAcao = {}): Promise<AlertaDoEnvio | null> {
  const agora = opcoes.agora ?? new Date();
  const hoje = diaDe(agora);
  const dataDespacho = exigirDia(dados.dataDespacho, "Informe o dia em que a carga saiu.", "ENVIO_PRECISA_DATA");
  exigirJanela(dataDespacho, hoje, 60, 1, "O dia do despacho não pode estar no futuro nem ter mais de 60 dias.");
  const envio = await envioDaConta(contaId, envioId);
  if (!["A_AGENDAR", "AGENDADO", "A_CAMINHO"].includes(envio.situacao)) throw regraOperacao("Este envio já está sendo recebido ou foi fechado.");
  await prisma.envioFull.update({ where: { id: envio.id }, data: { situacao: "A_CAMINHO", dataDespacho, marcadoEm: envio.marcadoEm ?? agora } });
  if (envio.situacao !== "A_CAMINHO") await guardarSaldoNoDespacho(contaId, envio);
  await registrarHistorico(envio.id, "DESPACHADO", `${autor.nome} marcou que a carga saiu em ${diaComSemana(dataDespacho, "longa")}.`, autor.id, agora);
  await atualizarCartaoDoEnvio(contaId, envio.id, "A_CAMINHO", opcoes.moverCartao !== false);
  await fecharPropostasDoEnvio(contaId, envio.id, agora);
  return conferirAgendamento(contaId, envio.id, agora);
}

export async function cancelarEnvio(contaId: string, envioId: string, autor: AutorDaAcao, opcoes: OpcoesDaAcao = {}): Promise<void> {
  const agora = opcoes.agora ?? new Date();
  const envio = await envioDaConta(contaId, envioId);
  if (!SITUACOES_ABERTAS.includes(envio.situacao)) return;
  await prisma.envioFull.update({ where: { id: envio.id }, data: { situacao: "CANCELADO", fechadoEm: agora } });
  await registrarHistorico(envio.id, "CANCELADO_PELA_PESSOA", `${autor.nome} cancelou o envio.`, autor.id, agora);
  await fecharPropostasDoEnvio(contaId, envio.id, agora);
  if (envio.tarefaId && opcoes.moverCartao !== false) {
    await comentarDoBeto(envio.tarefaId, `Envio cancelado por ${autor.nome}. Se os produtos continuarem precisando ir ao Full, abro outro cartão daqui a ${emDias(DIAS_DE_SILENCIO_APOS_CANCELAR)}.`, { agora });
    await arquivarCartao(contaId, envio.tarefaId);
  }
}

export async function reabrirEnvio(contaId: string, envioId: string, autor: AutorDaAcao, opcoes: OpcoesDaAcao = {}): Promise<void> {
  const agora = opcoes.agora ?? new Date();
  const envio = await envioDaConta(contaId, envioId);
  if (!["AGENDADO", "A_CAMINHO"].includes(envio.situacao)) {
    if (envio.situacao === "A_AGENDAR") return;
    throw regraOperacao("Este envio já está sendo recebido ou foi fechado. Não dá para voltar para a fila.");
  }
  await prisma.envioFull.update({
    where: { id: envio.id },
    data: { situacao: "A_AGENDAR", dataAgendada: null, dataDespacho: null, marcadoEm: null, perguntouDespachoEm: null, alerta: Prisma.DbNull },
  });
  await registrarHistorico(envio.id, "REABERTO", `${autor.nome} voltou o envio para a fila de agendamento.`, autor.id, agora);
  await atualizarCartaoDoEnvio(contaId, envio.id, "PARA_FAZER", opcoes.moverCartao !== false);
}

export async function receberEnvioNaMao(contaId: string, envioId: string, autor: AutorDaAcao, opcoes: OpcoesDaAcao = {}): Promise<void> {
  const agora = opcoes.agora ?? new Date();
  const envio = await envioDaConta(contaId, envioId);
  if (!SITUACOES_ABERTAS.includes(envio.situacao)) return;
  await prisma.envioFull.update({
    where: { id: envio.id },
    data: { situacao: "DISPONIVEL", fechadoEm: agora, primeiroRecebimentoEm: envio.primeiroRecebimentoEm ?? agora, ultimoRecebimentoEm: envio.ultimoRecebimentoEm ?? agora },
  });
  await registrarHistorico(envio.id, "CHEGOU", `${autor.nome} marcou que a carga chegou.`, autor.id, agora);
  await fecharPropostasDoEnvio(contaId, envio.id, agora);
  await atualizarCartaoDoEnvio(contaId, envio.id, "CHEGOU", opcoes.moverCartao !== false);
}

export async function envioDoCartao(contaId: string, tarefaId: string): Promise<{ id: string; situacao: SituacaoEnvioFull } | null> {
  return prisma.envioFull.findFirst({ where: { contaId, tarefaId }, select: { id: true, situacao: true } });
}

export interface DadosDoMovimento {
  dataAgendada?: string | null;
  numeroEnvioMl?: string | null;
  dataDespacho?: string | null;
}

export function validarMovimentoDoEnvio(situacao: SituacaoEnvioFull, destino: PapelNoQuadro | null, dados: DadosDoMovimento | undefined): "AGENDAR" | "DESPACHAR" | "REABRIR" | "RECEBER" | null {
  if (!destino) return null;
  if (destino === "PARA_FAZER") {
    if (situacao === "A_AGENDAR") return null;
    if (situacao === "AGENDADO" || situacao === "A_CAMINHO") return "REABRIR";
    throw regraOperacao("Este envio já está sendo recebido ou foi fechado. Não dá para voltar para a fila.");
  }
  if (destino === "MARCADO") {
    if (situacao === "AGENDADO" && !dados?.dataAgendada) return null;
    if (situacao !== "A_AGENDAR" && situacao !== "AGENDADO") throw regraOperacao("Este envio já saiu ou foi fechado. Não dá para agendar de novo.");
    exigirDia(dados?.dataAgendada, "Informe para que dia ficou agendado.", "ENVIO_PRECISA_DATA");
    return "AGENDAR";
  }
  if (destino === "A_CAMINHO") {
    if ((situacao === "A_CAMINHO" || situacao === "RECEBENDO") && !dados?.dataDespacho) return null;
    if (!["A_AGENDAR", "AGENDADO", "A_CAMINHO"].includes(situacao)) throw regraOperacao("Este envio já está sendo recebido ou foi fechado.");
    exigirDia(dados?.dataDespacho, "Informe o dia em que a carga saiu.", "ENVIO_PRECISA_DATA");
    return "DESPACHAR";
  }
  return SITUACOES_ABERTAS.includes(situacao) ? "RECEBER" : null;
}

export async function aplicarMovimentoDoEnvio(
  contaId: string,
  envioId: string,
  acao: "AGENDAR" | "DESPACHAR" | "REABRIR" | "RECEBER",
  dados: DadosDoMovimento | undefined,
  autor: AutorDaAcao,
  agora: Date = new Date()
): Promise<AlertaDoEnvio | null> {
  const opcoes = { agora, moverCartao: false };
  if (acao === "AGENDAR") return agendarEnvio(contaId, envioId, { dataAgendada: dados?.dataAgendada, numeroEnvioMl: dados?.numeroEnvioMl }, autor, opcoes);
  if (acao === "DESPACHAR") return despacharEnvio(contaId, envioId, { dataDespacho: dados?.dataDespacho }, autor, opcoes);
  if (acao === "REABRIR") await reabrirEnvio(contaId, envioId, autor, opcoes);
  else await receberEnvioNaMao(contaId, envioId, autor, opcoes);
  return null;
}

export interface EnvioDetalhado {
  id: string;
  numero: number;
  situacao: SituacaoEnvioFull;
  rotuloDaSituacao: string;
  contaMl: string | null;
  modoEnvio: ModoEnvio;
  rupturaPrevista: Dia | null;
  agendarAte: Dia;
  despacharAte: Dia;
  disponivelAte: Dia;
  dataAgendada: Dia | null;
  dataDespacho: Dia | null;
  chegadaPrevista: Dia | null;
  primeiroRecebimentoEm: string | null;
  ultimoRecebimentoEm: string | null;
  fechadoEm: string | null;
  numeroEnvioMl: string | null;
  alerta: AlertaDoEnvio | null;
  textoDoAlerta: string | null;
  itens: Array<{ produtoId: string; nome: string; sku: string; planejada: number; recebida: number; ruptura: Dia | null }>;
  totais: { produtos: number; planejadas: number; recebidas: number };
  historico: Array<{ id: string; tipo: string; texto: string; em: string }>;
  tarefa: { id: string; numero: number; quadroId: string } | null;
  acoes: { agendar: boolean; despachar: boolean; cancelar: boolean; reabrir: boolean };
  hoje: Dia;
}

export async function detalharEnvio(contaId: string, envioId: string, agora: Date = new Date()): Promise<EnvioDetalhado> {
  const envio = await prisma.envioFull.findFirst({
    where: { id: envioId, contaId },
    include: {
      itens: { include: { produto: { select: { nome: true, sku: true } } }, orderBy: { createdAt: "asc" } },
      eventos: { orderBy: { createdAt: "desc" }, take: 60 },
      contaMl: { select: { nickname: true } },
      tarefa: { select: { id: true, numero: true, quadroId: true } },
    },
  });
  if (!envio) throw naoEncontrada("Envio");
  const prazos = await prazosDaConta(contaId);
  const alerta = lerAlerta(envio.alerta);
  const aberto = SITUACOES_ABERTAS.includes(envio.situacao);
  return {
    id: envio.id,
    numero: envio.numero,
    situacao: envio.situacao,
    rotuloDaSituacao: ROTULO_DA_SITUACAO_DO_ENVIO[envio.situacao],
    contaMl: envio.contaMl?.nickname ?? null,
    modoEnvio: prazos.modoEnvio,
    rupturaPrevista: envio.rupturaPrevista,
    agendarAte: envio.agendarAte,
    despacharAte: envio.despacharAte,
    disponivelAte: envio.disponivelAte,
    dataAgendada: envio.dataAgendada,
    dataDespacho: envio.dataDespacho,
    chegadaPrevista: chegadaDoEnvio(prazos, envio),
    primeiroRecebimentoEm: envio.primeiroRecebimentoEm?.toISOString() ?? null,
    ultimoRecebimentoEm: envio.ultimoRecebimentoEm?.toISOString() ?? null,
    fechadoEm: envio.fechadoEm?.toISOString() ?? null,
    numeroEnvioMl: envio.numeroEnvioMl,
    alerta,
    textoDoAlerta: alerta ? textoDoAlerta(alerta) : null,
    itens: envio.itens.map((item) => ({
      produtoId: item.produtoId,
      nome: item.produto.nome,
      sku: item.produto.sku,
      planejada: item.quantidadePlanejada,
      recebida: item.quantidadeRecebida,
      ruptura: item.rupturaPrevista,
    })),
    totais: {
      produtos: envio.itens.length,
      planejadas: unidadesDoEnvio(envio),
      recebidas: envio.itens.reduce((total, item) => total + item.quantidadeRecebida, 0),
    },
    historico: envio.eventos.map((evento) => ({ id: evento.id, tipo: evento.tipo, texto: evento.texto, em: evento.createdAt.toISOString() })),
    tarefa: envio.tarefa,
    acoes: {
      agendar: envio.situacao === "A_AGENDAR" || envio.situacao === "AGENDADO",
      despachar: envio.situacao === "A_AGENDAR" || envio.situacao === "AGENDADO",
      cancelar: aberto,
      reabrir: envio.situacao === "AGENDADO" || envio.situacao === "A_CAMINHO",
    },
    hoje: diaDe(agora),
  };
}

export interface PrazoAberto {
  tipo: "ENVIO" | "COMPRA";
  id: string;
  titulo: string;
  limite: Dia;
  dias: number;
  href: string;
  tarefaId: string | null;
}

export async function prazosAbertos(contaId: string, agora: Date = new Date(), dentroDeDias = 7): Promise<PrazoAberto[]> {
  const hoje = diaDe(agora);
  const ate = somarDias(hoje, dentroDeDias);
  const [envios, compras] = await Promise.all([
    prisma.envioFull.findMany({
      where: { contaId, situacao: "A_AGENDAR", agendarAte: { lte: ate } },
      select: { id: true, agendarAte: true, tarefaId: true, itens: { select: { quantidadePlanejada: true } } },
    }),
    prisma.compraPlanejada.findMany({
      where: { contaId, situacao: "A_COMPRAR", comprarAte: { lte: ate } },
      select: { id: true, comprarAte: true, tarefaId: true, fornecedor: { select: { nome: true } }, tarefa: { select: { quadroId: true } } },
    }),
  ]);
  const lista: PrazoAberto[] = [
    ...envios.map((envio) => ({
      tipo: "ENVIO" as const,
      id: envio.id,
      titulo: `Agendar envio ao Full até ${diaCurto(envio.agendarAte)}: ${emProdutos(envio.itens.length)}, ${emUnidades(unidadesDoEnvio(envio))}`,
      limite: envio.agendarAte,
      dias: diasEntre(hoje, envio.agendarAte),
      href: hrefDoEnvio(envio.id),
      tarefaId: envio.tarefaId,
    })),
    ...compras.map((compra) => ({
      tipo: "COMPRA" as const,
      id: compra.id,
      titulo: `Comprar até ${diaCurto(compra.comprarAte)} de ${compra.fornecedor.nome}`,
      limite: compra.comprarAte,
      dias: diasEntre(hoje, compra.comprarAte),
      href: compra.tarefa ? `/operacao/quadros/${compra.tarefa.quadroId}` : "/reposicao",
      tarefaId: compra.tarefaId,
    })),
  ];
  return lista.sort((a, b) => a.limite.localeCompare(b.limite));
}

export interface EnvioAbertoDoProduto {
  id: string;
  numero: number;
  situacao: SituacaoEnvioFull;
}

export async function enviosAbertosPorProduto(contaId: string): Promise<Map<string, EnvioAbertoDoProduto>> {
  const itens = await prisma.envioFullItem.findMany({
    where: { envio: { contaId, situacao: { in: SITUACOES_ABERTAS } } },
    orderBy: { createdAt: "desc" },
    select: { produtoId: true, envio: { select: { id: true, situacao: true, numero: true } } },
  });
  return new Map(itens.map((item) => [item.produtoId, item.envio]));
}
