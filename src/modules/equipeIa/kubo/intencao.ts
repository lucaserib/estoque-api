export type TipoIntencao = "NUMERO" | "CONFIGURAR" | "ORDEM" | "AJUDA" | "ACAO";

export interface Intencao {
  tipo: TipoIntencao;
  confianca: number;
}

function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const AJUDA = [
  /^como (eu |que eu |a gente |se |posso |devo |faco pra |faco para )?(faco|faz|fazer|uso|usar|ligo|ligar|desligo|conecto|conectar|cadastro|cadastrar|importo|importar|vinculo|vincular|cancelo|cancelar|troco|trocar|configuro|configurar|convido|convidar|crio|criar|coloco|colocar|vejo|ver|funciona|mudo|mudar|tiro|tirar|adiciono|removo|instalo|exporto|baixo|baixar|pago|compro|comprar|assino|assinar|aprovo|aprovar|ensino|ensinar|pauso|pausar|peco|pedir)\b/,
  /^(onde|aonde)\b/,
  /^(o que|oque) (e|é|eh|significa|quer dizer)\b/,
  /\b(pra|para) que serve\b/,
  /\bnao (consigo|aparece|encontro|acho|vejo)\b/,
  /\b(me ajuda|ajuda (a|com)|tutorial|passo a passo)\b/,
];

const ACAO = [
  /\b(muda|mude|mudar|altera|altere|alterar|troca|troque|trocar|ajusta|ajuste|ajustar|baixa|baixe|baixar|aumenta|aumente|aumentar|sobe|suba|subir)\b.{0,20}\bpreco\b/,
  /\b(pausa|pause|pausar|despausa|reativa)\b.{0,20}\b(ads|anuncio|campanha)\b/,
  /\b(faz|faca|fazer|cria|crie|criar|gera|gere|gerar|monta)\b.{0,15}\bpedido de compra\b/,
  /\b(envia|envie|enviar|manda|mande|mandar)\b.{0,15}\b(estoque )?(pro|para o|pra o|ao) full\b/,
  /\b(reescreve|reescreva|reescrever|melhora|melhore|completa|complete|completar|arruma|arrume)\b.{0,15}\b(descricao|ficha|titulo)\b/,
];

const ORDEM = [
  /\b(responde|responda|responder|resolve|resolva|cuida|cuide|cuidar)\b.{0,30}\b(pergunta|perguntas|mensagens?|pos-venda|pos venda)\b/,
  /\b(faz|faca|fazer|monta|monte|montar|gera|gere)\b.{0,10}\bresumo\b/,
  /\b(manda|mande|pede|peca|pedir|coloca|coloque|chama)\b.{0,12}\b(a |o )?(nina|equipe|kubo|caio|duda|teo|lia|beto)\b/,
  /^(nina|kubo|caio|duda|teo|lia|beto)\s*,/,
];

const NUMERO = [
  /\bquanto\b.{0,25}\b(vend|fatur|lucr|ganh|gast|sobr|perd|tenho|custa|paguei|recebi)/,
  /\bqual\b.{0,20}\b(margem|lucro|faturamento|venda|vendas|ticket|resultado|custo)\b/,
  /\b(margem|lucro|faturamento|dre|ticket medio|capital parado|roas|tacos|curva abc)\b/,
  /\b(mais|menos) vendid/,
  /\b(vendas?|faturamento)\b.{0,15}\b(cai|caiu|caira|subi|subiu|caindo|subindo)/,
  /\b(compar|versus|\bvs\b)/,
  /\b(preciso|devo|tenho que)\b.{0,10}\bcomprar\b/,
  /\b(vao|vai|que vao|que vai) acabar\b|\bruptura\b/,
  /\b(ads|anuncios?)\b.{0,25}\b(lucro|dando|vendendo|gastando|resultado)\b/,
];

const CONFIGURAR = [
  /\bconfigura(r|cao|ndo)?\b/,
  /\bcadastr(ar|o|e)\b.{0,25}\b(custo|custos|fornecedor|fornecedores|ean|prazo)\b/,
  /\bpendencias?\b/,
  /\b(preencher|completar)\b.{0,20}\b(falta|loja|cadastro)\b/,
];

function bate(lista: RegExp[], texto: string): boolean {
  return lista.some((padrao) => padrao.test(texto));
}

export function classificarIntencao(texto: string): Intencao | null {
  const normal = normalizar(texto);
  if (normal.length < 4 || !/[a-z]{3,}/.test(normal)) return null;
  if (bate(AJUDA, normal)) return { tipo: "AJUDA", confianca: 0.9 };
  if (bate(ACAO, normal)) return { tipo: "ACAO", confianca: 0.9 };
  if (bate(ORDEM, normal)) return { tipo: "ORDEM", confianca: 0.85 };
  if (bate(NUMERO, normal)) return { tipo: "NUMERO", confianca: 0.85 };
  if (bate(CONFIGURAR, normal)) return { tipo: "CONFIGURAR", confianca: 0.8 };
  return null;
}
