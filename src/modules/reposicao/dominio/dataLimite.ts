import { avancarParaDespacho, diaDe, diasEntre, maiorDia, recuarParaDespacho, somarDias, type Dia } from "./dias";

export type ModoEnvio = "COLETA" | "ENTREGA_PROPRIA";

export interface PrazosDaLoja {
  diasAgenda: number;
  diasTransporte: number;
  diasRecebimento: number;
  diasFolga: number;
  coberturaFullDias: number;
  diasDeDespacho: number[];
  modoEnvio: ModoEnvio;
}

export const PRAZOS_PADRAO: PrazosDaLoja = {
  diasAgenda: 2,
  diasTransporte: 1,
  diasRecebimento: 3,
  diasFolga: 2,
  coberturaFullDias: 30,
  diasDeDespacho: [1, 2, 3, 4, 5, 6],
  modoEnvio: "COLETA",
};

export const HORIZONTE_DIAS = 120;
export const VENDA_MINIMA_PARA_DATA_FIRME = 5;
export const DIAS_PARA_ESTA_SEMANA = 7;
const TOLERANCIA = 1e-9;

export type SituacaoPrazo = "EM_DIA" | "ESTA_SEMANA" | "AGIR_HOJE" | "ATRASADO";
export type Confianca = "FIRME" | "APROXIMADA";
export type AcaoDoPrazo = "COMPRAR" | "AGENDAR_ENVIO";

export interface Chegada {
  dia: Dia;
  unidades: number;
}

export interface Projecao {
  hoje: Dia;
  vendaDia: number;
  ruptura: Dia | null;
  disponivelNoDia: number[];
}

export function projetarSaldo(entrada: { hoje: Dia; saldo: number; vendaDia: number; chegadas: Chegada[]; horizonteDias?: number }): Projecao {
  const horizonte = entrada.horizonteDias ?? HORIZONTE_DIAS;
  const chegadasPorIndice = new Map<number, number>();
  for (const chegada of entrada.chegadas) {
    if (chegada.unidades <= 0) continue;
    const indice = Math.max(0, diasEntre(entrada.hoje, chegada.dia));
    chegadasPorIndice.set(indice, (chegadasPorIndice.get(indice) ?? 0) + chegada.unidades);
  }
  const venda = Math.max(0, entrada.vendaDia);
  const disponivelNoDia: number[] = [];
  let saldo = Math.max(0, entrada.saldo);
  let ruptura: Dia | null = null;
  for (let indice = 0; indice <= horizonte; indice++) {
    const disponivel = saldo + (chegadasPorIndice.get(indice) ?? 0);
    disponivelNoDia.push(disponivel);
    if (ruptura === null && venda > 0 && disponivel + TOLERANCIA < venda) ruptura = somarDias(entrada.hoje, indice);
    saldo = Math.max(0, disponivel - venda);
  }
  return { hoje: entrada.hoje, vendaDia: venda, ruptura, disponivelNoDia };
}

function disponivelEm(projecao: Projecao, dia: Dia): number {
  const indice = Math.min(projecao.disponivelNoDia.length - 1, Math.max(0, diasEntre(projecao.hoje, dia)));
  return projecao.disponivelNoDia[indice] ?? 0;
}

function perdidasAte(projecao: Projecao, voltaEm: Dia): number {
  if (!projecao.ruptura) return 0;
  const inicio = Math.max(0, diasEntre(projecao.hoje, projecao.ruptura));
  const fim = Math.min(projecao.disponivelNoDia.length, Math.max(0, diasEntre(projecao.hoje, voltaEm)));
  let total = 0;
  for (let indice = inicio; indice < fim; indice++) total += Math.max(0, projecao.vendaDia - projecao.disponivelNoDia[indice]);
  return Math.round(total);
}

export function situacaoDoLimite(hoje: Dia, limite: Dia): SituacaoPrazo {
  const dias = diasEntre(hoje, limite);
  if (dias < 0) return "ATRASADO";
  if (dias <= 1) return "AGIR_HOJE";
  if (dias <= DIAS_PARA_ESTA_SEMANA) return "ESTA_SEMANA";
  return "EM_DIA";
}

function confiancaDe(vendidas30: number): Confianca {
  return vendidas30 < VENDA_MINIMA_PARA_DATA_FIRME ? "APROXIMADA" : "FIRME";
}

function situacaoComConfianca(hoje: Dia, limite: Dia, confianca: Confianca): SituacaoPrazo {
  const situacao = situacaoDoLimite(hoje, limite);
  if (confianca === "APROXIMADA" && (situacao === "ATRASADO" || situacao === "AGIR_HOJE")) return "ESTA_SEMANA";
  return situacao;
}

export interface Atraso {
  diasSemEstoque: number;
  unidadesPerdidas: number;
  valorPerdidoCentavos: number | null;
  voltaEm: Dia;
}

function atrasoDe(projecao: Projecao, voltaEm: Dia, precoMedioCentavos: number | null): Atraso {
  const diasSemEstoque = projecao.ruptura ? Math.max(0, diasEntre(projecao.ruptura, voltaEm)) : 0;
  const unidadesPerdidas = diasSemEstoque > 0 ? perdidasAte(projecao, voltaEm) : 0;
  return {
    diasSemEstoque,
    unidadesPerdidas,
    valorPerdidoCentavos: precoMedioCentavos === null ? null : Math.round(unidadesPerdidas * precoMedioCentavos),
    voltaEm,
  };
}

export interface PlanoEnvio {
  ruptura: Dia;
  disponivelAte: Dia;
  despacharAte: Dia;
  agendarAte: Dia;
  chegadaPrevista: Dia;
  necessidade: number;
  quantidade: number;
  faltaNoGalpao: number;
  situacao: SituacaoPrazo;
  confianca: Confianca;
  atraso: Atraso | null;
}

export interface PlanoCompra {
  comprarAte: Dia;
  motivo: "RUPTURA_NO_GALPAO" | "ENVIO_AO_FULL";
  ruptura: Dia;
  unidadesEmFalta: number;
  situacao: SituacaoPrazo;
  confianca: Confianca;
  atraso: Atraso | null;
}

export type PontoDaLinhaDoTempo = "HOJE" | "COMPRAR_ATE" | "AGENDAR_ATE" | "DESPACHAR_ATE" | "DISPONIVEL_ATE" | "ACABA";

export interface DataLimite {
  vendaDiaFull: number;
  vendaDiaGalpao: number;
  rupturaFull: Dia | null;
  rupturaGalpao: Dia | null;
  envio: PlanoEnvio | null;
  compra: PlanoCompra | null;
  acao: AcaoDoPrazo | null;
  agirAte: Dia | null;
  situacao: SituacaoPrazo | null;
  confianca: Confianca | null;
  motivoDaConfianca: string | null;
  linhaDoTempo: Array<{ ponto: PontoDaLinhaDoTempo; dia: Dia }>;
}

export interface ProdutoParaPrazo {
  produtoId: string;
  ehKit: boolean;
  componentes: Array<{ produtoId: string; quantidade: number }>;
  temFull: boolean;
  saldoFull: number;
  saldoGalpao: number;
  vendaDiaFull: number;
  vendaDiaGalpao: number;
  vendidas30Full: number;
  vendidas30Galpao: number;
  chegadasFull: Chegada[];
  chegadasGalpao: Chegada[];
  prazoFornecedorDias: number;
  estoqueSeguranca: number;
  multiploCaixa: number;
  precoMedioCentavos: number | null;
}

export function diasDoDespachoAoDisponivel(prazos: PrazosDaLoja): number {
  return Math.max(0, prazos.diasTransporte) + Math.max(0, prazos.diasRecebimento);
}

export function chegadaDoEnvio(prazos: PrazosDaLoja, datas: { dataDespacho?: Dia | null; dataAgendada?: Dia | null }): Dia | null {
  if (datas.dataDespacho) return somarDias(datas.dataDespacho, diasDoDespachoAoDisponivel(prazos));
  if (!datas.dataAgendada) return null;
  return somarDias(datas.dataAgendada, prazos.modoEnvio === "ENTREGA_PROPRIA" ? Math.max(0, prazos.diasRecebimento) : diasDoDespachoAoDisponivel(prazos));
}

export function primeiroDespachoPossivel(hoje: Dia, prazos: PrazosDaLoja, aPartirDe: Dia = hoje): Dia {
  return avancarParaDespacho(maiorDia(somarDias(hoje, Math.max(0, prazos.diasAgenda)), aPartirDe), prazos.diasDeDespacho);
}

interface NecessidadeDeEnvio {
  projecao: Projecao;
  ruptura: Dia;
  disponivelAte: Dia;
  despacharAte: Dia;
  agendarAte: Dia;
  chegadaPrevista: Dia;
  necessidade: number;
  confianca: Confianca;
  atrasado: boolean;
}

function necessidadeDeEnvio(produto: ProdutoParaPrazo, hoje: Dia, prazos: PrazosDaLoja): NecessidadeDeEnvio | null {
  if (!produto.temFull || produto.vendaDiaFull <= 0) return null;
  const projecao = projetarSaldo({ hoje, saldo: produto.saldoFull, vendaDia: produto.vendaDiaFull, chegadas: produto.chegadasFull });
  if (!projecao.ruptura) return null;
  const disponivelAte = somarDias(projecao.ruptura, -Math.max(0, prazos.diasFolga));
  const despacharAte = recuarParaDespacho(somarDias(disponivelAte, -diasDoDespachoAoDisponivel(prazos)), prazos.diasDeDespacho);
  const agendarAte = somarDias(despacharAte, -Math.max(0, prazos.diasAgenda));
  const atrasado = agendarAte < hoje;
  const despacho = atrasado ? primeiroDespachoPossivel(hoje, prazos) : despacharAte;
  const chegadaPrevista = somarDias(despacho, diasDoDespachoAoDisponivel(prazos));
  const alvo = Math.max(0, prazos.coberturaFullDias) * produto.vendaDiaFull;
  const necessidade = Math.max(0, Math.ceil(alvo - disponivelEm(projecao, chegadaPrevista) - TOLERANCIA));
  if (necessidade <= 0) return null;
  return { projecao, ruptura: projecao.ruptura, disponivelAte, despacharAte, agendarAte, chegadaPrevista, necessidade, confianca: confiancaDe(produto.vendidas30Full), atrasado };
}

export function sobraDoGalpao(produto: Pick<ProdutoParaPrazo, "saldoGalpao" | "vendaDiaGalpao" | "estoqueSeguranca" | "prazoFornecedorDias" | "chegadasGalpao">, hoje: Dia): number {
  const proxima = produto.chegadasGalpao
    .filter((c) => c.unidades > 0 && c.dia >= hoje)
    .map((c) => c.dia)
    .sort()[0];
  const diasAteACompra = proxima ? diasEntre(hoje, proxima) : Math.max(0, produto.prazoFornecedorDias);
  const reserva = Math.max(0, produto.vendaDiaGalpao) * diasAteACompra + Math.max(0, produto.estoqueSeguranca);
  return Math.max(0, Math.floor(produto.saldoGalpao - reserva + TOLERANCIA));
}

export function quantidadeDoEnvio(necessidade: number, sobra: number, multiplo: number): { quantidade: number; falta: number } {
  const caixa = multiplo > 1 ? Math.floor(multiplo) : 1;
  const desejada = caixa > 1 ? Math.ceil(necessidade / caixa) * caixa : necessidade;
  const emCaixas = caixa > 1 ? Math.floor(sobra / caixa) * caixa : sobra;
  const possivel = emCaixas > 0 ? emCaixas : sobra;
  const quantidade = Math.max(0, Math.min(desejada, possivel));
  return { quantidade, falta: Math.max(0, necessidade - quantidade) };
}

interface FaltaParaEnvio {
  despacharAte: Dia;
  unidades: number;
  confianca: Confianca;
  projecaoFull: Projecao;
  precoMedioCentavos: number | null;
}

function vendaDoGalpao(produto: ProdutoParaPrazo): { vendaDia: number; vendidas30: number } {
  if (produto.temFull) return { vendaDia: produto.vendaDiaGalpao, vendidas30: produto.vendidas30Galpao };
  return { vendaDia: produto.vendaDiaGalpao + produto.vendaDiaFull, vendidas30: produto.vendidas30Galpao + produto.vendidas30Full };
}

interface CandidatoDeCompra {
  comprarAte: Dia;
  motivo: PlanoCompra["motivo"];
  ruptura: Dia;
  unidadesEmFalta: number;
  confianca: Confianca;
  atraso: () => Atraso;
}

function planoDeCompra(produto: ProdutoParaPrazo, hoje: Dia, prazos: PrazosDaLoja, faltas: FaltaParaEnvio[], projecaoGalpao: Projecao | null): PlanoCompra | null {
  if (produto.ehKit) return null;
  const antecedencia = Math.max(0, produto.prazoFornecedorDias) + Math.max(0, prazos.diasFolga);
  const chegadaDaCompra = somarDias(hoje, Math.max(0, produto.prazoFornecedorDias));
  const candidatos: CandidatoDeCompra[] = [];
  if (projecaoGalpao?.ruptura) {
    const galpao = vendaDoGalpao(produto);
    candidatos.push({
      comprarAte: somarDias(projecaoGalpao.ruptura, -antecedencia),
      motivo: "RUPTURA_NO_GALPAO",
      ruptura: projecaoGalpao.ruptura,
      unidadesEmFalta: 0,
      confianca: confiancaDe(galpao.vendidas30),
      atraso: () => atrasoDe(projecaoGalpao, chegadaDaCompra, produto.precoMedioCentavos),
    });
  }
  for (const falta of faltas) {
    if (!falta.projecaoFull.ruptura) continue;
    const projecaoFull = falta.projecaoFull;
    candidatos.push({
      comprarAte: somarDias(falta.despacharAte, -antecedencia),
      motivo: "ENVIO_AO_FULL",
      ruptura: falta.projecaoFull.ruptura,
      unidadesEmFalta: falta.unidades,
      confianca: falta.confianca,
      atraso: () => atrasoDe(projecaoFull, somarDias(primeiroDespachoPossivel(hoje, prazos, chegadaDaCompra), diasDoDespachoAoDisponivel(prazos)), falta.precoMedioCentavos),
    });
  }
  if (candidatos.length === 0) return null;
  const ordenar = (lista: CandidatoDeCompra[]) => [...lista].sort((a, b) => a.comprarAte.localeCompare(b.comprarAte))[0];
  const firmes = candidatos.filter((c) => c.confianca === "FIRME");
  const escolhido = ordenar(firmes.length > 0 ? firmes : candidatos);
  const situacao = situacaoComConfianca(hoje, escolhido.comprarAte, escolhido.confianca);
  const unidadesEmFalta = candidatos.filter((c) => c.motivo === "ENVIO_AO_FULL").reduce((total, c) => total + c.unidadesEmFalta, 0);
  return {
    comprarAte: escolhido.comprarAte,
    motivo: escolhido.motivo,
    ruptura: escolhido.ruptura,
    unidadesEmFalta,
    situacao,
    confianca: escolhido.confianca,
    atraso: situacao === "ATRASADO" ? escolhido.atraso() : null,
  };
}

const TEXTO_APROXIMADA = `Data aproximada: vendeu menos de ${VENDA_MINIMA_PARA_DATA_FIRME} unidades em 30 dias, pouco para prever o dia certo.`;

function montarLimite(produto: ProdutoParaPrazo, hoje: Dia, envio: PlanoEnvio | null, compra: PlanoCompra | null, rupturaFull: Dia | null, rupturaGalpao: Dia | null): DataLimite {
  const galpao = vendaDoGalpao(produto);
  const opcoes: Array<{ acao: AcaoDoPrazo; dia: Dia; situacao: SituacaoPrazo; confianca: Confianca }> = [];
  if (compra) opcoes.push({ acao: "COMPRAR", dia: compra.comprarAte, situacao: compra.situacao, confianca: compra.confianca });
  if (envio) opcoes.push({ acao: "AGENDAR_ENVIO", dia: envio.agendarAte, situacao: envio.situacao, confianca: envio.confianca });
  const firmes = opcoes.filter((o) => o.confianca === "FIRME");
  const principal = [...(firmes.length > 0 ? firmes : opcoes)].sort((a, b) => a.dia.localeCompare(b.dia) || (a.acao === "COMPRAR" ? -1 : 1))[0] ?? null;
  const linhaDoTempo: DataLimite["linhaDoTempo"] = [{ ponto: "HOJE", dia: hoje }];
  if (compra) linhaDoTempo.push({ ponto: "COMPRAR_ATE", dia: compra.comprarAte });
  if (envio) {
    linhaDoTempo.push({ ponto: "AGENDAR_ATE", dia: envio.agendarAte }, { ponto: "DESPACHAR_ATE", dia: envio.despacharAte }, { ponto: "DISPONIVEL_ATE", dia: envio.disponivelAte });
  }
  const acaba = envio?.ruptura ?? compra?.ruptura ?? null;
  if (acaba) linhaDoTempo.push({ ponto: "ACABA", dia: acaba });
  const aproximada = principal?.confianca === "APROXIMADA";
  return {
    vendaDiaFull: produto.temFull ? produto.vendaDiaFull : 0,
    vendaDiaGalpao: galpao.vendaDia,
    rupturaFull,
    rupturaGalpao,
    envio,
    compra,
    acao: principal?.acao ?? null,
    agirAte: principal ? (aproximada ? maiorDia(principal.dia, somarDias(hoje, 2)) : principal.dia) : null,
    situacao: principal?.situacao ?? null,
    confianca: principal?.confianca ?? null,
    motivoDaConfianca: aproximada ? TEXTO_APROXIMADA : null,
    linhaDoTempo,
  };
}

export function calcularPrazosDaConta(produtos: ProdutoParaPrazo[], agora: Date, prazos: PrazosDaLoja = PRAZOS_PADRAO): Map<string, DataLimite> {
  const hoje = diaDe(agora);
  const porId = new Map(produtos.map((p) => [p.produtoId, p]));
  const sobras = new Map<string, number>();
  for (const produto of produtos) if (!produto.ehKit) sobras.set(produto.produtoId, sobraDoGalpao(produto, hoje));

  const necessidades = produtos
    .map((produto) => ({ produto, necessidade: necessidadeDeEnvio(produto, hoje, prazos) }))
    .filter((n): n is { produto: ProdutoParaPrazo; necessidade: NecessidadeDeEnvio } => n.necessidade !== null)
    .sort((a, b) => a.necessidade.despacharAte.localeCompare(b.necessidade.despacharAte) || a.produto.produtoId.localeCompare(b.produto.produtoId));

  const envios = new Map<string, PlanoEnvio>();
  const faltas = new Map<string, FaltaParaEnvio[]>();
  const rupturasFull = new Map<string, Dia>();
  for (const { produto, necessidade } of necessidades) {
    rupturasFull.set(produto.produtoId, necessidade.ruptura);
    const partes = produto.ehKit ? produto.componentes.filter((c) => c.quantidade > 0 && porId.has(c.produtoId)) : [{ produtoId: produto.produtoId, quantidade: 1 }];
    const sobra = partes.length === 0 ? 0 : Math.min(...partes.map((c) => Math.floor((sobras.get(c.produtoId) ?? 0) / c.quantidade)));
    const { quantidade, falta } = quantidadeDoEnvio(necessidade.necessidade, sobra, produto.ehKit ? 1 : produto.multiploCaixa);
    for (const parte of partes) {
      sobras.set(parte.produtoId, Math.max(0, (sobras.get(parte.produtoId) ?? 0) - quantidade * parte.quantidade));
      if (falta <= 0) continue;
      const lista = faltas.get(parte.produtoId) ?? [];
      lista.push({ despacharAte: necessidade.despacharAte, unidades: falta * parte.quantidade, confianca: necessidade.confianca, projecaoFull: necessidade.projecao, precoMedioCentavos: produto.precoMedioCentavos });
      faltas.set(parte.produtoId, lista);
    }
    const situacao = situacaoComConfianca(hoje, necessidade.agendarAte, necessidade.confianca);
    envios.set(produto.produtoId, {
      ruptura: necessidade.ruptura,
      disponivelAte: necessidade.disponivelAte,
      despacharAte: necessidade.despacharAte,
      agendarAte: necessidade.agendarAte,
      chegadaPrevista: necessidade.chegadaPrevista,
      necessidade: necessidade.necessidade,
      quantidade,
      faltaNoGalpao: falta,
      situacao,
      confianca: necessidade.confianca,
      atraso: situacao === "ATRASADO" ? atrasoDe(necessidade.projecao, necessidade.chegadaPrevista, produto.precoMedioCentavos) : null,
    });
  }

  const resultado = new Map<string, DataLimite>();
  for (const produto of produtos) {
    const galpao = vendaDoGalpao(produto);
    const projecaoGalpao = !produto.ehKit && galpao.vendaDia > 0 ? projetarSaldo({ hoje, saldo: produto.saldoGalpao, vendaDia: galpao.vendaDia, chegadas: produto.chegadasGalpao }) : null;
    const rupturaFull =
      rupturasFull.get(produto.produtoId) ??
      (produto.temFull && produto.vendaDiaFull > 0 ? projetarSaldo({ hoje, saldo: produto.saldoFull, vendaDia: produto.vendaDiaFull, chegadas: produto.chegadasFull }).ruptura : null);
    const compra = planoDeCompra(produto, hoje, prazos, faltas.get(produto.produtoId) ?? [], projecaoGalpao);
    resultado.set(produto.produtoId, montarLimite(produto, hoje, envios.get(produto.produtoId) ?? null, compra, rupturaFull, projecaoGalpao?.ruptura ?? null));
  }
  return resultado;
}

export function calcularDataLimite(produto: ProdutoParaPrazo, agora: Date, prazos: PrazosDaLoja = PRAZOS_PADRAO): DataLimite {
  return calcularPrazosDaConta([produto], agora, prazos).get(produto.produtoId) as DataLimite;
}

export function conferirChegadaNoFull(
  entrada: Pick<ProdutoParaPrazo, "saldoFull" | "vendaDiaFull" | "chegadasFull" | "precoMedioCentavos">,
  hoje: Dia,
  chegada: Dia
): (Atraso & { ruptura: Dia }) | null {
  if (entrada.vendaDiaFull <= 0) return null;
  const projecao = projetarSaldo({ hoje, saldo: entrada.saldoFull, vendaDia: entrada.vendaDiaFull, chegadas: entrada.chegadasFull });
  if (!projecao.ruptura || projecao.ruptura >= chegada) return null;
  return { ...atrasoDe(projecao, chegada, entrada.precoMedioCentavos), ruptura: projecao.ruptura };
}

export function datasParaRuptura(ruptura: Dia, prazos: PrazosDaLoja): { ruptura: Dia; disponivelAte: Dia; despacharAte: Dia; agendarAte: Dia } {
  const disponivelAte = somarDias(ruptura, -Math.max(0, prazos.diasFolga));
  const despacharAte = recuarParaDespacho(somarDias(disponivelAte, -diasDoDespachoAoDisponivel(prazos)), prazos.diasDeDespacho);
  return { ruptura, disponivelAte, despacharAte, agendarAte: somarDias(despacharAte, -Math.max(0, prazos.diasAgenda)) };
}
