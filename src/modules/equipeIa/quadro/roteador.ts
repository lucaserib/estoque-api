import type { TrabalhoEquipeIa } from "@prisma/client";
import type { Agente } from "../agentes/contrato";
import { agentesImplementados } from "../agentes/registro";
import { agentesDaLoja } from "../configuracao";
import { enfileirar } from "../fila";
import { registrarPasso } from "../rastro";
import type { SinalDaLoja } from "./catalogo";

type AgenteQueOuve = Pick<Agente, "id" | "gatilhos" | "aoSinal">;

export async function rotearSinal(sinal: SinalDaLoja, agentes: AgenteQueOuve[] = agentesImplementados()): Promise<TrabalhoEquipeIa[]> {
  const interessados = agentes.filter((agente) => agente.gatilhos.includes(sinal.tipo));
  if (interessados.length === 0) return [];
  const ligados = new Set((await agentesDaLoja(sinal.contaId)).filter((a) => a.ligado).map((a) => a.agente));
  const criados: TrabalhoEquipeIa[] = [];
  for (const agente of interessados) {
    if (!ligados.has(agente.id)) continue;
    const derivado = agente.aoSinal(sinal);
    if (!derivado) continue;
    const { trabalho, novo } = await enfileirar({ ...derivado, contaId: sinal.contaId, agente: agente.id });
    if (novo) await registrarPasso({ trabalhoId: trabalho.id, contaId: sinal.contaId, tipo: "SINAL", inicio: new Date(), duracaoMs: 0, ok: true, resumo: `sinal ${sinal.tipo} de ${sinal.origem}` });
    criados.push(trabalho);
  }
  return criados;
}
