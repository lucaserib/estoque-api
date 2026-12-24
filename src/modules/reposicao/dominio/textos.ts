import type { Atraso, SituacaoPrazo } from "./dataLimite";
import { diaComSemana, diaCurto, diasEntre, type Dia } from "./dias";

export type SituacaoDoEnvio = "A_AGENDAR" | "AGENDADO" | "A_CAMINHO" | "RECEBENDO" | "DISPONIVEL" | "CANCELADO";

export const ROTULO_DA_SITUACAO_DO_ENVIO: Record<SituacaoDoEnvio, string> = {
  A_AGENDAR: "Para agendar",
  AGENDADO: "Agendado",
  A_CAMINHO: "A caminho",
  RECEBENDO: "Recebendo",
  DISPONIVEL: "Chegou",
  CANCELADO: "Cancelado",
};

export const ROTULO_DA_SITUACAO_DO_PRAZO: Record<SituacaoPrazo, string> = {
  EM_DIA: "Em dia",
  ESTA_SEMANA: "Esta semana",
  AGIR_HOJE: "Agir hoje",
  ATRASADO: "Atrasado",
};

export function semPontoDuplo(texto: string): string {
  return texto.replace(/(?<!\.)\.{2}(?!\.)/g, ".");
}

export function emUnidades(quantidade: number): string {
  return `${quantidade.toLocaleString("pt-BR")} un.`;
}

export function emProdutos(quantidade: number): string {
  return quantidade === 1 ? "1 produto" : `${quantidade} produtos`;
}

export function emDias(quantidade: number): string {
  return quantidade === 1 ? "1 dia" : `${quantidade} dias`;
}

export function emReais(centavos: number): string {
  return (centavos / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function porDia(venda: number): string {
  const arredondada = venda >= 10 ? Math.round(venda) : Math.round(venda * 10) / 10;
  return `${arredondada.toLocaleString("pt-BR")} por dia`;
}

export interface ItemEmTexto {
  nome: string;
  sku: string;
  quantidade: number;
}

export function linhaDoItem(item: ItemEmTexto): string {
  return `${item.nome} (${item.sku}): ${emUnidades(item.quantidade)}`.slice(0, 300);
}

export interface EnvioEmTexto {
  situacao: SituacaoDoEnvio;
  agendarAte: Dia;
  dataAgendada?: Dia | null;
  dataDespacho?: Dia | null;
  chegadaPrevista?: Dia | null;
  recebidoEm?: Dia | null;
  produtos: number;
  unidades: number;
}

export function tituloDoEnvio(envio: EnvioEmTexto): string {
  const carga = `${emProdutos(envio.produtos)}, ${emUnidades(envio.unidades)}`;
  if (envio.situacao === "AGENDADO" && envio.dataAgendada) return `Envio ao Full agendado para ${diaCurto(envio.dataAgendada)}: ${carga}`;
  if ((envio.situacao === "A_CAMINHO" || envio.situacao === "RECEBENDO") && envio.chegadaPrevista) return `Envio ao Full a caminho, chega até ${diaCurto(envio.chegadaPrevista)}: ${carga}`;
  if (envio.situacao === "DISPONIVEL") return `Envio ao Full recebido${envio.recebidoEm ? ` em ${diaCurto(envio.recebidoEm)}` : ""}: ${carga}`;
  if (envio.situacao === "CANCELADO") return `Envio ao Full cancelado: ${carga}`;
  return `Agendar envio ao Full até ${diaCurto(envio.agendarAte)}: ${carga}`;
}

export function fraseDaRuptura(rupturas: Dia[]): string {
  if (rupturas.length === 0) return "";
  const primeira = rupturas.reduce((a, b) => (a <= b ? a : b));
  const naPrimeira = rupturas.filter((r) => r === primeira).length;
  const quem = naPrimeira === 1 ? "1 produto zera" : `${naPrimeira} produtos zeram`;
  return `Sem isso, ${quem} no Full a partir de ${diaComSemana(primeira)}.`;
}

export interface DescricaoDoEnvio {
  contaMl: string | null;
  agendarAte: Dia;
  despacharAte: Dia;
  disponivelAte: Dia;
  itens: Array<ItemEmTexto & { ruptura: Dia }>;
  tambemVale: Array<ItemEmTexto & { agendarAte: Dia }>;
}

export function descricaoDoEnvio(envio: DescricaoDoEnvio): string {
  const unidades = envio.itens.reduce((total, item) => total + item.quantidade, 0);
  const linhas = [
    `${emProdutos(envio.itens.length)}, ${emUnidades(unidades)}${envio.contaMl ? ` · Conta ML ${envio.contaMl}` : ""}`,
    `Agendar até ${diaComSemana(envio.agendarAte)} · Despachar até ${diaComSemana(envio.despacharAte)} · Chega até ${diaComSemana(envio.disponivelAte)}`,
    fraseDaRuptura(envio.itens.map((i) => i.ruptura)),
    "O Beto organiza e acompanha. Quem cria o envio e marca a data no painel do Mercado Livre é você.",
  ];
  if (envio.tambemVale.length > 0) {
    linhas.push("", "Também vale incluir, para aproveitar a viagem:", ...envio.tambemVale.map((item) => `- ${linhaDoItem(item)}, limite ${diaComSemana(item.agendarAte)}`));
  }
  return linhas.filter((linha, indice) => linha !== "" || indice > 0).join("\n");
}

export interface RetratoDoItem {
  vendaDia: number;
  saldoFull: number;
}

export function motivoDaMudanca(antes: RetratoDoItem | null, depois: RetratoDoItem | null, prazosMudaram: boolean, antecipado: boolean, onde: string = " no Full"): string {
  if (prazosMudaram) return "os prazos da loja mudaram";
  if (!antes || !depois) return "a lista de produtos mudou";
  const variacao = antes.vendaDia > 0 ? Math.abs(depois.vendaDia - antes.vendaDia) / antes.vendaDia : depois.vendaDia > 0 ? 1 : 0;
  if (variacao >= 0.05 && porDia(antes.vendaDia) !== porDia(depois.vendaDia)) {
    return `a venda ${depois.vendaDia > antes.vendaDia ? "subiu" : "caiu"} de ${porDia(antes.vendaDia).replace(" por dia", "")} para ${porDia(depois.vendaDia)}`;
  }
  return antecipado ? `o estoque${onde} caiu mais rápido que o previsto` : `o estoque${onde} durou mais que o previsto`;
}

export function comentarioDeMudancaDePrazo(de: Dia, para: Dia, motivo: string): string {
  const sentido = para < de ? "antecipado" : "adiado";
  return `Prazo ${sentido} de ${diaCurto(de)} para ${diaCurto(para)}: ${motivo}.`;
}

export function fraseDoAtraso(atraso: Pick<Atraso, "diasSemEstoque" | "unidadesPerdidas" | "valorPerdidoCentavos">): string {
  if (atraso.diasSemEstoque <= 0) return "A folga ainda cobre: não deve faltar estoque.";
  const valor = atraso.valorPerdidoCentavos !== null && atraso.valorPerdidoCentavos > 0 ? `, perto de ${emReais(atraso.valorPerdidoCentavos)}` : "";
  return semPontoDuplo(`Fica ${emDias(atraso.diasSemEstoque)} sem estoque e deixa de vender ${emUnidades(atraso.unidadesPerdidas)}${valor}.`);
}

export function fraseDoLimite(hoje: Dia, limite: Dia): string {
  const dias = diasEntre(hoje, limite);
  if (dias < 0) return `venceu ${diaComSemana(limite, "longa")}`;
  if (dias === 0) return "até hoje";
  if (dias === 1) return `até amanhã, ${diaComSemana(limite, "longa")}`;
  return `até ${diaComSemana(limite, "longa")}`;
}

export interface PontoEmTexto {
  ponto: "HOJE" | "COMPRAR_ATE" | "AGENDAR_ATE" | "DESPACHAR_ATE" | "DISPONIVEL_ATE" | "ACABA";
  dia: Dia;
  rotulo: string;
  data: string;
  frase: string;
}

export interface PrazoEmTexto {
  acao: "COMPRAR" | "AGENDAR_ENVIO" | null;
  acaoTexto: string | null;
  agirAte: Dia | null;
  agirAteTexto: string | null;
  situacao: SituacaoPrazo | null;
  situacaoTexto: string | null;
  aproximada: boolean;
  motivoDaConfianca: string | null;
  consequencia: string | null;
  atraso: string | null;
  linhaDoTempo: PontoEmTexto[];
}

const ROTULO_DO_PONTO: Record<PontoEmTexto["ponto"], string> = {
  HOJE: "Hoje",
  COMPRAR_ATE: "Comprar até",
  AGENDAR_ATE: "Agendar até",
  DESPACHAR_ATE: "Despachar até",
  DISPONIVEL_ATE: "Disponível até",
  ACABA: "Acaba",
};

const FRASE_DO_PONTO: Record<PontoEmTexto["ponto"], string> = {
  HOJE: "O estoque e a venda de hoje são o ponto de partida da conta.",
  COMPRAR_ATE: "Último dia para fazer o pedido e o fornecedor entregar a tempo, com a folga.",
  AGENDAR_ATE: "Último dia para criar o envio e pedir a agenda no painel do Mercado Livre.",
  DESPACHAR_ATE: "Último dia para a carga sair do galpão.",
  DISPONIVEL_ATE: "O estoque precisa estar liberado no Full neste dia, com a folga antes de acabar.",
  ACABA: "Sem agir, é o primeiro dia em que o estoque não cobre a venda.",
};

export interface PrazoParaTexto {
  acao: "COMPRAR" | "AGENDAR_ENVIO" | null;
  agirAte: Dia | null;
  situacao: SituacaoPrazo | null;
  confianca: "FIRME" | "APROXIMADA" | null;
  motivoDaConfianca: string | null;
  envio: { ruptura: Dia; atraso: Pick<Atraso, "diasSemEstoque" | "unidadesPerdidas" | "valorPerdidoCentavos"> | null } | null;
  compra: { ruptura: Dia; motivo: "RUPTURA_NO_GALPAO" | "ENVIO_AO_FULL"; atraso: Pick<Atraso, "diasSemEstoque" | "unidadesPerdidas" | "valorPerdidoCentavos"> | null } | null;
  linhaDoTempo: Array<{ ponto: PontoEmTexto["ponto"]; dia: Dia }>;
}

export function descreverPrazo(prazo: PrazoParaTexto, hoje: Dia): PrazoEmTexto {
  const aproximada = prazo.confianca === "APROXIMADA";
  let consequencia: string | null = null;
  let atraso: string | null = null;
  if (prazo.acao === "AGENDAR_ENVIO" && prazo.envio) {
    consequencia = `Senão zera no Full a partir de ${diaComSemana(prazo.envio.ruptura, "longa")}.`;
    atraso = prazo.envio.atraso ? `Mesmo agendando hoje: ${fraseDoAtraso(prazo.envio.atraso)}` : null;
  } else if (prazo.acao === "COMPRAR" && prazo.compra) {
    consequencia =
      prazo.compra.motivo === "ENVIO_AO_FULL"
        ? `Senão o galpão não tem o que mandar e o Full zera a partir de ${diaComSemana(prazo.compra.ruptura, "longa")}.`
        : `Senão fica sem estoque a partir de ${diaComSemana(prazo.compra.ruptura, "longa")}.`;
    atraso = prazo.compra.atraso ? `Mesmo comprando hoje: ${fraseDoAtraso(prazo.compra.atraso)}` : null;
  }
  return {
    acao: prazo.acao,
    acaoTexto: prazo.acao === "COMPRAR" ? "comprar" : prazo.acao === "AGENDAR_ENVIO" ? "agendar envio" : null,
    agirAte: prazo.agirAte,
    agirAteTexto: prazo.agirAte ? (aproximada ? `perto de ${diaComSemana(prazo.agirAte, "longa")}` : fraseDoLimite(hoje, prazo.agirAte)) : null,
    situacao: prazo.situacao,
    situacaoTexto: prazo.situacao ? ROTULO_DA_SITUACAO_DO_PRAZO[prazo.situacao] : null,
    aproximada,
    motivoDaConfianca: prazo.motivoDaConfianca,
    consequencia,
    atraso,
    linhaDoTempo: prazo.linhaDoTempo.map((ponto) => ({
      ...ponto,
      rotulo: ROTULO_DO_PONTO[ponto.ponto],
      data: ponto.ponto === "HOJE" ? diaComSemana(ponto.dia) : diaComSemana(ponto.dia),
      frase: FRASE_DO_PONTO[ponto.ponto],
    })),
  };
}
