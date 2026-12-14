export interface ReputacaoResumida {
  cor: string | null;
  nivel: string | null;
  taxas: { reclamacoes: number | null; atrasos: number | null; cancelamentos: number | null };
}

export interface CapacidadesResumidas {
  id: string;
  lote: boolean | null;
  esforco: boolean | null;
  saidaEstruturada: boolean | null;
}

function registro(valor: unknown): Record<string, unknown> | null {
  return valor && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function taxa(metricas: Record<string, unknown> | null, chave: string): number | null {
  const valor = registro(metricas?.[chave])?.rate;
  return typeof valor === "number" && Number.isFinite(valor) ? valor : null;
}

function textoOuNulo(valor: unknown): string | null {
  return typeof valor === "string" && valor.length > 0 ? valor : null;
}

export function resumirReputacao(corpo: unknown): ReputacaoResumida | null {
  const reputacao = registro(registro(corpo)?.seller_reputation);
  if (!reputacao) return null;
  const metricas = registro(reputacao.metrics);
  return {
    cor: textoOuNulo(reputacao.level_id),
    nivel: textoOuNulo(reputacao.power_seller_status),
    taxas: { reclamacoes: taxa(metricas, "claims"), atrasos: taxa(metricas, "delayed_handling_time"), cancelamentos: taxa(metricas, "cancellations") },
  };
}

export function urlUsaPool(url: string): boolean {
  try {
    const endereco = new URL(url);
    return endereco.hostname.includes("-pooler.") || endereco.searchParams.get("pgbouncer") === "true";
  } catch {
    return false;
  }
}

function suportado(valor: unknown): boolean | null {
  const suporte = registro(valor)?.supported;
  return typeof suporte === "boolean" ? suporte : null;
}

export function resumirCapacidades(modelo: { id: string; capabilities: unknown }): CapacidadesResumidas {
  const capacidades = registro(modelo.capabilities);
  return {
    id: modelo.id,
    lote: capacidades ? suportado(capacidades.batch) : null,
    esforco: capacidades ? suportado(capacidades.effort) : null,
    saidaEstruturada: capacidades ? suportado(capacidades.structured_outputs) : null,
  };
}

export function resumirLimitesDeVazao(cabecalhos: Headers): Record<string, string> {
  const resumo: Record<string, string> = {};
  cabecalhos.forEach((valor, nome) => {
    const chave = nome.toLowerCase();
    if (chave === "retry-after" || chave.includes("ratelimit")) resumo[chave] = valor;
  });
  return Object.fromEntries(Object.entries(resumo).sort(([a], [b]) => a.localeCompare(b)));
}
