import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { emailsAdminPlataforma } from "@/lib/adminPlataforma";
import { urlDoApp } from "@/modules/email/config";
import { enviarEmailSemFalhar } from "@/modules/email/enviar";
import { inicioDoDiaSp } from "./orcamento";

export type TipoAlerta = "FILA_PARADA" | "LENTIDAO" | "FALHA_EXECUCAO";

const TIPOS: TipoAlerta[] = ["FILA_PARADA", "LENTIDAO", "FALHA_EXECUCAO"];
const PARADO_MS = 5 * 60_000;
const META_P95_SEG = 120;
const MINIMO_DE_EXECUCOES = 50;
const TITULOS: Record<TipoAlerta, string> = {
  FILA_PARADA: "Equipe IA: trabalho urgente parado na fila",
  LENTIDAO: "Equipe IA: respostas demorando mais que a meta",
  FALHA_EXECUCAO: "Equipe IA: envios ao Mercado Livre falhando acima da meta",
};

export function falhaAcimaDaMeta(execucoes: { total: number; falhas: number }): boolean {
  return execucoes.total >= MINIMO_DE_EXECUCOES && execucoes.falhas / execucoes.total > 0.01;
}

async function p95DaUltimaHora(agora: Date): Promise<number | null> {
  const desde = new Date(agora.getTime() - 60 * 60_000);
  const trabalhos = await prisma.trabalhoEquipeIa.findMany({
    where: { origem: "AVISO_ML", tipo: { in: ["responder_pergunta", "responder_mensagem"] }, createdAt: { gte: desde } },
    select: { id: true, createdAt: true },
    take: 5_000,
  });
  if (trabalhos.length === 0) return null;
  const primeiras = await prisma.propostaEquipeIa.groupBy({ by: ["trabalhoId"], where: { trabalhoId: { in: trabalhos.map((t) => t.id) } }, _min: { createdAt: true } });
  const duracoes = primeiras
    .flatMap((p) => {
      const trabalho = trabalhos.find((t) => t.id === p.trabalhoId);
      return trabalho && p._min.createdAt ? [(p._min.createdAt.getTime() - trabalho.createdAt.getTime()) / 1000] : [];
    })
    .sort((a, b) => a - b);
  if (duracoes.length === 0) return null;
  return duracoes[Math.min(duracoes.length - 1, Math.ceil(0.95 * duracoes.length) - 1)];
}

async function avisar(tipo: TipoAlerta, texto: string, hora: string): Promise<void> {
  for (const email of emailsAdminPlataforma()) {
    await enviarEmailSemFalhar({
      para: email,
      modelo: "aviso-plataforma",
      dados: { titulo: TITULOS[tipo], texto, link: `${urlDoApp()}/admin/equipe-ia`, rotuloLink: "Abrir a Equipe IA no admin" },
      chaveIdempotencia: `equipe-ia-alerta:${tipo}:${hora}:${email}`,
      categoria: "TRANSACIONAL",
    });
  }
}

export async function conferirMetas(agora: Date = new Date()): Promise<TipoAlerta[]> {
  const violados: Array<{ tipo: TipoAlerta; texto: string; valor: number }> = [];
  const parados = await prisma.trabalhoEquipeIa.count({
    where: {
      status: "NA_FILA",
      faixa: "URGENTE",
      createdAt: { lt: new Date(agora.getTime() - PARADO_MS) },
      OR: [{ proximaTentativaEm: null }, { proximaTentativaEm: { lte: agora } }],
    },
  });
  if (parados > 0) violados.push({ tipo: "FILA_PARADA", texto: `${parados} ${parados === 1 ? "trabalho urgente está" : "trabalhos urgentes estão"} na fila há mais de 5 minutos.`, valor: parados });
  const p95 = await p95DaUltimaHora(agora);
  if (p95 !== null && p95 > META_P95_SEG) violados.push({ tipo: "LENTIDAO", texto: `Do aviso do Mercado Livre à resposta pronta, 95% levaram até ${Math.round(p95)} s na última hora. A meta é ${META_P95_SEG} s.`, valor: p95 });
  const hoje = inicioDoDiaSp(agora);
  const [total, falhas] = await Promise.all([
    prisma.execucaoMl.count({ where: { createdAt: { gte: hoje } } }),
    prisma.execucaoMl.count({ where: { createdAt: { gte: hoje }, status: "FALHOU" } }),
  ]);
  if (falhaAcimaDaMeta({ total, falhas })) violados.push({ tipo: "FALHA_EXECUCAO", texto: `${falhas} de ${total} envios ao Mercado Livre falharam hoje. A meta é ficar abaixo de 1%.`, valor: falhas / total });

  const hora = agora.toISOString().slice(0, 13);
  for (const violado of violados) {
    const chave = `${violado.tipo}:${hora}`;
    try {
      await prisma.alertaPlataforma.create({ data: { chave, tipo: violado.tipo, texto: violado.texto, valor: violado.valor } });
      await avisar(violado.tipo, violado.texto, hora);
    } catch (erro) {
      if (!(erro instanceof Prisma.PrismaClientKnownRequestError && erro.code === "P2002")) throw erro;
      await prisma.alertaPlataforma.update({ where: { chave }, data: { texto: violado.texto, valor: violado.valor, resolvidoEm: null } });
    }
  }
  const tiposViolados = violados.map((v) => v.tipo);
  const resolvidos = TIPOS.filter((tipo) => !tiposViolados.includes(tipo));
  if (resolvidos.length) await prisma.alertaPlataforma.updateMany({ where: { tipo: { in: resolvidos }, resolvidoEm: null }, data: { resolvidoEm: agora } });
  return tiposViolados;
}

export async function alertasAbertos(): Promise<Array<{ tipo: string; texto: string; desde: string }>> {
  const linhas = await prisma.alertaPlataforma.findMany({ where: { resolvidoEm: null }, orderBy: { createdAt: "asc" }, take: 50 });
  const porTipo = new Map<string, { tipo: string; texto: string; desde: string }>();
  for (const linha of linhas) {
    const atual = porTipo.get(linha.tipo);
    porTipo.set(linha.tipo, { tipo: linha.tipo, texto: linha.texto, desde: atual?.desde ?? linha.createdAt.toISOString() });
  }
  return [...porTipo.values()];
}
