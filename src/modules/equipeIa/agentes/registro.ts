import type { IdAgente } from "../agentes";
import type { Processador } from "../fila";
import type { Agente } from "./contrato";
import { BETO } from "./beto";
import { CAIO } from "./caio";
import { DUDA } from "./duda";
import { KUBO } from "./kubo";
import { LIA } from "./lia";
import { NINA } from "./nina";
import { TEO } from "./teo";

const IMPLEMENTACOES: Partial<Record<IdAgente, Agente>> = { kubo: KUBO, nina: NINA, caio: CAIO, duda: DUDA, teo: TEO, lia: LIA, beto: BETO };

export function implementacaoDe(id: IdAgente): Agente | undefined {
  return IMPLEMENTACOES[id];
}

export function agentesImplementados(): Agente[] {
  return Object.values(IMPLEMENTACOES).filter((agente): agente is Agente => Boolean(agente));
}

export function processadoresDaEquipe(): Record<string, Processador> {
  return Object.assign({}, ...agentesImplementados().map((agente) => agente.trabalhos));
}
