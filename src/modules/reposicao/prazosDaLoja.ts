import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { PRAZOS_PADRAO, type PrazosDaLoja } from "./dominio/dataLimite";
import { diaDe, diasEntre } from "./dominio/dias";
import { AMOSTRAS_DO_APRENDIZADO, aprenderPrazo, aprendizadoDe, LIMITES_DOS_PRAZOS, prazosDigitados, prazosEfetivos, type Aprendizado } from "./dominio/prazosDaLoja";

const ROTULOS: Record<keyof typeof LIMITES_DOS_PRAZOS, string> = {
  diasAgenda: "Dias para conseguir agenda",
  diasTransporte: "Dias de transporte",
  diasRecebimento: "Dias de recebimento",
  diasFolga: "Dias de folga",
  coberturaFullDias: "Cobertura alvo no Full",
};

const dias = (campo: keyof typeof LIMITES_DOS_PRAZOS) => {
  const { minimo, maximo } = LIMITES_DOS_PRAZOS[campo];
  const mensagem = `${ROTULOS[campo]}: use um número inteiro de ${minimo} a ${maximo}.`;
  return z.number({ message: mensagem }).int(mensagem).min(minimo, mensagem).max(maximo, mensagem);
};

export const prazosDaLojaSchema = z.object({
  diasAgenda: dias("diasAgenda"),
  diasTransporte: dias("diasTransporte"),
  diasRecebimento: dias("diasRecebimento"),
  diasFolga: dias("diasFolga"),
  coberturaFullDias: dias("coberturaFullDias"),
  diasDeDespacho: z
    .array(z.number({ message: "Dia de despacho inválido." }).int("Dia de despacho inválido.").min(0, "Dia de despacho inválido.").max(6, "Dia de despacho inválido."), { message: "Marque pelo menos um dia de despacho." })
    .min(1, "Marque pelo menos um dia de despacho.")
    .max(7, "Dia de despacho inválido."),
  modoEnvio: z.enum(["COLETA", "ENTREGA_PROPRIA"], { message: "Escolha coleta ou entrega própria." }),
  travado: z.boolean({ message: "Valor inválido para a trava dos prazos." }).optional(),
});

export type EntradaDosPrazos = z.infer<typeof prazosDaLojaSchema>;

export interface PrazosDaLojaParaTela {
  digitados: PrazosDaLoja;
  emUso: PrazosDaLoja;
  padrao: PrazosDaLoja;
  aprendizado: Aprendizado;
}

export async function obterPrazosDaLoja(contaId: string): Promise<PrazosDaLojaParaTela> {
  const colunas = await prisma.configuracaoGeral.findUnique({ where: { userId: contaId } });
  return { digitados: prazosDigitados(colunas), emUso: prazosEfetivos(colunas), padrao: PRAZOS_PADRAO, aprendizado: aprendizadoDe(colunas) };
}

export async function salvarPrazosDaLoja(contaId: string, entrada: EntradaDosPrazos): Promise<PrazosDaLojaParaTela> {
  const dados = {
    reposicaoDiasAgenda: entrada.diasAgenda,
    reposicaoDiasTransporte: entrada.diasTransporte,
    reposicaoDiasRecebimento: entrada.diasRecebimento,
    reposicaoDiasFolga: entrada.diasFolga,
    reposicaoCoberturaFullDias: entrada.coberturaFullDias,
    reposicaoDiasDespacho: [...new Set(entrada.diasDeDespacho)].sort((a, b) => a - b),
    reposicaoModoEnvio: entrada.modoEnvio,
    ...(entrada.travado !== undefined ? { reposicaoPrazosTravados: entrada.travado } : {}),
  };
  await prisma.configuracaoGeral.upsert({ where: { userId: contaId }, create: { userId: contaId, ...dados }, update: dados });
  return obterPrazosDaLoja(contaId);
}

export async function aprenderPrazosDaLoja(contaId: string): Promise<Aprendizado> {
  const [colunas, fechados, total] = await Promise.all([
    prisma.configuracaoGeral.findUnique({ where: { userId: contaId } }),
    prisma.envioFull.findMany({
      where: { contaId, situacao: "DISPONIVEL", dataDespacho: { not: null }, ultimoRecebimentoEm: { not: null } },
      orderBy: { fechadoEm: "desc" },
      take: AMOSTRAS_DO_APRENDIZADO,
      select: { dataDespacho: true, ultimoRecebimentoEm: true, dataAgendada: true, marcadoEm: true },
    }),
    prisma.envioFull.count({ where: { contaId, situacao: "DISPONIVEL", dataDespacho: { not: null }, ultimoRecebimentoEm: { not: null } } }),
  ]);
  const digitados = prazosDigitados(colunas);
  const transitos = fechados.flatMap((envio) => (envio.dataDespacho && envio.ultimoRecebimentoEm ? [Math.max(0, diasEntre(envio.dataDespacho, diaDe(envio.ultimoRecebimentoEm)))] : []));
  const agendas = fechados.flatMap((envio) => (envio.dataAgendada && envio.marcadoEm ? [Math.max(0, diasEntre(diaDe(envio.marcadoEm), envio.dataAgendada))] : []));
  const transito = aprenderPrazo(colunas?.reposicaoTransitoAprendido ?? digitados.diasTransporte + digitados.diasRecebimento, transitos);
  const agenda = aprenderPrazo(colunas?.reposicaoAgendaAprendida ?? digitados.diasAgenda, agendas);
  const dados = {
    reposicaoEnviosAprendidos: total,
    ...(transito !== null ? { reposicaoTransitoAprendido: transito } : {}),
    ...(agenda !== null ? { reposicaoAgendaAprendida: agenda } : {}),
  };
  const salvo = await prisma.configuracaoGeral.upsert({ where: { userId: contaId }, create: { userId: contaId, ...dados }, update: dados });
  return aprendizadoDe(salvo);
}
