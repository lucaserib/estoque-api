import { CanalVenda, StatusVendaCanal, type EnvioFull, type EnvioFullItem } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { humanizarTexto } from "@/lib/textoHumano";
import { obterClienteMl } from "@/modules/equipeIa/clienteMl";
import { registrarEvento } from "@/modules/equipeIa/eventos";
import { chegadaDoEnvio, type PrazosDaLoja } from "./dominio/dataLimite";
import { diaComSemana, diaDe, diasEntre, inicioDoDiaSp, type Dia } from "./dominio/dias";
import { hrefDoEnvio } from "./dominio/quadro";
import { aplicarRecebimentos, recebidoPeloSaldo, somarRecebimentos, type OperacaoDeRecebimento } from "./dominio/recebimento";
import { emDias, emUnidades, semPontoDuplo, tituloDoEnvio } from "./dominio/textos";
import { fecharPropostasDoEnvio } from "./avisosDaEquipe";
import { saldoNoFullPorProduto } from "./envios";
import { aprenderPrazosDaLoja } from "./prazosDaLoja";
import { atualizarCartao, comentarDoBeto, moverCartaoPara } from "./quadro";

const STATUS_DE_VENDA: StatusVendaCanal[] = [StatusVendaCanal.PAGA, StatusVendaCanal.DEVOLVIDA_PARCIAL, StatusVendaCanal.EM_MEDIACAO];
const SITUACOES_EM_ACOMPANHAMENTO = ["AGENDADO", "A_CAMINHO", "RECEBENDO"] as const;

export function operacoesDoFullLigadas(): boolean {
  return process.env.REPOSICAO_OPERACOES_ML === "1";
}

type EnvioAcompanhado = EnvioFull & { itens: Array<EnvioFullItem & { produto: { nome: string; sku: string } }> };

export interface ResumoDoAcompanhamento {
  conferidos: number;
  recebendo: number;
  fechados: number;
  perguntas: number;
  consultasAoMl: number;
  caminho: "OPERACOES" | "SALDO";
}

async function operacoesPorConta(envios: EnvioAcompanhado[], agora: Date): Promise<{ porConta: Map<string, OperacaoDeRecebimento[]>; consultas: number }> {
  const porConta = new Map<string, OperacaoDeRecebimento[]>();
  let consultas = 0;
  if (!operacoesDoFullLigadas()) return { porConta, consultas };
  const ids = [...new Set(envios.flatMap((envio) => (envio.mercadoLivreAccountId ? [envio.mercadoLivreAccountId] : [])))];
  if (ids.length === 0) return { porConta, consultas };
  const contas = await prisma.mercadoLivreAccount.findMany({ where: { id: { in: ids }, isActive: true }, select: { id: true, mlUserId: true, recebimentosFullConferidosEm: true } });
  const hoje = diaDe(agora);
  for (const conta of contas) {
    if (conta.recebimentosFullConferidosEm && diaDe(conta.recebimentosFullConferidosEm) === hoje) continue;
    const primeiroEnvio = envios
      .filter((envio) => envio.mercadoLivreAccountId === conta.id)
      .map((envio) => inicioDoDiaSp(envio.dataDespacho ?? envio.dataAgendada ?? hoje))
      .reduce((a, b) => (a <= b ? a : b));
    const desde = conta.recebimentosFullConferidosEm ?? primeiroEnvio;
    try {
      consultas++;
      const operacoes = await obterClienteMl().listarRecebimentosDoFull(conta.id, conta.mlUserId, desde, agora);
      if (operacoes === null) continue;
      const jaConferido = conta.recebimentosFullConferidosEm?.getTime() ?? null;
      porConta.set(conta.id, jaConferido === null ? operacoes : operacoes.filter((o) => new Date(o.criadaEm).getTime() > jaConferido));
      await prisma.mercadoLivreAccount.update({ where: { id: conta.id }, data: { recebimentosFullConferidosEm: agora } });
    } catch (erro) {
      console.error("[REPOSICAO] Recebimentos do Full:", erro instanceof Error ? erro.message : erro);
    }
  }
  return { porConta, consultas };
}

async function vendidasPeloFull(contaId: string, produtoIds: string[], desde: Date): Promise<Array<{ produtoId: string; dia: Dia; quantidade: number }>> {
  if (produtoIds.length === 0) return [];
  const itens = await prisma.vendaCanalItem.findMany({
    where: {
      produtoId: { in: produtoIds },
      venda: { userId: contaId, canal: CanalVenda.MERCADO_LIVRE, logistica: "fulfillment", status: { in: STATUS_DE_VENDA }, dataVenda: { gte: desde } },
    },
    select: { produtoId: true, quantidade: true, venda: { select: { dataVenda: true } } },
  });
  return itens.map((item) => ({ produtoId: item.produtoId as string, dia: diaDe(item.venda.dataVenda), quantidade: item.quantidade }));
}

function textoDoFechamento(envio: EnvioAcompanhado, itens: Array<{ produtoId: string; quantidadePlanejada: number; quantidadeRecebida: number }>, ultimoRecebimento: Dia): string {
  const planejadas = itens.reduce((total, item) => total + item.quantidadePlanejada, 0);
  const recebidas = itens.reduce((total, item) => total + item.quantidadeRecebida, 0);
  const nomes = new Map(envio.itens.map((item) => [item.produtoId, item.produto.nome]));
  const faltas = itens.filter((item) => item.quantidadeRecebida < item.quantidadePlanejada);
  const partes = [`Chegou: o Mercado Livre recebeu ${emUnidades(recebidas)} de ${emUnidades(planejadas)}.`];
  if (faltas.length > 0) {
    const lista = faltas.slice(0, 8).map((item) => `${nomes.get(item.produtoId) ?? "Produto"}: faltaram ${emUnidades(item.quantidadePlanejada - item.quantidadeRecebida)}`);
    partes.push(`DIFERENÇA: ${lista.join("; ")}. Amanhã refaço a conta destes produtos com o saldo real.`);
  } else {
    partes.push("Nada faltou.");
  }
  if (envio.dataDespacho) partes.push(`Levou ${emDias(Math.max(0, diasEntre(envio.dataDespacho, ultimoRecebimento)))} do despacho ao último recebimento.`);
  return partes.join(" ");
}

export async function conferirRecebimentos(contaId: string, prazos: PrazosDaLoja, agora: Date): Promise<ResumoDoAcompanhamento> {
  const resumo: ResumoDoAcompanhamento = { conferidos: 0, recebendo: 0, fechados: 0, perguntas: 0, consultasAoMl: 0, caminho: operacoesDoFullLigadas() ? "OPERACOES" : "SALDO" };
  const envios: EnvioAcompanhado[] = await prisma.envioFull.findMany({
    where: { contaId, situacao: { in: [...SITUACOES_EM_ACOMPANHAMENTO] } },
    include: { itens: { include: { produto: { select: { nome: true, sku: true } } } } },
    orderBy: { createdAt: "asc" },
  });
  if (envios.length === 0) return resumo;
  const hoje = diaDe(agora);
  const produtoIds = [...new Set(envios.flatMap((envio) => envio.itens.map((item) => item.produtoId)))];
  const inicioDe = (envio: EnvioAcompanhado): Dia | null => envio.dataDespacho ?? envio.dataAgendada;
  const inicios = envios.map(inicioDe).filter((dia): dia is Dia => dia !== null);
  const maisAntigo = inicios.length > 0 ? inicios.reduce((a, b) => (a <= b ? a : b)) : hoje;
  const [saldos, vendidas, operacoes] = await Promise.all([
    saldoNoFullPorProduto(contaId, produtoIds),
    vendidasPeloFull(contaId, produtoIds, inicioDoDiaSp(maisAntigo)),
    operacoesPorConta(envios, agora),
  ]);
  resumo.consultasAoMl = operacoes.consultas;
  const jaAtribuido = new Map<string, number>();

  for (const envio of envios) {
    const inicio = inicioDe(envio);
    if (!inicio || inicio > hoje) continue;
    resumo.conferidos++;
    const daConta = envio.mercadoLivreAccountId ? operacoes.porConta.get(envio.mercadoLivreAccountId) : undefined;
    const recebido = new Map<string, number>();
    for (const item of envio.itens) {
      if (daConta) {
        recebido.set(item.produtoId, item.quantidadeRecebida + somarRecebimentos(daConta, item.inventoryId, inicio, null));
        continue;
      }
      const vendidasDesde = vendidas.filter((v) => v.produtoId === item.produtoId && v.dia >= inicio).reduce((total, v) => total + v.quantidade, 0);
      const peloSaldo = recebidoPeloSaldo({ saldoNoDespacho: item.saldoFullNoDespacho, saldoAgora: saldos.get(item.produtoId) ?? 0, vendidasDesdeODespacho: vendidasDesde });
      const livre = Math.max(0, peloSaldo - (jaAtribuido.get(item.produtoId) ?? 0));
      const outrosEsperam = envios.some((outro) => outro.id !== envio.id && outro.itens.some((i) => i.produtoId === item.produtoId));
      const meu = outrosEsperam ? Math.min(livre, item.quantidadePlanejada) : livre;
      jaAtribuido.set(item.produtoId, (jaAtribuido.get(item.produtoId) ?? 0) + meu);
      recebido.set(item.produtoId, meu);
    }
    const resultado = aplicarRecebimentos(
      {
        situacao: envio.situacao,
        primeiroRecebimentoDia: envio.primeiroRecebimentoEm ? diaDe(envio.primeiroRecebimentoEm) : null,
        ultimoRecebimentoDia: envio.ultimoRecebimentoEm ? diaDe(envio.ultimoRecebimentoEm) : null,
        itens: envio.itens.map((item) => ({ produtoId: item.produtoId, quantidadePlanejada: item.quantidadePlanejada, quantidadeRecebida: item.quantidadeRecebida })),
      },
      recebido,
      hoje
    );
    if (resultado.recebeuAgora) {
      for (const item of resultado.itens) {
        await prisma.envioFullItem.updateMany({ where: { envioId: envio.id, produtoId: item.produtoId }, data: { quantidadeRecebida: item.quantidadeRecebida } });
      }
    }
    if (resultado.situacao !== envio.situacao || resultado.recebeuAgora) {
      await prisma.envioFull.update({
        where: { id: envio.id },
        data: {
          situacao: resultado.situacao,
          ...(resultado.recebeuAgora ? { ultimoRecebimentoEm: agora, primeiroRecebimentoEm: envio.primeiroRecebimentoEm ?? agora } : {}),
          ...(resultado.fechou ? { fechadoEm: agora } : {}),
        },
      });
    }
    const recebidas = resultado.itens.reduce((total, item) => total + item.quantidadeRecebida, 0);
    const planejadas = resultado.itens.reduce((total, item) => total + item.quantidadePlanejada, 0);
    if (resultado.primeiroRecebimento && !resultado.fechou) {
      const texto = `O Mercado Livre começou a receber: ${emUnidades(recebidas)} de ${emUnidades(planejadas)} até agora.`;
      await prisma.envioFullEvento.create({ data: { envioId: envio.id, tipo: "RECEBENDO", texto: semPontoDuplo(texto), createdAt: agora } });
      if (envio.tarefaId) {
        await moverCartaoPara(contaId, envio.tarefaId, "A_CAMINHO");
        await comentarDoBeto(envio.tarefaId, texto, { agora });
      }
      resumo.recebendo++;
    }
    if (resultado.fechou) {
      const ultimoRecebimento = resultado.recebeuAgora || !envio.ultimoRecebimentoEm ? hoje : diaDe(envio.ultimoRecebimentoEm);
      const texto = textoDoFechamento(envio, resultado.itens, ultimoRecebimento);
      await prisma.envioFullEvento.create({ data: { envioId: envio.id, tipo: "CHEGOU", texto: semPontoDuplo(humanizarTexto(texto)).slice(0, 500), createdAt: agora } });
      await fecharPropostasDoEnvio(contaId, envio.id, agora);
      if (envio.tarefaId) {
        await atualizarCartao(envio.tarefaId, {
          titulo: tituloDoEnvio({ situacao: "DISPONIVEL", agendarAte: envio.agendarAte, recebidoEm: ultimoRecebimento, produtos: envio.itens.length, unidades: planejadas }),
        });
        await comentarDoBeto(envio.tarefaId, texto, { agora });
        await moverCartaoPara(contaId, envio.tarefaId, "CHEGOU");
      }
      await registrarEvento({
        contaId,
        agente: "beto",
        tipo: "RESUMO",
        texto: semPontoDuplo(`viu o envio ${envio.numero} chegar ao Full: ${emUnidades(recebidas)} de ${emUnidades(planejadas)}${resultado.faltou > 0 ? `, faltaram ${emUnidades(resultado.faltou)}` : ""}.`),
        dados: { href: hrefDoEnvio(envio.id) },
      }).catch(() => undefined);
      await aprenderPrazosDaLoja(contaId);
      resumo.fechados++;
      continue;
    }
    const semNoticia = envio.situacao === "AGENDADO" && !resultado.recebeuAgora && !envio.dataDespacho && envio.dataAgendada !== null && envio.dataAgendada < hoje && !envio.perguntouDespachoEm;
    if (semNoticia && envio.tarefaId) {
      const chegada = chegadaDoEnvio(prazos, envio);
      const texto = `O dia agendado (${diaComSemana(envio.dataAgendada as Dia, "longa")}) passou e ninguém marcou o despacho. A carga saiu? Se saiu, marque "Despachei" com o dia${chegada ? `, que eu acompanho a chegada até ${diaComSemana(chegada)}` : ""}. Se não saiu, marque a nova data.`;
      await comentarDoBeto(envio.tarefaId, texto, { agora });
      await prisma.envioFull.update({ where: { id: envio.id }, data: { perguntouDespachoEm: agora } });
      await prisma.envioFullEvento.create({ data: { envioId: envio.id, tipo: "PERGUNTOU_DESPACHO", texto: semPontoDuplo(humanizarTexto(texto)).slice(0, 500), createdAt: agora } });
      resumo.perguntas++;
    }
  }
  return resumo;
}
