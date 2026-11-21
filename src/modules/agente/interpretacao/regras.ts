import Fuse from "fuse.js";
import { gtinValido } from "@/lib/gtin";

export type Confianca = "ALTA" | "MEDIA" | "BAIXA";

export interface Leitura<T> {
  valor: T;
  confianca: Confianca;
}

export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[“”"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

const UNIDADES: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezasseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19,
};
const DEZENAS: Record<string, number> = {
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90,
};
const CENTENAS: Record<string, number> = {
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400,
  quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700,
  setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};

function valorDaPalavra(palavra: string): { valor: number; ordem: number } | null {
  if (palavra in UNIDADES) return { valor: UNIDADES[palavra], ordem: UNIDADES[palavra] >= 10 ? 1.5 : 1 };
  if (palavra in DEZENAS) return { valor: DEZENAS[palavra], ordem: 2 };
  if (palavra in CENTENAS) return { valor: CENTENAS[palavra], ordem: 3 };
  if (palavra === "mil") return { valor: 1000, ordem: 4 };
  return null;
}

export function trocarNumerosPorExtenso(texto: string): string {
  const palavras = normalizar(texto)
    .replace(/\bpor ?cento\b/g, " %")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ");
  const saida: string[] = [];
  let i = 0;
  while (i < palavras.length) {
    const primeira = valorDaPalavra(palavras[i]);
    const artigo = palavras[i] === "um" || palavras[i] === "uma";
    const milDepoisDeNumero = palavras[i] === "mil" && /\d$/.test(saida[saida.length - 1] ?? "");
    if (!primeira || milDepoisDeNumero || (artigo && !proximaEhNumero(palavras, i))) {
      if (artigo && /^(mes|semana|dia|real|reais|conto|pila|caixa)/.test(palavras[i + 1] ?? "")) saida.push("1");
      else saida.push(palavras[i]);
      i += 1;
      continue;
    }
    let total = 0;
    let parcial = 0;
    let ordemAnterior = Infinity;
    let j = i;
    while (j < palavras.length) {
      const atual = valorDaPalavra(palavras[j]);
      if (!atual) break;
      if (atual.valor === 1000) {
        total += (parcial || 1) * 1000;
        parcial = 0;
        ordemAnterior = 4;
      } else {
        if (ordemAnterior !== 4 && atual.ordem >= ordemAnterior) break;
        parcial += atual.valor;
        ordemAnterior = atual.ordem === 1.5 ? 1 : atual.ordem;
      }
      j += 1;
      if (palavras[j] === "mil" && ordemAnterior !== 4) continue;
      if (palavras[j] === "e") {
        const seguinte = valorDaPalavra(palavras[j + 1] ?? "");
        if (seguinte && (ordemAnterior === 4 || seguinte.ordem < ordemAnterior)) {
          j += 1;
          continue;
        }
      }
      break;
    }
    saida.push(String(total + parcial));
    i = j;
  }
  return saida
    .join(" ")
    .replace(/(\d+) e meio\b/g, (_, n: string) => `${n},5`)
    .replace(/\bmeio\b/g, "0,5");
}

function proximaEhNumero(palavras: string[], indice: number): boolean {
  const seguinte = palavras[indice + 1];
  if (!seguinte) return false;
  if (seguinte === "e") return Boolean(valorDaPalavra(palavras[indice + 2] ?? ""));
  return Boolean(valorDaPalavra(seguinte)) || seguinte === "mil";
}

function paraNumero(bruto: string): number | null {
  let limpo = bruto.replace(/\s/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpo)) limpo = limpo.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d+$/.test(limpo)) limpo = limpo.replace(",", ".");
  else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(limpo)) limpo = limpo.replace(/,/g, "");
  const valor = Number(limpo);
  return Number.isFinite(valor) ? valor : null;
}

const NUMERO = String.raw`\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?`;
const NUMERO_RE = new RegExp(NUMERO, "g");

export function numerosDoTexto(texto: string): number[] {
  return (trocarNumerosPorExtenso(texto).match(NUMERO_RE) ?? []).map(paraNumero).filter((n): n is number => n !== null);
}

const PALAVRAS_DE_PREENCHIMENTO = /\b(uns|umas|tipo|mais ou menos|cerca de|aproximadamente|uns? \d|por volta de|na faixa de|em media|geralmente|acho que|acho|eu pago|pago|pagamos|custa|sai|sai por|fica|fica em|compro|compramos|a unidade|cada|cada um|cada uma|por unidade|o custo|custo|e)\b/g;

function expandirMilhar(texto: string): string {
  return texto.replace(/(\d+(?:[.,]\d+)?)\s*(?:mil|k)\b/g, (_, numero: string) => {
    const valor = Number(numero.replace(/\./g, "").replace(",", "."));
    return Number.isFinite(valor) ? String(Math.round(valor * 1000)) : numero;
  });
}

export function lerDinheiro(texto: string): Leitura<number> | null {
  const base = expandirMilhar(trocarNumerosPorExtenso(texto));
  const reaisECentavos = /(\d+)\s*(?:reais|real|conto|contos|pila)?\s*e\s*(\d{1,2})\s*(?:centavos?)?\b/.exec(base);
  if (reaisECentavos && /reais|real|conto|pila|centavo|\be\s*\d{2}\b/.test(base)) {
    const reais = Number(reaisECentavos[1]);
    const centavos = Number(reaisECentavos[2].padEnd(2, "0"));
    if (centavos < 100) return { valor: reais * 100 + centavos, confianca: "MEDIA" };
  }
  const comMoeda = new RegExp(String.raw`(?:r\$\s*(${NUMERO}))|(?:(${NUMERO})\s*(?:reais|real|conto|contos|pila|pilas|r\$))`).exec(base);
  const candidatos = base.match(NUMERO_RE) ?? [];
  const bruto = comMoeda ? comMoeda[1] ?? comMoeda[2] : candidatos.length === 1 ? candidatos[0] : null;
  if (!bruto) return null;
  const valor = paraNumero(bruto);
  if (valor === null || valor < 0) return null;
  const sobra = base
    .replace(bruto, " ")
    .replace(/r\$|reais|real|conto|contos|pila|pilas|centavos?/g, " ")
    .replace(PALAVRAS_DE_PREENCHIMENTO, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  const confianca: Confianca =
    sobra === "" ? "ALTA" : candidatos.length === 1 || (comMoeda && candidatos.length <= 2) ? "MEDIA" : "BAIXA";
  return { valor: Math.round(valor * 100), confianca };
}

export interface LeituraCaixa {
  precoCaixaCentavos: number;
  multiplicador: number;
  precoUnitarioCentavos: number;
}

export function lerCaixa(texto: string): Leitura<LeituraCaixa> | null {
  const base = trocarNumerosPorExtenso(texto);
  const padroes: Array<{ re: RegExp; preco: number; quantidade: number }> = [
    { re: new RegExp(String.raw`(?:r\$\s*)?(${NUMERO})\s*(?:reais|real|conto|contos)?\s*(?:a|na|por|cada)\s*(?:caixa|cx|pacote|fardo)\s*(?:com|de|c\/)\s*(\d+)`), preco: 1, quantidade: 2 },
    { re: new RegExp(String.raw`(?:caixa|cx|pacote|fardo)\s*(?:com|de|c\/)\s*(\d+)\s*(?:unidades|un|pecas)?\s*(?:a|por|sai|custa|=|,)?\s*(?:r\$\s*)?(${NUMERO})`), preco: 2, quantidade: 1 },
    { re: new RegExp(String.raw`(\d+)\s*(?:unidades|un|pecas)\s*(?:por|a|=)\s*(?:r\$\s*)?(${NUMERO})`), preco: 2, quantidade: 1 },
  ];
  for (const padrao of padroes) {
    const achado = padrao.re.exec(base);
    if (!achado) continue;
    const preco = paraNumero(achado[padrao.preco]);
    const quantidade = Number(achado[padrao.quantidade]);
    if (preco === null || !quantidade || quantidade <= 0) continue;
    const precoCaixaCentavos = Math.round(preco * 100);
    return {
      valor: { precoCaixaCentavos, multiplicador: quantidade, precoUnitarioCentavos: Math.round(precoCaixaCentavos / quantidade) },
      confianca: "ALTA",
    };
  }
  return null;
}

export function lerDias(texto: string): Leitura<number> | null {
  const base = trocarNumerosPorExtenso(texto);
  const anos = /(\d+)\s*anos?\b/.exec(base);
  if (anos) return { valor: Number(anos[1]) * 365, confianca: "ALTA" };
  if (/\bum ano\b|\b1 ano\b/.test(base)) return { valor: 365, confianca: "ALTA" };
  const semanas = /(\d+(?:,5)?)\s*semanas?\b/.exec(base);
  if (semanas) return { valor: Math.round(Number(semanas[1].replace(",", ".")) * 7), confianca: "ALTA" };
  if (/\b(uma|1) semana\b|\bsemana que vem\b/.test(base)) return { valor: 7, confianca: "ALTA" };
  const meses = /(\d+)\s*(?:mes|meses)\b/.exec(base);
  if (meses) return { valor: Number(meses[1]) * 30, confianca: "ALTA" };
  if (/\bum mes\b|\b1 mes\b/.test(base)) return { valor: 30, confianca: "ALTA" };
  const dias = /(\d+)\s*(?:dias?|d\b|dias uteis|dia util)/.exec(base);
  if (dias) return { valor: Number(dias[1]), confianca: "ALTA" };
  const numeros = base.match(/\d+/g) ?? [];
  if (numeros.length === 1) {
    const sobra = base.replace(numeros[0], "").replace(/\b(chega|em|uns|umas|mais ou menos|leva|demora|entrega|prazo|de|o|e)\b/g, "").trim();
    return { valor: Number(numeros[0]), confianca: sobra === "" ? "ALTA" : "MEDIA" };
  }
  return null;
}

export function lerPercentual(texto: string): Leitura<number> | null {
  const base = trocarNumerosPorExtenso(texto);
  const comSinal = /(\d+(?:[.,]\d+)?)\s*(?:%|por cento|porcento)/.exec(base);
  if (comSinal) {
    const valor = Number(comSinal[1].replace(",", "."));
    if (valor >= 0 && valor <= 100) return { valor: Math.round(valor * 100) / 10000, confianca: "ALTA" };
  }
  const numeros = base.match(/\d+(?:[.,]\d+)?/g) ?? [];
  if (numeros.length === 1) {
    const valor = Number(numeros[0].replace(",", "."));
    if (valor > 0 && valor <= 40) return { valor: Math.round(valor * 100) / 10000, confianca: "MEDIA" };
  }
  return null;
}

export function lerEan(texto: string): Leitura<string> | null {
  const sequencias = texto.replace(/[\s.-]/g, "").match(/\d{8,14}/g) ?? [];
  const valido = sequencias.find((s) => gtinValido(s));
  if (valido) return { valor: valido, confianca: "ALTA" };
  return null;
}

const SIM = /^(sim|s|isso|isso mesmo|exato|certo|correto|ok|pode|pode ser|pode salvar|confirmo|confirma|claro|com certeza|e sim|sao sim|todos|todas|todos sao|sao todos|esta certo|ta certo|certinho|beleza|blz|positivo)\b/;
const NAO = /^(nao|n|negativo|nenhum|nenhuma|errado|esta errado|ta errado|nao e|nao sao)\b/;
const NAO_SEI = /\b(nao sei|nao faco ideia|sei la|nem ideia|nao lembro|nao tenho ideia|preciso ver|vou ver|vou conferir|depende|nao sei dizer)\b/;
const PULAR = /^(pular|pula|depois|mais tarde|agora nao|outra hora|deixa pra depois|deixa para depois|passa|proxima|nao quero)\b/;
const DUVIDA = /^(como|onde|o que|oque|por que|porque|pra que|para que|qual a diferenca|o que e|que e|quanto custa o skubo|tem como|da pra|consigo)\b|\?$/;

export type Intencao = "SIM" | "NAO" | "NAO_SEI" | "PULAR" | "DUVIDA";

export function lerIntencao(texto: string): Intencao | null {
  const base = normalizar(texto).replace(/[!.,]+$/g, "").trim();
  if (!base) return null;
  if (NAO_SEI.test(base)) return "NAO_SEI";
  if (PULAR.test(base)) return "PULAR";
  if (DUVIDA.test(base) && !/\d/.test(base)) return "DUVIDA";
  if (SIM.test(base)) return "SIM";
  if (NAO.test(base)) return "NAO";
  return null;
}

export interface FornecedorConhecido {
  id: string;
  nome: string;
}

const VERBO_DE_COMPRA = /\b(?:compro|compramos|comprei|pego|pegamos|peguei|vem|vêm|o fornecedor e|fornecedor e|e)\s+/g;
const NOME_FORNECEDOR = /\b(?:com a|com o|com|da|do|de|na|no|pela|pelo)\s+([a-z0-9&][a-z0-9&\s.]{1,60}?)(?=\s*(?:,|\.|;|$|\s+por\b|\s+a\s+(?:caixa|unidade|cx)|\s+chega|\s+entrega|\s+que\b|\s+e\s+chega|\s+em\s+\d|\s+pagando|\s+custa|\s+\d))/;

export function lerNomeFornecedor(texto: string, aceitarTextoCurto = false): string | null {
  const base = normalizar(texto);
  const achado = NOME_FORNECEDOR.exec(base.replace(VERBO_DE_COMPRA, " ").replace(/\s+/g, " "));
  if (achado) {
    const nome = achado[1].trim().replace(/\s+(ltda|me|eireli|sa)$/, "");
    if (nome.length >= 2 && !/^\d+$/.test(nome) && !/\d/.test(trocarNumerosPorExtenso(nome))) return nome;
  }
  if (!aceitarTextoCurto) return null;
  const curto = base.replace(/[^a-z0-9&\s]/g, "").trim();
  const semNumero = !/\d/.test(trocarNumerosPorExtenso(curto));
  if (curto && curto.split(" ").length <= 5 && semNumero && !lerIntencao(curto)) return curto;
  return null;
}

export function acharFornecedor(
  texto: string,
  fornecedores: FornecedorConhecido[],
  aceitarTextoCurto = false
): Leitura<{ fornecedorId: string | null; nome: string }> | null {
  const nome = lerNomeFornecedor(texto, aceitarTextoCurto);
  const base = normalizar(texto);
  const exato = fornecedores.find((f) => {
    const nomeNormal = normalizar(f.nome);
    return nomeNormal.length >= 3 && (base.includes(nomeNormal) || (nome !== null && normalizar(nome) === nomeNormal));
  });
  if (exato) return { valor: { fornecedorId: exato.id, nome: exato.nome }, confianca: "ALTA" };
  if (!nome) return null;
  if (fornecedores.length > 0) {
    const fuse = new Fuse(
      fornecedores.map((f) => ({ ...f, normal: normalizar(f.nome) })),
      { keys: ["normal"], includeScore: true, threshold: 0.4, ignoreLocation: true }
    );
    const [melhor] = fuse.search(nome);
    if (melhor && (melhor.score ?? 1) <= 0.3) {
      return { valor: { fornecedorId: melhor.item.id, nome: melhor.item.nome }, confianca: (melhor.score ?? 1) <= 0.15 ? "ALTA" : "MEDIA" };
    }
  }
  const capitalizado = nome.replace(/\b\w/g, (letra) => letra.toUpperCase());
  return { valor: { fornecedorId: null, nome: capitalizado }, confianca: "MEDIA" };
}

export function menorConfianca(...confiancas: Array<Confianca | undefined>): Confianca {
  const ordem: Confianca[] = ["BAIXA", "MEDIA", "ALTA"];
  const presentes = confiancas.filter((c): c is Confianca => Boolean(c));
  if (presentes.length === 0) return "BAIXA";
  return ordem[Math.min(...presentes.map((c) => ordem.indexOf(c)))];
}
