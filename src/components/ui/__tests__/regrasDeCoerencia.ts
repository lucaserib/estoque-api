import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(__dirname, "../../../..");
const SRC = path.join(RAIZ, "src");

interface Excecao {
  caminho: string;
  regras: string[] | "todas";
  motivo: string;
}

export const EXCECOES: Excecao[] = [
  { caminho: "src/components/equipeIa/cena/", regras: "todas", motivo: "a cena tem paleta e geometria próprias, aprovadas no Ciclo 23" },
  { caminho: "src/components/equipeIa/sala/", regras: "todas", motivo: "a sala da Equipe IA foi aprovada no Ciclo 23 e fica fora deste padrão" },
  { caminho: "src/components/entrada/PainelDaEntrada.tsx", regras: ["raio fora do padrão"], motivo: "o painel do login e do cadastro usa raio de 24, a única exceção de raio do projeto, como na referência do Ciclo 24" },
];

const PALETA = "(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)";
const PROPRIEDADES = "(?:bg|text|border|ring|from|to|via|fill|stroke|divide|outline|placeholder|decoration|accent|caret|ring-offset)";

export const REGRAS: Record<string, RegExp> = {
  "tamanho de texto arbitrário": /\btext-\[\d+(?:\.\d+)?px\]/g,
  "raio fora do padrão": /\brounded-(?:[tblrse]{1,2}-)?(?:xl|2xl|3xl)\b|\brounded-(?:[tblrse]{1,2}-)?\[/g,
  "sombra fora do padrão": /\bshadow-(?:sm|md|lg|xl|2xl)\b/g,
  "paleta crua do Tailwind": new RegExp(`\\b${PROPRIEDADES}-${PALETA}-\\d{2,3}\\b`, "g"),
  maiúsculas: /\buppercase\b/g,
  "crescer no hover": /\bhover:scale-/g,
  "classe auth antiga": /\bauth-(?:input|button|container)\b/g,
};

function arquivosTsx(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const completo = path.join(pasta, nome);
    if (statSync(completo).isDirectory()) return nome === "node_modules" ? [] : arquivosTsx(completo);
    return nome.endsWith(".tsx") ? [completo] : [];
  });
}

function excecaoPara(relativo: string, regra: string): Excecao | undefined {
  return EXCECOES.find((e) => relativo.startsWith(e.caminho) && (e.regras === "todas" || e.regras.includes(regra)));
}

export function violacoes(): Record<string, string[]> {
  const resultado: Record<string, string[]> = Object.fromEntries(Object.keys(REGRAS).map((r) => [r, []]));
  for (const arquivo of arquivosTsx(SRC)) {
    const relativo = path.relative(RAIZ, arquivo).split(path.sep).join("/");
    const linhas = readFileSync(arquivo, "utf8").split("\n");
    for (const [regra, padrao] of Object.entries(REGRAS)) {
      if (excecaoPara(relativo, regra)) continue;
      linhas.forEach((linha, i) => {
        const achados = linha.match(padrao);
        if (achados) resultado[regra].push(`${relativo}:${i + 1} ${[...new Set(achados)].join(", ")}`);
      });
    }
  }
  return resultado;
}
