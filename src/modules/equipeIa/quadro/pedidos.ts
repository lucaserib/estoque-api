import { Prisma, type PedidoEntreAgentes, type StatusPedidoEntreAgentes, type UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { podeEditar, SemPermissaoError } from "@/lib/permissoes";
import { AGENTES, ehAgente } from "../agentes";
import { implementacaoDe } from "../agentes/registro";
import { agentesDaLoja } from "../configuracao";
import { registrarEvento } from "../eventos";
import { enfileirar } from "../fila";
import { avisarAprovadores } from "../propostas";
import { registrarPasso } from "../rastro";
import { atualizarResumoDoDia } from "../resumoDiario";
import { ehTipoPedido, PROFUNDIDADE_MAXIMA, ROTAS_DE_PEDIDO, VALIDADE_SINAL_MS, type PedidoRecebido } from "./catalogo";

export interface EntradaPedido {
  contaId: string;
  de: string;
  para: string;
  tipo: string;
  dados: unknown;
  motivo: string;
  profundidade: number;
  chave: string;
}

export interface ResultadoPedido {
  status: "ACEITO" | "PARA_PESSOA" | "RECUSADO";
  pedidoId: string | null;
}

const RECUSADO: ResultadoPedido = { status: "RECUSADO", pedidoId: null };

function resultadoDe(pedido: Pick<PedidoEntreAgentes, "id" | "status">): ResultadoPedido {
  const status: Record<StatusPedidoEntreAgentes, ResultadoPedido["status"]> = {
    ABERTO: "ACEITO",
    ACEITO: "ACEITO",
    RESOLVIDO: "ACEITO",
    PARA_PESSOA: "PARA_PESSOA",
    RECUSADO: "RECUSADO",
  };
  return { status: status[pedido.status], pedidoId: pedido.id };
}

async function entregarParaPessoa(pedido: PedidoEntreAgentes, recebido: PedidoRecebido, titulo: string): Promise<string> {
  const mlItemId = typeof recebido.dados.mlItemId === "string" ? recebido.dados.mlItemId : null;
  const trabalho = await prisma.trabalhoEquipeIa.create({
    data: {
      contaId: pedido.contaId,
      agente: recebido.de,
      tipo: "pedido_para_pessoa",
      origem: "SISTEMA",
      chaveIdempotencia: `pedido:${pedido.id}`,
      titulo: titulo.slice(0, 200),
      status: "ESPERANDO_PESSOA",
      referenciaTipo: mlItemId ? "ANUNCIO_ML" : null,
      referenciaId: mlItemId,
    },
  });
  const proposta = await prisma.propostaEquipeIa.create({
    data: {
      contaId: pedido.contaId,
      trabalhoId: trabalho.id,
      agente: recebido.de,
      tipoAcao: "PEDIDO_PARA_PESSOA",
      titulo: titulo.slice(0, 200),
      depois: { texto: null, pedido: { tipo: recebido.tipo, para: recebido.para, dados: recebido.dados } } as Prisma.InputJsonValue,
      motivo: `${recebido.motivo.slice(0, 300)}. ${AGENTES[recebido.para].nome} não está na equipe agora, então ficou com você.`,
      referenciaTipo: mlItemId ? "ANUNCIO_ML" : null,
      referenciaId: mlItemId,
      expiraEm: new Date(Date.now() + VALIDADE_SINAL_MS),
    },
  });
  await registrarEvento({
    contaId: pedido.contaId,
    agente: recebido.de,
    tipo: "ESPERANDO_PESSOA",
    texto: `deixou um pedido para você: ${titulo}`,
    trabalhoId: trabalho.id,
    propostaId: proposta.id,
  });
  await avisarAprovadores(proposta).catch(() => 0);
  return proposta.id;
}

export async function pedirAoAgente(entrada: EntradaPedido): Promise<ResultadoPedido> {
  if (!ehTipoPedido(entrada.tipo) || !ehAgente(entrada.de) || !ehAgente(entrada.para)) return RECUSADO;
  if (!Number.isInteger(entrada.profundidade) || entrada.profundidade < 1 || entrada.profundidade > PROFUNDIDADE_MAXIMA) return RECUSADO;
  const rota = ROTAS_DE_PEDIDO[entrada.tipo];
  if (!rota.de.includes(entrada.de) || !rota.para.includes(entrada.para)) return RECUSADO;
  const lidos = rota.dados.safeParse(entrada.dados);
  if (!lidos.success) return RECUSADO;
  const dados = lidos.data as Record<string, unknown>;
  const chave = { contaId_chave: { contaId: entrada.contaId, chave: entrada.chave.slice(0, 200) } };

  const existente = await prisma.pedidoEntreAgentes.findUnique({ where: chave });
  if (existente) return resultadoDe(existente);
  let pedido: PedidoEntreAgentes;
  try {
    pedido = await prisma.pedidoEntreAgentes.create({
      data: {
        contaId: entrada.contaId,
        de: entrada.de,
        para: entrada.para,
        tipo: entrada.tipo,
        dados: dados as Prisma.InputJsonValue,
        motivo: entrada.motivo.slice(0, 500),
        profundidade: entrada.profundidade,
        chave: entrada.chave.slice(0, 200),
      },
    });
  } catch (erro) {
    if (erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002") return resultadoDe(await prisma.pedidoEntreAgentes.findUniqueOrThrow({ where: chave }));
    throw erro;
  }

  const recebido: PedidoRecebido = { id: pedido.id, contaId: pedido.contaId, de: entrada.de, para: entrada.para, tipo: entrada.tipo, dados, motivo: pedido.motivo, profundidade: pedido.profundidade };
  const titulo = rota.titulo(dados);
  const destino = AGENTES[entrada.para].disponivel ? implementacaoDe(entrada.para) : undefined;
  const ligado = destino?.pedidosQueAceita.includes(entrada.tipo) && (await agentesDaLoja(entrada.contaId)).some((a) => a.agente === entrada.para && a.ligado);
  const derivado = ligado && destino ? destino.aoPedido(recebido) : null;

  if (derivado) {
    const { trabalho } = await enfileirar({
      ...derivado,
      contaId: entrada.contaId,
      agente: entrada.para,
      textoEvento: `recebeu um pedido de ${AGENTES[entrada.de].nome}: ${titulo}`,
    });
    const atualizado = await prisma.pedidoEntreAgentes.update({ where: { id: pedido.id }, data: { status: "ACEITO", trabalhoId: trabalho.id } });
    await registrarPasso({ trabalhoId: trabalho.id, contaId: entrada.contaId, tipo: "PEDIDO", inicio: pedido.createdAt, duracaoMs: Date.now() - pedido.createdAt.getTime(), ok: true, resumo: `${entrada.tipo} de ${entrada.de} para ${entrada.para}, aceito, profundidade ${entrada.profundidade}` });
    return resultadoDe(atualizado);
  }

  const propostaId = await entregarParaPessoa(pedido, recebido, titulo);
  const atualizado = await prisma.pedidoEntreAgentes.update({ where: { id: pedido.id }, data: { status: "PARA_PESSOA", propostaId } });
  await registrarPasso({ trabalhoId: (await prisma.propostaEquipeIa.findUnique({ where: { id: propostaId }, select: { trabalhoId: true } }))?.trabalhoId ?? null, contaId: entrada.contaId, tipo: "PEDIDO", inicio: pedido.createdAt, duracaoMs: Date.now() - pedido.createdAt.getTime(), ok: true, resumo: `${entrada.tipo} de ${entrada.de} para ${entrada.para}, ficou com a pessoa` });
  return resultadoDe(atualizado);
}

export async function pedidosDaConta(contaId: string, status?: StatusPedidoEntreAgentes): Promise<PedidoEntreAgentes[]> {
  return prisma.pedidoEntreAgentes.findMany({ where: { contaId, ...(status ? { status } : {}) }, orderBy: { createdAt: "desc" }, take: 100 });
}

export interface ResultadoPedidoParaPessoa {
  status: "FEITO" | "RECUSADA" | "REPETIDA";
  mensagem: string;
}

export async function fecharPedidoParaPessoa(
  contaId: string,
  propostaId: string,
  autor: { id: string; role: UserRole },
  feito: boolean,
  motivo: string | null = null,
  agora: Date = new Date()
): Promise<ResultadoPedidoParaPessoa> {
  const proposta = await prisma.propostaEquipeIa.findFirst({ where: { id: propostaId, contaId, tipoAcao: "PEDIDO_PARA_PESSOA" } });
  if (!proposta || !ehAgente(proposta.agente)) return { status: "REPETIDA", mensagem: "Pedido não encontrado." };
  if (!podeEditar(autor.role, AGENTES[proposta.agente].permissaoAprovar)) throw new SemPermissaoError(AGENTES[proposta.agente].permissaoAprovar);
  const motivoFinal = feito ? null : (motivo?.trim().slice(0, 300) || "Dispensado");
  const { count } = await prisma.propostaEquipeIa.updateMany({
    where: { id: propostaId, contaId, status: "ABERTA" },
    data: { status: feito ? "APROVADA" : "RECUSADA", decididaPorId: autor.id, decididaEm: agora, motivoRecusa: motivoFinal },
  });
  if (count === 0) return { status: "REPETIDA", mensagem: "Este pedido já foi fechado." };
  await prisma.trabalhoEquipeIa.updateMany({
    where: { id: proposta.trabalhoId, status: { in: ["ESPERANDO_PESSOA", "EM_ANDAMENTO", "NA_FILA"] } },
    data: feito ? { status: "CONCLUIDO", concluidoEm: agora } : { status: "CANCELADO", concluidoEm: agora, erro: `Dispensado: ${motivoFinal}` },
  });
  await prisma.pedidoEntreAgentes.updateMany({ where: { contaId, propostaId }, data: { status: feito ? "RESOLVIDO" : "RECUSADO" } });
  await registrarEvento({
    contaId,
    agente: proposta.agente,
    tipo: feito ? "EXECUTADO" : "RECUSADO",
    texto: feito ? `viu que você resolveu: ${proposta.titulo}` : `anotou que você dispensou: ${proposta.titulo}`,
    trabalhoId: proposta.trabalhoId,
    propostaId,
    ...(motivoFinal ? { dados: { motivo: motivoFinal } } : {}),
  });
  await atualizarResumoDoDia(contaId).catch(() => undefined);
  return feito ? { status: "FEITO", mensagem: "Marcado como feito." } : { status: "RECUSADA", mensagem: "Dispensado. A equipe anotou." };
}
