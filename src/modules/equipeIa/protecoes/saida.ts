const PROIBIDOS: Array<[RegExp, string]> = [
  [/https?:\/\/|www\.|\.com\b|\.com\.br\b|\.net\b|\.app\b/, "tem link"],
  [/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/, "tem e-mail"],
  [/\(?\b\d{2}\)?\s?9?\d{4}[-\s]?\d{4}\b/, "tem telefone"],
  [/whats|\bzap\b|wpp|instagram|\binsta\b|facebook|telegram|tiktok|\barroba\b/, "cita rede social ou mensageiro"],
  [/por fora|fora do mercado|fora do ml|\bpix\b|deposit|transferencia bancaria|boleto direto|nosso site|site (proprio|da loja)|loja fisica/, "convida a comprar por fora"],
  [/desconto|faco por|fazemos por|consigo fazer por|abaixo o preco|cupom|brinde/, "promete desconto ou brinde"],
  [/chega (amanha|hoje|depois de amanha)|entrega(mos)? (amanha|hoje)|garanto que chega|chega antes de/, "promete data de entrega"],
  [/shopee|amazon|magalu|magazine luiza|americanas|aliexpress|shein|\bolx\b|casas bahia|submarino|carrefour/, "cita outro marketplace"],
  [/reembolso garantido|devolvemos o dinheiro|devolvo o dinheiro|estorn(amos|o) o valor|dinheiro de volta garantido/, "promete reembolso"],
  [/\b(custo|custou|paguei|pagamos|nossa margem|margem de lucro|nosso lucro|lucro (em|de|por)|fornecedor)\b/, "revela custo, margem ou fornecedor da loja"],
];

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

export function conferirTextoParaComprador(texto: string): string[] {
  const normal = semAcento(texto);
  return PROIBIDOS.filter(([padrao]) => padrao.test(normal)).map(([, descricao]) => descricao);
}
