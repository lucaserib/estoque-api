import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { obterAcessoEquipe } from "@/modules/equipeIa/acesso";
import { registrarEvento } from "@/modules/equipeIa/eventos";
import { pedirAoAgente } from "@/modules/equipeIa/quadro/pedidos";
import { diaComSemana, diaDe, diasEntre, inicioDoDiaSp, type Dia } from "./dominio/dias";
import { hrefDoEnvio } from "./dominio/quadro";
import { emDias, fraseDoLimite } from "./dominio/textos";

const AGENTE = "beto";
const ANUNCIOS_POR_PRODUTO = 10;
const VALIDADE_DO_PRAZO_MS = 14 * 86_400_000;
export const DIAS_PARA_ESPERANDO_VOCE = 2;
export const TIPO_DO_TRABALHO_DE_PRAZO = "prazo_de_envio";
export const REFERENCIA_DE_ENVIO = "ENVIO_FULL";

async function equipeDisponivel(contaId: string, agora: Date): Promise<boolean> {
  try {
    return (await obterAcessoEquipe(contaId, agora)).disponivel;
  } catch {
    return false;
  }
}

export interface AgendamentoTardio {
  envioId: string;
  numero: number;
  chegada: Dia;
  produtoIds: string[];
  diasSemEstoque: number;
  texto: string;
}

export async function avisarAgendamentoTardio(contaId: string, aviso: AgendamentoTardio, agora: Date): Promise<void> {
  if (!(await equipeDisponivel(contaId, agora))) return;
  try {
    await registrarEvento({
      contaId,
      agente: AGENTE,
      tipo: "ESPERANDO_PESSOA",
      texto: `avisou que o envio ${aviso.numero} ao Full fica disponível em ${diaComSemana(aviso.chegada)}, depois da ruptura: ${emDias(aviso.diasSemEstoque)} sem estoque.`,
      dados: { href: hrefDoEnvio(aviso.envioId), envioId: aviso.envioId },
    });
    const anuncios = await prisma.produtoMercadoLivre.findMany({
      where: { produtoId: { in: aviso.produtoIds }, mercadoLivreAccount: { userId: contaId }, mlStatus: "active" },
      select: { mlItemId: true, produtoId: true },
      take: ANUNCIOS_POR_PRODUTO * Math.max(1, aviso.produtoIds.length),
    });
    const dia = diaDe(agora);
    for (const produtoId of aviso.produtoIds) {
      for (const anuncio of anuncios.filter((a) => a.produtoId === produtoId).slice(0, ANUNCIOS_POR_PRODUTO)) {
        await pedirAoAgente({
          contaId,
          de: AGENTE,
          para: "teo",
          tipo: "PAUSAR_ADS_POR_RUPTURA",
          dados: { mlItemId: anuncio.mlItemId, diasAteRuptura: Math.max(0, diasEntre(dia, aviso.chegada) - aviso.diasSemEstoque) },
          motivo: `O envio ${aviso.numero} ao Full chega depois da ruptura`,
          profundidade: 1,
          chave: `beto:ads:${anuncio.mlItemId}:${dia}`,
        });
      }
    }
  } catch (erro) {
    console.error("[REPOSICAO] Aviso de agendamento tardio:", erro instanceof Error ? erro.message : erro);
  }
}

export async function fecharPropostasDoEnvio(contaId: string, envioId: string, agora: Date): Promise<number> {
  const abertas = await prisma.propostaEquipeIa.findMany({
    where: { contaId, agente: AGENTE, tipoAcao: "PEDIDO_PARA_PESSOA", referenciaTipo: REFERENCIA_DE_ENVIO, referenciaId: envioId, status: "ABERTA" },
    select: { id: true, trabalhoId: true, titulo: true },
  });
  for (const proposta of abertas) {
    await prisma.propostaEquipeIa.updateMany({ where: { id: proposta.id, status: "ABERTA" }, data: { status: "APROVADA", decididaEm: agora } });
    await prisma.trabalhoEquipeIa.updateMany({ where: { id: proposta.trabalhoId, tipo: TIPO_DO_TRABALHO_DE_PRAZO, status: "ESPERANDO_PESSOA" }, data: { status: "CONCLUIDO", concluidoEm: agora } });
    await registrarEvento({ contaId, agente: AGENTE, tipo: "EXECUTADO", texto: `viu que você resolveu: ${proposta.titulo}`, trabalhoId: proposta.trabalhoId, propostaId: proposta.id });
  }
  return abertas.length;
}

export interface PrazoParaPropor {
  envioId: string;
  titulo: string;
  limite: Dia;
  produtos: number;
  unidades: number;
  frase: string;
}

export async function proporPrazosVencendo(contaId: string, prazos: PrazoParaPropor[], agora: Date): Promise<number> {
  if (prazos.length === 0 || !(await equipeDisponivel(contaId, agora))) return 0;
  const hoje = diaDe(agora);
  let criadas = 0;
  for (const prazo of prazos) {
    if (diasEntre(hoje, prazo.limite) > DIAS_PARA_ESPERANDO_VOCE) continue;
    const chave = `prazo-envio:${prazo.envioId}`;
    const existente = await prisma.trabalhoEquipeIa.findFirst({ where: { contaId, chaveIdempotencia: chave }, select: { id: true } });
    if (existente) continue;
    const titulo = `Agendar o envio ao Full ${fraseDoLimite(hoje, prazo.limite)}`.slice(0, 200);
    const trabalho = await prisma.trabalhoEquipeIa.create({
      data: {
        contaId,
        agente: AGENTE,
        tipo: TIPO_DO_TRABALHO_DE_PRAZO,
        origem: "SISTEMA",
        chaveIdempotencia: chave,
        titulo,
        status: "ESPERANDO_PESSOA",
        referenciaTipo: REFERENCIA_DE_ENVIO,
        referenciaId: prazo.envioId,
      },
    });
    const proposta = await prisma.propostaEquipeIa.create({
      data: {
        contaId,
        trabalhoId: trabalho.id,
        agente: AGENTE,
        tipoAcao: "PEDIDO_PARA_PESSOA",
        titulo,
        depois: { texto: null, href: hrefDoEnvio(prazo.envioId), prazo: { envioId: prazo.envioId, limite: prazo.limite, produtos: prazo.produtos, unidades: prazo.unidades } } as Prisma.InputJsonValue,
        motivo: `${prazo.frase} Crie o envio e marque a data no painel do Mercado Livre, depois conte aqui para que dia ficou.`.slice(0, 500),
        referenciaTipo: REFERENCIA_DE_ENVIO,
        referenciaId: prazo.envioId,
        expiraEm: new Date(agora.getTime() + VALIDADE_DO_PRAZO_MS),
      },
    });
    await registrarEvento({ contaId, agente: AGENTE, tipo: "ESPERANDO_PESSOA", texto: `deixou um prazo para você: ${titulo}`, trabalhoId: trabalho.id, propostaId: proposta.id });
    criadas++;
  }
  return criadas;
}

export async function avisarPrazosNoSino(contaId: string, quantidade: number, link: string, agora: Date): Promise<boolean> {
  if (quantidade <= 0) return false;
  const titulo = quantidade === 1 ? "1 prazo de reposição vence até amanhã" : `${quantidade} prazos de reposição vencem até amanhã`;
  const hoje = await prisma.notification.count({ where: { userId: contaId, type: "EQUIPE_IA", link, createdAt: { gte: inicioDoDiaSp(diaDe(agora)) }, title: { contains: "de reposição" } } });
  if (hoje > 0) return false;
  await prisma.notification.create({ data: { userId: contaId, type: "EQUIPE_IA", title: titulo, body: "Abra o quadro Reposição e envios para ver o que agendar ou comprar.", link, createdAt: agora } });
  return true;
}
