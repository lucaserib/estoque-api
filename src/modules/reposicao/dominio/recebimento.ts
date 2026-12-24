import { diasEntre, type Dia } from "./dias";
import type { SituacaoDoEnvio } from "./textos";

export const DIAS_SEM_RECEBER_PARA_FECHAR = 3;

export interface ItemEmRecebimento {
  produtoId: string;
  quantidadePlanejada: number;
  quantidadeRecebida: number;
}

export interface EnvioEmRecebimento {
  situacao: SituacaoDoEnvio;
  primeiroRecebimentoDia: Dia | null;
  ultimoRecebimentoDia: Dia | null;
  itens: ItemEmRecebimento[];
}

export interface ResultadoDoRecebimento {
  situacao: SituacaoDoEnvio;
  recebeuAgora: boolean;
  primeiroRecebimento: boolean;
  fechou: boolean;
  itens: ItemEmRecebimento[];
  faltou: number;
}

export function aplicarRecebimentos(envio: EnvioEmRecebimento, recebidoPorProduto: Map<string, number>, hoje: Dia): ResultadoDoRecebimento {
  let recebeuAgora = false;
  const itens = envio.itens.map((item) => {
    const observado = Math.max(item.quantidadeRecebida, Math.floor(recebidoPorProduto.get(item.produtoId) ?? 0));
    if (observado > item.quantidadeRecebida) recebeuAgora = true;
    return { ...item, quantidadeRecebida: observado };
  });
  const aberto = envio.situacao === "AGENDADO" || envio.situacao === "A_CAMINHO" || envio.situacao === "RECEBENDO";
  const faltou = itens.reduce((total, item) => total + Math.max(0, item.quantidadePlanejada - item.quantidadeRecebida), 0);
  if (!aberto) return { situacao: envio.situacao, recebeuAgora: false, primeiroRecebimento: false, fechou: false, itens: envio.itens, faltou };
  const jaRecebia = envio.primeiroRecebimentoDia !== null;
  const completo = itens.length > 0 && faltou === 0;
  const ultimo = recebeuAgora ? hoje : envio.ultimoRecebimentoDia;
  const parado = (jaRecebia || recebeuAgora) && ultimo !== null && !recebeuAgora && diasEntre(ultimo, hoje) >= DIAS_SEM_RECEBER_PARA_FECHAR;
  const fechou = completo && (jaRecebia || recebeuAgora) ? true : parado;
  const situacao: SituacaoDoEnvio = fechou ? "DISPONIVEL" : jaRecebia || recebeuAgora ? "RECEBENDO" : envio.situacao;
  return { situacao, recebeuAgora, primeiroRecebimento: recebeuAgora && !jaRecebia, fechou, itens, faltou };
}

export interface OperacaoDeRecebimento {
  inventoryId: string;
  dia: Dia;
  criadaEm: string;
  unidades: number;
  referencia: string | null;
}

function registro(valor: unknown): Record<string, unknown> | null {
  return valor !== null && typeof valor === "object" && !Array.isArray(valor) ? (valor as Record<string, unknown>) : null;
}

function inteiroPositivo(valor: unknown): number {
  return typeof valor === "number" && Number.isFinite(valor) && valor > 0 ? Math.floor(valor) : 0;
}

export function lerOperacaoDeRecebimento(bruta: unknown): OperacaoDeRecebimento | null {
  const operacao = registro(bruta);
  if (!operacao) return null;
  if (typeof operacao.type !== "string" || operacao.type.toLowerCase() !== "inbound_reception") return null;
  if (typeof operacao.inventory_id !== "string" || operacao.inventory_id.trim() === "") return null;
  if (typeof operacao.date_created !== "string") return null;
  const instante = new Date(operacao.date_created);
  if (Number.isNaN(instante.getTime())) return null;
  const detalhe = registro(operacao.detail);
  const naoDisponivel = Array.isArray(detalhe?.not_available_detail)
    ? (detalhe?.not_available_detail as unknown[]).reduce<number>((total, parte) => total + inteiroPositivo(registro(parte)?.quantity), 0)
    : 0;
  const unidades = inteiroPositivo(detalhe?.available_quantity) + naoDisponivel;
  if (unidades <= 0) return null;
  const referencias = Array.isArray(operacao.external_references) ? operacao.external_references : [];
  const envio = referencias.map(registro).find((r) => r && typeof r.type === "string" && /inbound|shipment/i.test(r.type));
  const referencia = envio && (typeof envio.value === "string" || typeof envio.value === "number") ? String(envio.value) : null;
  const dia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(instante);
  return { inventoryId: operacao.inventory_id, dia, criadaEm: instante.toISOString(), unidades, referencia };
}

export function somarRecebimentos(operacoes: OperacaoDeRecebimento[], inventoryId: string | null, desde: Dia, depoisDe: Date | null): number {
  if (!inventoryId) return 0;
  return operacoes
    .filter((o) => o.inventoryId === inventoryId && o.dia >= desde && (depoisDe === null || new Date(o.criadaEm).getTime() > depoisDe.getTime()))
    .reduce((total, o) => total + o.unidades, 0);
}

export function recebidoPeloSaldo(dados: { saldoNoDespacho: number | null; saldoAgora: number; vendidasDesdeODespacho: number }): number {
  if (dados.saldoNoDespacho === null) return 0;
  return Math.max(0, dados.saldoAgora + dados.vendidasDesdeODespacho - dados.saldoNoDespacho);
}
