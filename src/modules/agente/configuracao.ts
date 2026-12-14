import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { contemTextoDeIa } from "@/lib/textoHumano";
import { CHAVES_TIPO, type ChaveTipoPergunta } from "./tipos";
import { TIPOS_PERGUNTA } from "./perguntas";
import { FRASES_DE_LIGACAO_PADRAO, MAXIMO_VARIACOES, VARIACOES_PADRAO } from "./variacoes";

export const perguntaConfiguravelSchema = z.object({
  ativo: z.boolean(),
  peso: z.number().min(0).max(10),
  texto: z.string().trim().min(3).max(400),
  variacoes: z.array(z.string().trim().min(3).max(400)).max(MAXIMO_VARIACOES - 1).optional(),
  botoes: z.record(z.string(), z.string().trim().min(1).max(60)),
});

export const configuracaoAgenteSchema = z.object({
  ligado: z.boolean(),
  nome: z.string().trim().min(1).max(30),
  imagemUrl: z.string().url().nullable(),
  saudacao: z.string().trim().min(3).max(300),
  aberturaAutomatica: z.object({
    ligada: z.boolean(),
    maximoPorDia: z.number().int().min(0).max(5),
    atrasoSegundos: z.number().int().min(8).max(120),
  }),
  limiteDiarioPorConta: z.number().int().min(0).max(5000),
  limiteAjudaPorDia: z.number().int().min(0).max(500),
  bonusPerguntasAoConcluir: z.number().int().min(0).max(500),
  frasesDeLigacao: z.array(z.string().trim().min(1).max(60)).max(12).optional(),
  perguntas: z.record(z.string(), perguntaConfiguravelSchema),
});

export type DadosConfiguracaoAgente = z.infer<typeof configuracaoAgenteSchema>;
export type PerguntaConfiguravel = z.infer<typeof perguntaConfiguravelSchema>;

export interface ConfiguracaoAgente extends DadosConfiguracaoAgente {
  versao: number;
  vigenteDesde: Date;
  criadaPor: string;
  observacao: string | null;
}

export const LIMITE_DIARIO_PADRAO = 200;

export const CONFIGURACAO_AGENTE_BASE: Omit<DadosConfiguracaoAgente, "perguntas"> = {
  ligado: true,
  nome: "Kubo",
  imagemUrl: null,
  saudacao: "Oi, eu sou o Kubo. Vou te ajudar a deixar a loja pronta, uma pergunta por vez. Dá pra responder pelos botões ou escrevendo do seu jeito.",
  aberturaAutomatica: { ligada: true, maximoPorDia: 1, atrasoSegundos: 8 },
  limiteDiarioPorConta: LIMITE_DIARIO_PADRAO,
  limiteAjudaPorDia: 30,
  bonusPerguntasAoConcluir: 25,
  frasesDeLigacao: FRASES_DE_LIGACAO_PADRAO,
};

export function configuracaoPadrao(): DadosConfiguracaoAgente {
  return {
    ...CONFIGURACAO_AGENTE_BASE,
    perguntas: Object.fromEntries(
      Object.values(TIPOS_PERGUNTA).map((tipo) => [
        tipo.chave,
        {
          ativo: true,
          peso: tipo.pesoPadrao,
          texto: tipo.textoPadrao,
          variacoes: [...(VARIACOES_PADRAO[tipo.chave] ?? [])],
          botoes: { ...tipo.botoesPadrao },
        },
      ])
    ),
  };
}

function mesclar(dados: unknown): DadosConfiguracaoAgente {
  const padrao = configuracaoPadrao();
  const lido = configuracaoAgenteSchema.partial().safeParse(dados);
  if (!lido.success) return padrao;
  const perguntas = { ...padrao.perguntas };
  for (const [chave, valor] of Object.entries(lido.data.perguntas ?? {})) {
    if (!perguntas[chave]) continue;
    perguntas[chave] = { ...perguntas[chave], ...valor, botoes: { ...perguntas[chave].botoes, ...valor.botoes } };
  }
  return {
    ...padrao,
    ...lido.data,
    aberturaAutomatica: { ...padrao.aberturaAutomatica, ...(lido.data.aberturaAutomatica ?? {}) },
    perguntas,
  };
}

const CACHE_MS = 60_000;
const memoria = globalThis as typeof globalThis & {
  __configuracaoAgente?: { valor: ConfiguracaoAgente; expiraEm: number } | null;
};

export function limparCacheConfiguracaoAgente(): void {
  memoria.__configuracaoAgente = null;
}

export async function obterConfiguracaoAgente(agora: number = Date.now()): Promise<ConfiguracaoAgente> {
  const emCache = memoria.__configuracaoAgente;
  if (emCache && emCache.expiraEm > agora) return emCache.valor;
  const linha = await prisma.configuracaoAgente.findFirst({ orderBy: { versao: "desc" } }).catch(() => null);
  const valor: ConfiguracaoAgente = linha
    ? { ...mesclar(linha.dados), versao: linha.versao, vigenteDesde: linha.vigenteDesde, criadaPor: linha.criadaPor, observacao: linha.observacao }
    : { ...configuracaoPadrao(), versao: 0, vigenteDesde: new Date(0), criadaPor: "padrão", observacao: null };
  memoria.__configuracaoAgente = { valor, expiraEm: agora + CACHE_MS };
  return valor;
}

export class ConfiguracaoAgenteInvalidaError extends Error {
  constructor(readonly problemas: Array<{ campo: string; mensagem: string }>) {
    super(problemas[0]?.mensagem ?? "Configuração inválida.");
    this.name = "ConfiguracaoInvalidaError";
  }
}

export function validarConfiguracaoAgente(dados: unknown): DadosConfiguracaoAgente {
  const lido = configuracaoAgenteSchema.safeParse(dados);
  if (!lido.success) {
    throw new ConfiguracaoAgenteInvalidaError(
      lido.error.issues.map((issue) => ({ campo: issue.path.join("."), mensagem: issue.message }))
    );
  }
  const desconhecidas = Object.keys(lido.data.perguntas).filter((chave) => !CHAVES_TIPO.includes(chave as ChaveTipoPergunta));
  if (desconhecidas.length > 0) {
    throw new ConfiguracaoAgenteInvalidaError([{ campo: "perguntas", mensagem: `Tipo de pergunta desconhecido: ${desconhecidas.join(", ")}` }]);
  }
  const comCaraDeIa = textosVisiveis(lido.data).flatMap(([campo, texto]) => {
    const achados = contemTextoDeIa(texto);
    return achados.length > 0 ? [{ campo, mensagem: `Troque: ${achados.join(", ")}` }] : [];
  });
  if (comCaraDeIa.length > 0) throw new ConfiguracaoAgenteInvalidaError(comCaraDeIa);
  return mesclar(lido.data);
}

function textosVisiveis(dados: DadosConfiguracaoAgente): Array<[string, string]> {
  return [
    ["nome", dados.nome],
    ["saudacao", dados.saudacao],
    ...(dados.frasesDeLigacao ?? []).map((frase, i): [string, string] => [`frasesDeLigacao.${i}`, frase]),
    ...Object.entries(dados.perguntas).flatMap(([chave, pergunta]): Array<[string, string]> => [
      [`perguntas.${chave}.texto`, pergunta.texto],
      ...(pergunta.variacoes ?? []).map((texto, i): [string, string] => [`perguntas.${chave}.variacoes.${i}`, texto]),
      ...Object.entries(pergunta.botoes).map(([botao, rotulo]): [string, string] => [`perguntas.${chave}.botoes.${botao}`, rotulo]),
    ]),
  ];
}

export async function salvarConfiguracaoAgente(
  dados: DadosConfiguracaoAgente,
  criadaPor: string,
  observacao: string | null
): Promise<ConfiguracaoAgente> {
  const valido = validarConfiguracaoAgente(dados);
  const salva = await prisma.$transaction(async (tx) => {
    const ultima = await tx.configuracaoAgente.findFirst({ orderBy: { versao: "desc" }, select: { versao: true } });
    return tx.configuracaoAgente.create({
      data: {
        versao: (ultima?.versao ?? 0) + 1,
        criadaPor,
        observacao,
        dados: valido as unknown as Prisma.InputJsonValue,
      },
    });
  });
  limparCacheConfiguracaoAgente();
  return { ...valido, versao: salva.versao, vigenteDesde: salva.vigenteDesde, criadaPor: salva.criadaPor, observacao: salva.observacao };
}

export function agenteDesligadoPorAmbiente(): boolean {
  const valor = process.env.AGENTE_DESLIGADO?.trim().toLowerCase();
  return valor === "1" || valor === "true" || valor === "sim";
}

export async function listarVersoesAgente(limite = 20): Promise<Array<{ versao: number; vigenteDesde: Date; criadaPor: string; observacao: string | null }>> {
  return prisma.configuracaoAgente.findMany({
    orderBy: { versao: "desc" },
    take: limite,
    select: { versao: true, vigenteDesde: true, criadaPor: true, observacao: true },
  });
}
