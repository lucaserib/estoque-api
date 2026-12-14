import { z } from "zod";
import { Prisma, type TabelaPrecosIa } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { COTACAO_DOLAR_PADRAO, modeloPrincipal, modeloRapido } from "./config";
import type { UsoTokens } from "./uso";

export const MICRO_POR_CENTAVO = 1_000_000;
const CACHE_MS = 60_000;

const precoPositivo = z.number().finite().min(0, "Preço não pode ser negativo.");

const faixaLongaSchema = z.object({
  acimaDeTokens: z.number().int().positive("Informe a partir de quantos tokens vale a faixa longa."),
  entrada: precoPositivo,
  saida: precoPositivo,
  cacheLeitura: precoPositivo,
  cacheEscrita: precoPositivo,
});

export const precoModeloSchema = z.object({
  entrada: precoPositivo,
  saida: precoPositivo,
  cacheLeitura: precoPositivo,
  cacheEscrita: precoPositivo,
  longo: faixaLongaSchema.optional(),
});

export const tabelaPrecosSchema = z.object({
  modelos: z.record(z.string().trim().min(1).max(80), precoModeloSchema),
  cotacaoDolar: z.number().finite().positive("A cotação precisa ser maior que zero."),
  transcricaoDolarPorMinuto: z.number().finite().min(0).nullable(),
});

export type PrecoModelo = z.infer<typeof precoModeloSchema>;
export type DadosTabelaPrecos = z.infer<typeof tabelaPrecosSchema>;

export interface TabelaPrecos extends DadosTabelaPrecos {
  versao: number;
  vigenteDesde?: Date;
  criadaPor?: string;
  observacao?: string | null;
}

function numero(nome: string): number | null {
  const bruto = process.env[nome]?.trim();
  if (!bruto) return null;
  const valor = Number(bruto.replace(",", "."));
  return Number.isFinite(valor) && valor >= 0 ? valor : null;
}

function precosDoPrefixo(prefixo: string): PrecoModelo | null {
  const entrada = numero(`${prefixo}ENTRADA_MTOK`);
  const saida = numero(`${prefixo}SAIDA_MTOK`);
  const cacheLeitura = numero(`${prefixo}CACHE_LEITURA_MTOK`);
  const cacheEscrita = numero(`${prefixo}CACHE_ESCRITA_MTOK`);
  if (entrada === null || saida === null || cacheLeitura === null || cacheEscrita === null) return null;
  return { entrada, saida, cacheLeitura, cacheEscrita };
}

export function tabelaDoAmbiente(): TabelaPrecos {
  const cotacaoDolar = numero("IA_COTACAO_DOLAR") || COTACAO_DOLAR_PADRAO;
  const modelos: Record<string, PrecoModelo> = {};
  const principal = precosDoPrefixo("IA_PRECO_");
  const rapido = precosDoPrefixo("IA_PRECO_RAPIDO_");
  if (principal) modelos[modeloPrincipal()] = principal;
  if (rapido ?? principal) modelos[modeloRapido()] = (rapido ?? principal)!;
  const sttCentavos = numero("STT_PRECO_MINUTO_CENTAVOS");
  return {
    versao: 0,
    modelos,
    cotacaoDolar,
    transcricaoDolarPorMinuto: sttCentavos !== null ? sttCentavos / 100 / cotacaoDolar : null,
    criadaPor: "variáveis de ambiente",
    observacao: null,
  };
}

export function validarTabelaPrecos(dados: unknown): DadosTabelaPrecos {
  return tabelaPrecosSchema.parse(dados);
}

function deLinha(linha: TabelaPrecosIa): TabelaPrecos {
  const lido = tabelaPrecosSchema.safeParse({
    modelos: linha.modelos,
    cotacaoDolar: linha.cotacaoDolar,
    transcricaoDolarPorMinuto: linha.transcricaoDolarPorMinuto,
  });
  const dados = lido.success ? lido.data : { modelos: {}, cotacaoDolar: linha.cotacaoDolar, transcricaoDolarPorMinuto: null };
  return { ...dados, versao: linha.versao, vigenteDesde: linha.vigenteDesde, criadaPor: linha.criadaPor, observacao: linha.observacao };
}

const memoria = globalThis as typeof globalThis & { __tabelaPrecosIa?: { valor: TabelaPrecos; expiraEm: number } | null };

export async function obterTabelaPrecos(): Promise<TabelaPrecos> {
  const agora = Date.now();
  const cache = memoria.__tabelaPrecosIa;
  if (cache && cache.expiraEm > agora) return cache.valor;
  let valor: TabelaPrecos;
  try {
    const linha = await prisma.tabelaPrecosIa.findFirst({ orderBy: { versao: "desc" } });
    valor = linha ? deLinha(linha) : tabelaDoAmbiente();
  } catch {
    valor = tabelaDoAmbiente();
  }
  memoria.__tabelaPrecosIa = { valor, expiraEm: agora + CACHE_MS };
  return valor;
}

export function invalidarTabelaPrecos(): void {
  memoria.__tabelaPrecosIa = null;
}

export async function salvarTabelaPrecos(dados: unknown, adminEmail: string, observacao: string | null): Promise<TabelaPrecos> {
  const validos = validarTabelaPrecos(dados);
  const criada = await prisma.$transaction(async (tx) => {
    const ultima = await tx.tabelaPrecosIa.findFirst({ orderBy: { versao: "desc" }, select: { versao: true } });
    return tx.tabelaPrecosIa.create({
      data: {
        versao: (ultima?.versao ?? 0) + 1,
        criadaPor: adminEmail,
        observacao: observacao?.trim() || null,
        modelos: validos.modelos as Prisma.InputJsonValue,
        cotacaoDolar: validos.cotacaoDolar,
        transcricaoDolarPorMinuto: validos.transcricaoDolarPorMinuto,
      },
    });
  });
  invalidarTabelaPrecos();
  return deLinha(criada);
}

export async function listarVersoesPrecos(limite = 20): Promise<TabelaPrecos[]> {
  const linhas = await prisma.tabelaPrecosIa.findMany({ orderBy: { versao: "desc" }, take: limite });
  return linhas.map(deLinha);
}

export function precoDoModelo(tabela: Pick<TabelaPrecos, "modelos">, modelo: string): PrecoModelo | null {
  return tabela.modelos[modelo] ?? null;
}

function dolaresParaMicro(dolares: number, cotacao: number): number {
  return dolares * cotacao * 100 * MICRO_POR_CENTAVO;
}

export function custoEmMicroCentavos(tabela: Pick<TabelaPrecos, "modelos" | "cotacaoDolar">, modelo: string, uso: UsoTokens): number | null {
  const preco = precoDoModelo(tabela, modelo);
  if (!preco) return null;
  const leitura = uso.cache_read_input_tokens ?? 0;
  const escrita = uso.cache_creation_input_tokens ?? 0;
  const prompt = uso.input_tokens + leitura + escrita;
  const faixa = preco.longo && prompt > preco.longo.acimaDeTokens ? preco.longo : preco;
  const dolares =
    (uso.input_tokens * faixa.entrada + uso.output_tokens * faixa.saida + leitura * faixa.cacheLeitura + escrita * faixa.cacheEscrita) /
    1_000_000;
  return Math.round(dolaresParaMicro(dolares, tabela.cotacaoDolar));
}

export function custoMaximoEmMicroCentavos(
  tabela: Pick<TabelaPrecos, "modelos" | "cotacaoDolar">,
  modelo: string,
  tokensEntrada: number,
  maxTokens: number
): number | null {
  const preco = precoDoModelo(tabela, modelo);
  if (!preco) return null;
  const faixa = preco.longo && tokensEntrada > preco.longo.acimaDeTokens ? preco.longo : preco;
  const maiorEntrada = Math.max(faixa.entrada, faixa.cacheEscrita);
  return Math.round(dolaresParaMicro((tokensEntrada * maiorEntrada + maxTokens * faixa.saida) / 1_000_000, tabela.cotacaoDolar));
}

export function custoTranscricaoEmMicroCentavos(tabela: Pick<TabelaPrecos, "transcricaoDolarPorMinuto" | "cotacaoDolar">, segundos: number): number | null {
  if (tabela.transcricaoDolarPorMinuto === null) return null;
  return Math.round(dolaresParaMicro((Math.max(0, segundos) / 60) * tabela.transcricaoDolarPorMinuto, tabela.cotacaoDolar));
}

export function estimarTokensDeEntrada(textos: string[]): number {
  return Math.ceil(textos.reduce((total, texto) => total + texto.length, 0) / 2);
}

export function microParaCentavos(micro: number | bigint): number {
  return Math.round(Number(micro) / MICRO_POR_CENTAVO);
}

export async function somarCustoMicroCentavos(filtro: Prisma.UsoIaWhereInput): Promise<number> {
  const [novos, antigos] = await Promise.all([
    prisma.usoIa.aggregate({ where: { AND: [filtro, { custoMicroCentavos: { not: null } }] }, _sum: { custoMicroCentavos: true } }),
    prisma.usoIa.aggregate({ where: { AND: [filtro, { custoMicroCentavos: null }] }, _sum: { custoCentavos: true } }),
  ]);
  return Number(novos._sum.custoMicroCentavos ?? BigInt(0)) + (antigos._sum.custoCentavos ?? 0) * MICRO_POR_CENTAVO;
}
