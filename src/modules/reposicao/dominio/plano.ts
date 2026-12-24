import type { Confianca, SituacaoPrazo } from "./dataLimite";
import { diasEntre, somarDias, type Dia } from "./dias";

export const JANELA_DO_ENVIO_DIAS = 3;
export const DIAS_PARA_TAMBEM_VALE = 10;
export const LIMITE_DO_TAMBEM_VALE = 12;

export interface CandidatoAEnvio {
  produtoId: string;
  nome: string;
  sku: string;
  contaMlId: string;
  inventoryId: string | null;
  quantidade: number;
  ruptura: Dia;
  disponivelAte: Dia;
  despacharAte: Dia;
  agendarAte: Dia;
  situacao: SituacaoPrazo;
  confianca: Confianca;
  vendaDia: number;
  saldoFull: number;
}

export interface EnvioAberto {
  id: string;
  contaMlId: string | null;
  produtoIds: string[];
}

export interface PlanoDeEnvio {
  envioId: string | null;
  contaMlId: string;
  ancora: Dia;
  agendarAte: Dia;
  despacharAte: Dia;
  disponivelAte: Dia;
  ruptura: Dia;
  itens: CandidatoAEnvio[];
  tambemVale: CandidatoAEnvio[];
}

export function abreCartao(candidato: Pick<CandidatoAEnvio, "confianca" | "situacao" | "quantidade">): boolean {
  return candidato.confianca === "FIRME" && candidato.situacao !== "EM_DIA" && candidato.quantidade > 0;
}

const menor = (valores: Dia[]): Dia => valores.reduce((a, b) => (a <= b ? a : b));

function fechar(plano: Omit<PlanoDeEnvio, "agendarAte" | "despacharAte" | "disponivelAte" | "ruptura" | "tambemVale">): PlanoDeEnvio {
  const itens = [...plano.itens].sort((a, b) => a.agendarAte.localeCompare(b.agendarAte) || a.nome.localeCompare(b.nome));
  const firmes = itens.filter((i) => i.confianca === "FIRME");
  const base = firmes.length > 0 ? firmes : itens;
  return {
    ...plano,
    itens,
    agendarAte: menor(base.map((i) => i.agendarAte)),
    despacharAte: menor(base.map((i) => i.despacharAte)),
    disponivelAte: menor(base.map((i) => i.disponivelAte)),
    ruptura: menor(base.map((i) => i.ruptura)),
    tambemVale: [],
  };
}

export function planejarEnvios(candidatos: CandidatoAEnvio[], abertos: EnvioAberto[]): { planos: PlanoDeEnvio[]; semMotivo: string[] } {
  const validos = candidatos.filter((c) => c.quantidade > 0);
  const porProduto = new Map(validos.map((c) => [c.produtoId, c]));
  const usados = new Set<string>();
  const rascunhos: Array<Omit<PlanoDeEnvio, "agendarAte" | "despacharAte" | "disponivelAte" | "ruptura" | "tambemVale">> = [];
  const semMotivo: string[] = [];

  for (const aberto of abertos) {
    const itens = aberto.produtoIds
      .map((id) => porProduto.get(id))
      .filter((c): c is CandidatoAEnvio => Boolean(c) && !usados.has((c as CandidatoAEnvio).produtoId) && (aberto.contaMlId === null || (c as CandidatoAEnvio).contaMlId === aberto.contaMlId));
    if (itens.length === 0) {
      semMotivo.push(aberto.id);
      continue;
    }
    for (const item of itens) usados.add(item.produtoId);
    rascunhos.push({ envioId: aberto.id, contaMlId: aberto.contaMlId ?? itens[0].contaMlId, ancora: menor(itens.map((i) => i.agendarAte)), itens });
  }

  const novos = validos
    .filter((c) => !usados.has(c.produtoId) && abreCartao(c))
    .sort((a, b) => a.agendarAte.localeCompare(b.agendarAte) || a.produtoId.localeCompare(b.produtoId));
  for (const candidato of novos) {
    const destino = rascunhos.find((r) => r.contaMlId === candidato.contaMlId && Math.abs(diasEntre(r.ancora, candidato.agendarAte)) < JANELA_DO_ENVIO_DIAS);
    if (destino) destino.itens.push(candidato);
    else rascunhos.push({ envioId: null, contaMlId: candidato.contaMlId, ancora: candidato.agendarAte, itens: [candidato] });
    usados.add(candidato.produtoId);
  }

  const planos = rascunhos.map(fechar).sort((a, b) => a.agendarAte.localeCompare(b.agendarAte));
  for (const plano of planos) {
    const ate = somarDias(plano.ancora, JANELA_DO_ENVIO_DIAS - 1 + DIAS_PARA_TAMBEM_VALE);
    plano.tambemVale = validos
      .filter((c) => !usados.has(c.produtoId) && c.contaMlId === plano.contaMlId && c.agendarAte <= ate)
      .sort((a, b) => a.agendarAte.localeCompare(b.agendarAte) || a.nome.localeCompare(b.nome))
      .slice(0, LIMITE_DO_TAMBEM_VALE);
  }
  return { planos, semMotivo };
}

export type PrioridadeDoCartao = "URGENTE" | "ALTA" | "MEDIA";

export function prioridadeDoLimite(hoje: Dia, limite: Dia): PrioridadeDoCartao {
  const dias = diasEntre(hoje, limite);
  if (dias <= 0) return "URGENTE";
  if (dias <= 3) return "ALTA";
  return "MEDIA";
}
