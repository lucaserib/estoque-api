import { prisma } from "@/lib/prisma";
import { tituloVisivelNoAdmin } from "./contas";

export interface PassoVisivel {
  ordem: number;
  tipo: string;
  inicio: string;
  duracaoMs: number;
  ok: boolean;
  resumo: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensCacheLeitura: number;
  custoCentavos: number;
}

export interface RastroDoTrabalho {
  trabalho: { id: string; contaId: string; agente: string; tipo: string; status: string; titulo: string; oculto: boolean; criadoEm: string; concluidoEm: string | null; erro: string | null };
  passos: PassoVisivel[];
  totalMs: number;
  custoCentavos: number;
}

export async function rastroDoTrabalho(trabalhoId: string): Promise<RastroDoTrabalho> {
  const trabalho = await prisma.trabalhoEquipeIa.findUnique({ where: { id: trabalhoId } });
  if (!trabalho) throw new Error("Trabalho não encontrado.");
  const passos = await prisma.passoRastro.findMany({ where: { trabalhoId }, orderBy: { id: "asc" }, take: 200 });
  const visivel = tituloVisivelNoAdmin(trabalho);
  const lista = passos.map((p, indice) => ({
    ordem: indice + 1,
    tipo: p.tipo,
    inicio: p.inicio.toISOString(),
    duracaoMs: p.duracaoMs,
    ok: p.ok,
    resumo: p.resumo,
    tokensEntrada: p.tokensEntrada,
    tokensSaida: p.tokensSaida,
    tokensCacheLeitura: p.tokensCacheLeitura,
    custoCentavos: Number(p.custoMicro) / 1_000_000,
  }));
  return {
    trabalho: {
      id: trabalho.id,
      contaId: trabalho.contaId,
      agente: trabalho.agente,
      tipo: trabalho.tipo,
      status: trabalho.status,
      titulo: visivel.titulo,
      oculto: visivel.oculto,
      criadoEm: trabalho.createdAt.toISOString(),
      concluidoEm: trabalho.concluidoEm?.toISOString() ?? null,
      erro: trabalho.erro,
    },
    passos: lista,
    totalMs: lista.reduce((soma, p) => soma + p.duracaoMs, 0),
    custoCentavos: lista.reduce((soma, p) => soma + p.custoCentavos, 0),
  };
}
