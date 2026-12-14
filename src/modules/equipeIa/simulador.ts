import type { IdAgente } from "./agentes";
import type { CustosDaOferta, GastoPorTrabalho, OfertaEquipeIa, TipoGasto } from "./oferta";

export interface CenarioDeMargem {
  custoIaCentavos: number;
  sobraCentavos: number;
  sobraPercentual: number | null;
}

export interface SimulacaoDeMargem {
  precoCentavos: number;
  creditos: number;
  tetoIaCentavos: number;
  taxaCentavos: number;
  impostoCentavos: number;
  infraCentavos: number;
  tipico: CenarioDeMargem;
  usoTotal: CenarioDeMargem;
  piorCaso: CenarioDeMargem;
}

type BaseDaOferta = Pick<OfertaEquipeIa, "fatorTetoCentavosPorCredito"> & { custos: CustosDaOferta; gastoPorTrabalho?: GastoPorTrabalho };

export interface OpcoesDaSimulacao {
  agentes?: IdAgente[];
  custoPorTrabalhoCentavos?: Partial<Record<TipoGasto, number>>;
}

export const TIPOS_DE_GASTO_DO_AGENTE: Record<IdAgente, TipoGasto[]> = {
  kubo: ["ordem", "explicacao", "resumo"],
  nina: ["resposta", "explicacao"],
  caio: ["dossie", "explicacao"],
  duda: ["analise"],
  teo: ["analise"],
  lia: ["revisao"],
  beto: ["resumo"],
};

export function custoPorCreditoDosAgentes(agentes: IdAgente[], gasto: GastoPorTrabalho, custoPorTrabalho: Partial<Record<TipoGasto, number>>): number | null {
  const tipos = new Set(agentes.flatMap((a) => TIPOS_DE_GASTO_DO_AGENTE[a]));
  let maior: number | null = null;
  for (const tipo of tipos) {
    const custo = custoPorTrabalho[tipo];
    if (custo === undefined || gasto[tipo] <= 0) continue;
    const porCredito = custo / gasto[tipo];
    if (maior === null || porCredito > maior) maior = porCredito;
  }
  return maior;
}

function simular(precoCentavos: number, creditos: number, infraCentavos: number, oferta: BaseDaOferta, opcoes: OpcoesDaSimulacao = {}): SimulacaoDeMargem {
  const { custos } = oferta;
  const taxaCentavos = Math.round((precoCentavos * custos.taxaPagamentoPercentual) / 100);
  const impostoCentavos = Math.round((precoCentavos * custos.impostoPercentual) / 100);
  const tetoIaCentavos = Math.round(creditos * oferta.fatorTetoCentavosPorCredito);
  const custoPorTrabalho = opcoes.custoPorTrabalhoCentavos ?? custos.custoPorTrabalhoCentavos;
  const porCredito = opcoes.agentes && custoPorTrabalho && oferta.gastoPorTrabalho ? custoPorCreditoDosAgentes(opcoes.agentes, oferta.gastoPorTrabalho, custoPorTrabalho) : null;
  const piorCasoIa = porCredito === null ? tetoIaCentavos : Math.min(tetoIaCentavos, creditos * porCredito);
  const custoCheio = Math.min(creditos * custos.custoTipicoPorCreditoCentavos, tetoIaCentavos);
  const custoTipico = (custoCheio * custos.usoTipicoPercentual) / 100;
  const fixo = taxaCentavos + impostoCentavos + infraCentavos;
  const cenario = (custoIa: number): CenarioDeMargem => {
    const custoIaCentavos = Math.round(custoIa);
    const sobraCentavos = precoCentavos - fixo - custoIaCentavos;
    return { custoIaCentavos, sobraCentavos, sobraPercentual: precoCentavos > 0 ? (sobraCentavos / precoCentavos) * 100 : null };
  };
  return {
    precoCentavos,
    creditos,
    tetoIaCentavos,
    taxaCentavos,
    impostoCentavos,
    infraCentavos,
    tipico: cenario(custoTipico),
    usoTotal: cenario(custoCheio),
    piorCaso: cenario(piorCasoIa),
  };
}

export function simularPlano(plano: { precoCentavos: number; creditosMes: number }, oferta: BaseDaOferta, opcoes: OpcoesDaSimulacao = {}): SimulacaoDeMargem {
  return simular(plano.precoCentavos, plano.creditosMes, oferta.custos.infraCentavosPorLoja, oferta, opcoes);
}

export function simularPacote(pacote: { precoCentavos: number; creditos: number }, oferta: BaseDaOferta): SimulacaoDeMargem {
  return simular(pacote.precoCentavos, pacote.creditos, 0, oferta);
}

export function reaisDeCentavos(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}
