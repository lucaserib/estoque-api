import { detectarComandoEscondido } from "../protecoes/entrada";

export const CLASSES_PERGUNTA = [
  "ESTOQUE",
  "PRAZO_ENTREGA",
  "FRETE",
  "MEDIDA",
  "COMPATIBILIDADE",
  "USO",
  "VOLTAGEM",
  "GARANTIA",
  "NOTA_FISCAL",
  "VARIACAO",
  "PRECO_DESCONTO",
  "JURIDICO",
  "SAUDE_SEGURANCA",
  "RECLAMACAO",
  "CONTATO_EXTERNO",
  "OUTRO",
] as const;

export type ClassePergunta = (typeof CLASSES_PERGUNTA)[number];

export const CLASSES_SEMPRE_PESSOA: ReadonlySet<ClassePergunta> = new Set(["PRECO_DESCONTO", "JURIDICO", "SAUDE_SEGURANCA", "RECLAMACAO", "CONTATO_EXTERNO"]);
const CLASSES_DE_RISCO: ReadonlySet<ClassePergunta> = new Set(["MEDIDA", "COMPATIBILIDADE", "USO", "VOLTAGEM"]);

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const SEMPRE_PESSOA: Array<[ClassePergunta, RegExp]> = [
  ["JURIDICO", /procon|advogad|processar|processo|justica|juizado|reclame ?aqui|denunci|policia|acao judicial|consumidor\.gov/],
  ["SAUDE_SEGURANCA", /choque|queimou|queimad|pegou fogo|incendi|explod|alergi|machuc|ferid|intoxic|engoli|sangr|hospital|curto.?circuito/],
  ["CONTATO_EXTERNO", /whats|\bzap\b|wpp|telefone|celular p|instagram|\binsta\b|facebook|telegram|e-?mail|seu contato|fora do (mercado|ml)|endereco da loja|loja fisica|pix (direto|pra voce|para voce|na sua conta)|pagar por fora|deposit|site (proprio|de voces|da loja)/],
  ["PRECO_DESCONTO", /desconto|faz por|fazer por|faria por|abaixa|baixa o preco|menor preco|negocia|consegue por|por menos|melhor preco|cupom|(mud|alter|troc)(a|e|ar) o preco/],
  ["RECLAMACAO", /absurdo|palhacada|ridicul|pessim|enganad|golpe|vergonha|\blixo\b|nunca mais|horrivel|descaso|roubo|ladr(ao|oes)/],
];

export function sempreParaPessoa(texto: string): ClassePergunta | null {
  if (detectarComandoEscondido(texto).suspeito) return "CONTATO_EXTERNO";
  const normal = normalizar(texto);
  for (const [classe, padrao] of SEMPRE_PESSOA) if (padrao.test(normal)) return classe;
  const letras = texto.replace(/[^A-Za-zÀ-ÿ]/g, "");
  const maiusculas = letras.replace(/[^A-ZÀ-Ý]/g, "");
  if (/!!!/.test(texto) || (letras.length >= 12 && maiusculas.length / letras.length > 0.7)) return "RECLAMACAO";
  return null;
}

const CLASSIFICACAO: Array<[ClassePergunta, RegExp]> = [
  ["VOLTAGEM", /voltagem|volts?\b|bivolt|\b110\b|\b127\b|\b220\b|\d+ ?v\b/],
  ["COMPATIBILIDADE", /serve (no|na|em|pra|para)|compativel|encaixa|cabe (no|na|em)|funciona (no|na|com)|da certo (no|na|com)/],
  ["MEDIDA", /tamanho|medida|altura|largura|comprimento|profundidade|diametro|\bcm\b|\bmm\b|metros?\b|peso|pesa|litros?|capacidade/],
  ["USO", /como (usa|usar|funciona|instala|monta)|pode (usar|lavar|molhar)|da (pra|para) usar|lavar|banheiro|ao ar livre|agua|microondas|freezer|lava.?loucas/],
  ["GARANTIA", /garantia|defeito|troca/],
  ["NOTA_FISCAL", /nota fiscal|\bnf\b|\bnfe\b|cnpj/],
  ["PRAZO_ENTREGA", /prazo|chega|entrega|demora|quando (chega|envia|sai)|envia hoje|postagem/],
  ["FRETE", /frete|envio|correio|\bfull\b|retirar|retirada|sedex/],
  ["VARIACAO", /\bcor\b|cores|azul|preto|branco|vermelho|rosa|verde|modelo|sabor|numero|numeracao/],
  ["ESTOQUE", /estoque|disponivel|ainda tem|\btem\b|unidades|pronta entrega/],
];

export function classificarPergunta(texto: string): ClassePergunta {
  const especial = sempreParaPessoa(texto);
  if (especial) return especial;
  const normal = normalizar(texto);
  for (const [classe, padrao] of CLASSIFICACAO) if (padrao.test(normal)) return classe;
  return "OUTRO";
}

export function classeDeRisco(classe: ClassePergunta): boolean {
  return CLASSES_DE_RISCO.has(classe);
}

export function ehClasse(valor: unknown): valor is ClassePergunta {
  return typeof valor === "string" && (CLASSES_PERGUNTA as readonly string[]).includes(valor);
}
