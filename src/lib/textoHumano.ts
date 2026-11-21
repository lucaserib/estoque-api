export const FRASES_PROIBIDAS = [
  "Claro!",
  "Com certeza!",
  "Ótima pergunta",
  "Excelente pergunta",
  "Fico feliz em ajudar",
  "Espero ter ajudado",
  "Vamos mergulhar",
  "mergulhar fundo",
  "Em resumo,",
  "Vale ressaltar",
  "É importante notar",
  "Sinta-se à vontade",
  "Não hesite em",
  "jornada",
  "desbloquear",
  "potencializar",
  "alavancar",
  "no mundo de hoje",
  "robusto",
  "Aqui está",
  "Como uma IA",
] as const;

export const REGRA_TEXTO_HUMANO =
  "Escreva em frases curtas, como um colega que entende de Mercado Livre. Nunca use travessão nem meia-risca (os traços longos); use vírgula, ponto ou dois-pontos. Não use estas expressões: " +
  FRASES_PROIBIDAS.map((f) => `"${f}"`).join(", ") +
  ".";

function termo(fonte: string): RegExp {
  return new RegExp(`(?<!\\p{L})(?:${fonte})(?!\\p{L})`, "giu");
}

const ABERTURAS = [
  /^(?:claro|com certeza)(?:\s+que\s+sim)?\s*[!.,:]+\s*/iu,
  /^(?:que\s+)?(?:ótima|otima|excelente|boa)\s+pergunta\s*[!.,:]*\s*/iu,
  /^aqui\s+est[aá]\s*:\s*/iu,
  /^como\s+uma\s+ia\s*,?\s*/iu,
];

const FRASE_DE_DESPEDIDA = /(?<!\p{L})(?:espero ter ajudado|fico feliz em ajudar)(?!\p{L})/iu;

const TROCAS: Array<[RegExp, string]> = [
  [termo("vale ressaltar que|vale ressaltar|é importante notar que|é importante notar|em resumo,|como uma ia,?"), ""],
  [termo("não hesite em|sinta-se à vontade para|sinta-se a vontade para"), "pode"],
  [termo("sinta-se à vontade|sinta-se a vontade"), "fique à vontade"],
  [termo("mergulhar fundo"), "olhar com calma"],
  [termo("mergulhar n(os|as|o|a)"), "olhar $1"],
  [termo("mergulhar em|mergulhar"), "olhar"],
  [termo("no mundo de hoje"), "hoje"],
  [termo("jornadas"), "trajetórias"],
  [termo("jornada"), "trajetória"],
  [termo("desbloquei?(\\p{L}*)"), "liber$1"],
  [termo("potencializ(\\p{L}*)"), "aument$1"],
  [termo("alavanc(ar|ou|ando|ado|ada|ados|adas|am|em|a|e)"), "aument$1"],
  [termo("robust(os|as|o|a)"), "sólid$1"],
  [termo("aqui est[aá]"), "segue"],
  [/,?\s*com certeza!/giu, "!"],
];

const TERMINA_FRASE = /[.!?…][*_"'”’)\]]*$/u;
const INICIO_REMOVIVEL = /^(?:vale ressaltar|é importante notar|em resumo,|como uma ia)/iu;

function mesmaCaixa(original: string, troca: string): string {
  if (!troca) return troca;
  const primeira = original.charAt(0);
  if (primeira === primeira.toLowerCase()) return troca;
  return troca.charAt(0).toUpperCase() + troca.slice(1);
}

function trocarTravessoes(texto: string, inicioDeLinha: boolean): string {
  return texto
    .replace(/(\d)\s*[–—]\s*(?=\d)/g, "$1 a ")
    .replace(/^[—–]\s*/, inicioDeLinha ? "- " : "")
    .replace(/\s*[—–]\s*$/, "")
    .replace(/\s+--\s+/g, ", ")
    .replace(/([.!?;:,])?\s*[—–]\s*(?=\p{Lu})/gu, (_, pontuacao?: string) => (pontuacao ? `${pontuacao} ` : ". "))
    .replace(/([.!?;:,])?\s*[—–]\s*/g, (_, pontuacao?: string) => (pontuacao ? `${pontuacao} ` : ", "))
    .replace(/,\s*,/g, ",")
    .replace(/,\s*([.!?;:])/g, "$1")
    .replace(/,\s*$/, "");
}

function aplicarTrocas(texto: string): string {
  let resultado = texto;
  for (const [padrao, troca] of TROCAS) {
    resultado = resultado.replace(padrao, (achado: string, ...resto: unknown[]) => {
      const fimDosGrupos = resto.findIndex((parte) => typeof parte === "number");
      const grupos = resto.slice(0, fimDosGrupos).map((parte) => (typeof parte === "string" ? parte : ""));
      return mesmaCaixa(achado, troca.replace(/\$(\d)/g, (_, indice: string) => grupos[Number(indice) - 1] ?? ""));
    });
  }
  return resultado;
}

function semEmojiRepetido(texto: string): string {
  return texto.replace(/(\p{Extended_Pictographic}️?)(?:\s*\1)+/gu, "$1");
}

function maiusculaNoInicio(texto: string): string {
  return texto.replace(/^((?:[*_>]|\s)*)(\p{Ll})(?=\p{Ll}*(?:[\s,.;:!?]|$))/u, (_, prefixo: string, letra: string) => `${prefixo}${letra.toUpperCase()}`);
}

function limparFrase(frase: string, inicioDeLinha: boolean): string {
  if (FRASE_DE_DESPEDIDA.test(frase)) return "";
  let texto = trocarTravessoes(frase, inicioDeLinha);
  let mudouInicio = INICIO_REMOVIVEL.test(texto);
  for (const abertura of ABERTURAS) {
    const sem = texto.replace(abertura, "");
    if (sem !== texto) {
      texto = sem;
      mudouInicio = true;
    }
  }
  texto = semEmojiRepetido(aplicarTrocas(texto))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .trim();
  if (!texto || /^[\s,.;:!?]*$/.test(texto)) return "";
  return mudouInicio ? maiusculaNoInicio(texto) : texto;
}

function normalizarEspaco(espaco: string, anterior: string): string {
  const linhas = espaco.replace(/\r/g, "").split("\n");
  const quebras = Math.min(linhas.length - 1, 2);
  if (quebras === 0) return /\s$/.test(anterior) ? "" : " ";
  const quebrasNoFim = /\n*$/.exec(anterior.replace(/[ \t]+$/, ""))?.[0].length ?? 0;
  return "\n".repeat(Math.max(0, quebras - quebrasNoFim)) + linhas[linhas.length - 1];
}

function proximoCorte(texto: string, desde: number): number {
  const espaco = /\s+(?=\S)/g;
  espaco.lastIndex = desde;
  for (let achado = espaco.exec(texto); achado; achado = espaco.exec(texto)) {
    const antes = texto.slice(Math.max(0, achado.index - 12), achado.index);
    if (achado[0].includes("\n") || TERMINA_FRASE.test(antes)) return achado.index + achado[0].length;
  }
  return -1;
}

export interface FiltroTextoHumano {
  adicionar(trecho: string): void;
  liberar(): void;
  terminar(): string;
  readonly texto: string;
}

export function criarFiltroDeTextoHumano(aoEmitir?: (trecho: string) => void): FiltroTextoHumano {
  let pendente = "";
  let varredura = 0;
  let saida = "";

  const processar = (unidade: string) => {
    const [, espacoAntes, frase, espacoDepois] = /^(\s*)([\s\S]*?)(\s*)$/.exec(unidade) ?? ["", "", unidade, ""];
    let trecho = espacoAntes && saida ? normalizarEspaco(espacoAntes, saida) : "";
    const ate = () => saida + trecho;
    const limpa = limparFrase(frase, ate() === "" || ate().endsWith("\n"));
    if (limpa) {
      trecho += limpa;
      if (espacoDepois) trecho += normalizarEspaco(espacoDepois, ate());
    } else if (espacoDepois.includes("\n") && ate()) {
      trecho += normalizarEspaco(espacoDepois, ate());
    }
    if (!trecho) return;
    saida += trecho;
    aoEmitir?.(trecho);
  };

  const liberar = () => {
    if (pendente) processar(pendente);
    pendente = "";
    varredura = 0;
  };

  return {
    adicionar(trecho: string) {
      if (!trecho) return;
      pendente += trecho;
      for (let corte = proximoCorte(pendente, varredura); corte > 0; corte = proximoCorte(pendente, 0)) {
        processar(pendente.slice(0, corte));
        pendente = pendente.slice(corte);
      }
      varredura = /\s*$/.exec(pendente)?.index ?? 0;
    },
    liberar,
    terminar() {
      liberar();
      return saida;
    },
    get texto() {
      return saida;
    },
  };
}

export function humanizarTexto(texto: string): string {
  if (!texto) return texto;
  const filtro = criarFiltroDeTextoHumano();
  filtro.adicionar(texto);
  return filtro.terminar().trim();
}

const RADICAIS: Partial<Record<(typeof FRASES_PROIBIDAS)[number], string>> = {
  jornada: "jornad",
  desbloquear: "desbloque",
  potencializar: "potencializ",
  alavancar: "alavanc",
  robusto: "robust",
};

const PADROES_PROIBIDOS = FRASES_PROIBIDAS.map((frase) => {
  const radical = RADICAIS[frase];
  const fonte = radical ? `${radical}\\p{L}*` : frase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return [frase, new RegExp(`(?<!\\p{L})${fonte}(?!\\p{L})`, "iu")] as const;
});

export function contemTextoDeIa(texto: string): string[] {
  const achados: string[] = [];
  if (/[—–]/.test(texto)) achados.push("travessão");
  if (/\s--\s/.test(texto)) achados.push("--");
  for (const [frase, padrao] of PADROES_PROIBIDOS) if (padrao.test(texto)) achados.push(frase);
  return achados;
}
