import { contarCreditos } from "./frases";

export const CAMINHO_DOS_PLANOS = "/equipe-ia/planos";

export function faixaDeAviso(usados: number, total: number): 0 | 80 | 100 {
  if (total <= 0) return 0;
  const fracao = usados / total;
  if (fracao >= 1) return 100;
  if (fracao >= 0.8) return 80;
  return 0;
}

export interface AvisoDeCreditos {
  texto: string;
  rotulo: string;
  href: string;
}

export function avisoDeCreditosAcabando(usados: number, saldo: number): AvisoDeCreditos | null {
  if (faixaDeAviso(usados, usados + saldo) !== 80) return null;
  return { texto: `${saldo === 1 ? "Resta" : "Restam"} ${contarCreditos(saldo)} neste ciclo.`, rotulo: "Ver planos", href: CAMINHO_DOS_PLANOS };
}

export function corpoDoAvisoDeCreditos(faixa: 80 | 100, usados: number, total: number): string {
  if (faixa === 100) return "As perguntas continuam chegando para você em Aprovações. Nada é cobrado a mais. Em Planos dá para trocar de plano ou comprar um pacote para a equipe voltar.";
  return `Foram ${usados} de ${contarCreditos(total)} neste ciclo. Quando acabam, a equipe avisa e para: nada é cobrado a mais. Em Planos dá para aumentar a equipe ou comprar um pacote.`;
}
