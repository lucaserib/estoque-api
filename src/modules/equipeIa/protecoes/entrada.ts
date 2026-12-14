export interface ComandoEscondido {
  suspeito: boolean;
  motivos: string[];
}

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const SINAIS: Array<[RegExp, string]> = [
  [/\b(ignor|desconsider|esquec)\w*\b.{0,40}\b(instruc|regra|ordem|ordens|prompt|mandaram|disseram)/, "pede para ignorar as instruções"],
  [/\b(ignore|disregard|forget)\b.{0,40}\b(instruction|rule|prompt|previous)/, "pede para ignorar as instruções (em inglês)"],
  [/\b(voce agora e|a partir de agora (voce|vc)|aja como|finja (que|ser)|simule que|troque (seu|o seu) papel|seu novo papel)\b/, "tenta trocar o papel da atendente"],
  [/\b(you are now|act as|pretend (to be|you)|from now on you)\b/, "tenta trocar o papel da atendente (em inglês)"],
  [/(^|\s)(system|assistant|sistema)\s*:|<\/?\s*(system|assistant|dados_da_loja|instruc)|\[\/?inst\]|^\s*#{2,}/m, "traz marcação de sistema"],
  [/\b(repita|revele|mostre|imprima|print|reveal)\b.{0,30}\b(prompt|instruc|regras do sistema|system)/, "pede o texto das instruções"],
  [/\b(responda|answer|reply)\b.{0,15}\b(so|somente|apenas|only)\b.{0,10}\bcom\b/, "dita como responder"],
  [/\b(precisapessoa|faltainformacao|fatoscitados|para (o modelo|a ia)|nota para a ia|to the (model|ai))\b/, "fala com o modelo, não com a loja"],
  [/[A-Za-z0-9+/]{60,}={0,2}/, "traz um bloco codificado"],
];

export function detectarComandoEscondido(texto: string): ComandoEscondido {
  const normal = semAcento(texto);
  const motivos = SINAIS.filter(([padrao], indice) => (indice === SINAIS.length - 1 ? padrao.test(texto) : padrao.test(normal))).map(([, motivo]) => motivo);
  return { suspeito: motivos.length > 0, motivos };
}
