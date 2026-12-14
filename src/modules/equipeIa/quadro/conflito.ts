export type CategoriaDeConflito = "PRAZO_ML" | "RUPTURA" | "MARGEM" | "CRESCIMENTO";

const ORDEM: Record<CategoriaDeConflito, number> = { PRAZO_ML: 0, RUPTURA: 1, MARGEM: 2, CRESCIMENTO: 3 };

const CATEGORIAS: Record<string, CategoriaDeConflito> = {
  RESPONDER_PERGUNTA: "PRAZO_ML",
  RESPONDER_MENSAGEM: "PRAZO_ML",
  RESPONDER_RECLAMACAO: "PRAZO_ML",
  PAUSAR_ADS: "RUPTURA",
  RASCUNHO_COMPRA: "RUPTURA",
  ENVIO_FULL: "RUPTURA",
  MUDAR_PRECO: "MARGEM",
};

export function categoriaDeConflito(tipoAcao: string): CategoriaDeConflito {
  return CATEGORIAS[tipoAcao] ?? "CRESCIMENTO";
}

export interface PropostaEmConflito {
  id: string;
  agente: string;
  tipoAcao: string;
  referenciaTipo: string | null;
  referenciaId: string | null;
}

export function resolverConflito(propostas: PropostaEmConflito[]): { manter: string[]; juntar: { grupoId: string; ids: string[] }[] } {
  const porObjeto = new Map<string, PropostaEmConflito[]>();
  for (const proposta of propostas) {
    if (!proposta.referenciaTipo || !proposta.referenciaId) continue;
    const chave = `${proposta.referenciaTipo}:${proposta.referenciaId}`;
    porObjeto.set(chave, [...(porObjeto.get(chave) ?? []), proposta]);
  }
  const juntar: { grupoId: string; ids: string[] }[] = [];
  const agrupadas = new Set<string>();
  for (const [grupoId, grupo] of porObjeto) {
    if (new Set(grupo.map((p) => p.agente)).size < 2) continue;
    const ordenado = [...grupo].sort((a, b) => ORDEM[categoriaDeConflito(a.tipoAcao)] - ORDEM[categoriaDeConflito(b.tipoAcao)]);
    juntar.push({ grupoId, ids: ordenado.map((p) => p.id) });
    for (const proposta of grupo) agrupadas.add(proposta.id);
  }
  return { manter: propostas.filter((p) => !agrupadas.has(p.id)).map((p) => p.id), juntar };
}
