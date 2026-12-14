export type AmbienteCena = "DIA" | "NOITE" | "MENTA" | "LOJA";

export interface PaletaCena {
  piso: string;
  linha: string;
  bordaClara: string;
  bordaEscura: string;
  paredeEsquerda: string;
  paredeDireita: string;
  janela: string;
  tapete: string;
  mesaTopo: string;
  mesaLado: string;
  letreiro: string;
  letreiroTexto: string;
  texto: string;
}

const BASE_LETREIRO = { letreiro: "#4325D9", letreiroTexto: "#FFFFFF" };

export const AMBIENTES_CENA: Record<Exclude<AmbienteCena, "LOJA">, PaletaCena> = {
  DIA: {
    piso: "#F8F7FC",
    linha: "#ECE9F5",
    bordaClara: "#DCD7EE",
    bordaEscura: "#C8C1E2",
    paredeEsquerda: "#E3DFF1",
    paredeDireita: "#EFECF8",
    janela: "#CFEBFF",
    tapete: "#E6E1F7",
    mesaTopo: "#FFFFFF",
    mesaLado: "#ECE9F6",
    ...BASE_LETREIRO,
    texto: "#16132B",
  },
  NOITE: {
    piso: "#34296F",
    linha: "#403482",
    bordaClara: "#241B55",
    bordaEscura: "#1B1343",
    paredeEsquerda: "#241B55",
    paredeDireita: "#2B2162",
    janela: "#FFD98A",
    tapete: "#4B3B9C",
    mesaTopo: "#5A4BB0",
    mesaLado: "#3E318A",
    ...BASE_LETREIRO,
    texto: "#FFFFFF",
  },
  MENTA: {
    piso: "#F0FBF7",
    linha: "#D6F0E7",
    bordaClara: "#A9DDCB",
    bordaEscura: "#8CCBB6",
    paredeEsquerda: "#AFE0CF",
    paredeDireita: "#C2EADC",
    janela: "#FFF0C2",
    tapete: "#C4EFE1",
    mesaTopo: "#FFFFFF",
    mesaLado: "#DDF3EB",
    letreiro: "#0E6B52",
    letreiroTexto: "#FFFFFF",
    texto: "#0D3B30",
  },
};

function canais(hex: string): [number, number, number] | null {
  const limpo = hex.trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{6}$/.test(limpo)) return null;
  return [0, 2, 4].map((i) => parseInt(limpo.slice(i, i + 2), 16)) as [number, number, number];
}

function paraHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function luminancia(hex: string): number {
  const rgb = canais(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

const TEXTO_ESCURO = "#16132B";

export function corDoTextoSobre(fundo: string): string {
  return contraste(fundo, "#FFFFFF") >= contraste(fundo, TEXTO_ESCURO) ? "#FFFFFF" : TEXTO_ESCURO;
}

function misturar(hex: string, alvo: string, fracao: number): string {
  const a = canais(hex)!;
  const b = canais(alvo)!;
  return paraHex([0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * fracao) as [number, number, number]);
}

export function corValida(cor: string | null | undefined): cor is string {
  return Boolean(cor && canais(cor));
}

export function letreiroComContraste(cor: string): { fundo: string; texto: string } {
  let fundo = cor.toUpperCase();
  for (let passo = 0; passo < 20; passo++) {
    const texto = corDoTextoSobre(fundo);
    if (contraste(fundo, texto) >= 4.5) return { fundo, texto };
    fundo = misturar(fundo, texto === "#FFFFFF" ? "#000000" : "#FFFFFF", 0.12);
  }
  return { fundo: "#16132B", texto: "#FFFFFF" };
}

export function paletaDaCena(ambiente: string, corLoja: string | null | undefined): PaletaCena {
  if (ambiente === "LOJA" && corValida(corLoja)) {
    const letreiro = letreiroComContraste(corLoja);
    return {
      piso: misturar(corLoja, "#FFFFFF", 0.93),
      linha: misturar(corLoja, "#FFFFFF", 0.82),
      bordaClara: misturar(corLoja, "#FFFFFF", 0.62),
      bordaEscura: misturar(corLoja, "#FFFFFF", 0.5),
      paredeEsquerda: misturar(corLoja, "#FFFFFF", 0.7),
      paredeDireita: misturar(corLoja, "#FFFFFF", 0.8),
      janela: "#BFE6FF",
      tapete: misturar(corLoja, "#FFFFFF", 0.75),
      mesaTopo: "#FFFFFF",
      mesaLado: misturar(corLoja, "#FFFFFF", 0.88),
      letreiro: letreiro.fundo,
      letreiroTexto: letreiro.texto,
      texto: TEXTO_ESCURO,
    };
  }
  return AMBIENTES_CENA[(ambiente in AMBIENTES_CENA ? ambiente : "DIA") as Exclude<AmbienteCena, "LOJA">];
}

export function clarear(hex: string, fracao: number): string {
  return corValida(hex) ? misturar(hex, "#FFFFFF", fracao) : hex;
}

export function escurecer(hex: string, fracao: number): string {
  return corValida(hex) ? misturar(hex, "#000000", fracao) : hex;
}

export const COR_UNIFORME_PADRAO = "#5B3DF5";

export function corDoUniforme(corLoja: string | null | undefined): string {
  return corValida(corLoja) ? corLoja.toUpperCase() : COR_UNIFORME_PADRAO;
}
