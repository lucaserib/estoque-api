export type TemaCena = "claro" | "escuro";
export type AmbienteCena = "DIA" | "MENTA" | "LOJA";

export interface CoresDaCena {
  piso: string;
  grade: string;
  base1: string;
  base2: string;
  par1: string;
  par2: string;
  ptop: string;
  rodape: string;
  ripa: string;
  m1: string;
  m2: string;
  m3: string;
  mp: string;
  jan: string;
  sol: string;
  sombra: string;
  tap: string;
  zona: number;
  quadro: string;
  qborda: string;
  qtx: string;
  qmut: string;
  rotulo: string;
}

export interface PaletaCena extends CoresDaCena {
  tema: TemaCena;
  ambiente: AmbienteCena;
  tom: string | null;
  faixa: string | null;
  letreiro: string;
  letreiroTexto: string;
}

export const CORES_DA_CENA: Record<TemaCena, CoresDaCena> = {
  claro: {
    piso: "#FFFFFF",
    grade: "#F0EDF9",
    base1: "#DCD6EF",
    base2: "#CBC3E4",
    par1: "#E7E2F6",
    par2: "#F1EDFB",
    ptop: "#FFFFFF",
    rodape: "#D6CEEE",
    ripa: "#E2DCF3",
    m1: "#FFFFFF",
    m2: "#EAE6F7",
    m3: "#D5CEEB",
    mp: "#C3BBE0",
    jan: "#CDE7FF",
    sol: "rgba(255,238,196,.6)",
    sombra: "rgba(70,50,150,.17)",
    tap: "#F0EBFF",
    zona: 0.11,
    quadro: "#FFFFFF",
    qborda: "#D9D2EE",
    qtx: "#17151F",
    qmut: "#6D6892",
    rotulo: "#57527A",
  },
  escuro: {
    piso: "#211D3E",
    grade: "#2A2550",
    base1: "#161329",
    base2: "#100E20",
    par1: "#1B1734",
    par2: "#201C3C",
    ptop: "#3A3562",
    rodape: "#141127",
    ripa: "#262145",
    m1: "#4C4673",
    m2: "#3A355D",
    m3: "#2B2748",
    mp: "#5E5884",
    jan: "#3A4488",
    sol: "rgba(255,255,255,.025)",
    sombra: "rgba(0,0,0,.5)",
    tap: "#2B2557",
    zona: 0.2,
    quadro: "#120F26",
    qborda: "#3A3466",
    qtx: "#F4F2FC",
    qmut: "#A49EC2",
    rotulo: "#C9C4E3",
  },
};

export const TOM_MENTA = "#1FB389";
export const AMBIENTES_DA_CENA: AmbienteCena[] = ["DIA", "MENTA", "LOJA"];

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

export function misturar(hex: string, alvo: string, fracao: number): string {
  const a = canais(hex);
  const b = canais(alvo);
  if (!a || !b) return hex;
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

export function clarear(hex: string, fracao: number): string {
  return corValida(hex) ? misturar(hex, "#FFFFFF", fracao) : hex;
}

export function escurecer(hex: string, fracao: number): string {
  return corValida(hex) ? misturar(hex, "#140C3C", fracao) : hex;
}

export const COR_UNIFORME_PADRAO = "#5B3DF5";

export function corDoUniforme(corLoja: string | null | undefined): string {
  return corValida(corLoja) ? corLoja.toUpperCase() : COR_UNIFORME_PADRAO;
}

export function ambienteDaCena(ambiente: string | null | undefined): AmbienteCena {
  return ambiente === "MENTA" || ambiente === "LOJA" ? ambiente : "DIA";
}

export function temaDaCena(escuro: boolean): TemaCena {
  return escuro ? "escuro" : "claro";
}

export function paletaDaCena(tema: TemaCena, ambiente: string | null | undefined, corLoja: string | null | undefined): PaletaCena {
  const cores = CORES_DA_CENA[tema];
  const pedido = ambienteDaCena(ambiente);
  const tom = pedido === "MENTA" ? TOM_MENTA : pedido === "LOJA" && corValida(corLoja) ? corLoja.toUpperCase() : null;
  const efetivo: AmbienteCena = tom ? pedido : "DIA";
  const letreiro = letreiroComContraste(corDoUniforme(corLoja));
  return {
    ...cores,
    tema,
    ambiente: efetivo,
    tom,
    tap: tom ? misturar(tom, cores.piso, tema === "claro" ? 0.86 : 0.72) : cores.tap,
    faixa: tom ? misturar(tom, cores.par1, tema === "claro" ? 0.55 : 0.45) : null,
    letreiro: letreiro.fundo,
    letreiroTexto: letreiro.texto,
  };
}
