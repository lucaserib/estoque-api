import type { ChaveTipoPergunta } from "./tipos";

export const MAXIMO_VARIACOES = 4;

export const VARIACOES_PADRAO: Record<ChaveTipoPergunta, string[]> = {
  impostos: [
    "Quanto de imposto sai de cada venda? Com esse número a margem fica certa.",
    "Que alíquota o contador usa para a loja? Uso ela em todas as vendas.",
    "Me diz a alíquota de imposto da loja. Sem ela o lucro aparece maior do que é.",
  ],
  custo: [
    "Quanto custa cada {produto} para você? Ele {vendas} e ainda está sem custo.",
    "O {produto} {vendas}. Quanto você paga por unidade?",
    "Falta o custo do {produto}, que {vendas}. Qual é?",
  ],
  fornecedor: [
    "Quem te vende o {produto}?",
    "O {produto} vem de qual fornecedor?",
    "Onde você compra o {produto}?",
  ],
  "fornecedor-lote": [
    "Os {n} produtos da marca {marca} vêm todos da {fornecedor}?",
    "Tudo da {marca} ({n} produtos) é comprado na {fornecedor}?",
    "Posso ligar os {n} produtos da {marca} à {fornecedor}?",
  ],
  principal: [
    "De qual destes você compra o {produto} na maioria das vezes?",
    "O {produto} tem mais de um fornecedor. Qual é o principal?",
    "Quando o {produto} acaba, você pede para qual destes?",
  ],
  prazo: [
    "Quando você faz pedido para a {fornecedor}, chega em quantos dias? São {n} produtos sem prazo.",
    "Qual o prazo de entrega da {fornecedor}? Uso nos {n} produtos dela.",
    "A {fornecedor} entrega em quantos dias? Falta o prazo em {n} produtos.",
  ],
  preco: [
    "Qual o seu preço do {produto} fora do Mercado Livre?",
    "Por quanto sai o {produto} quando você vende por fora?",
    "Me passa o preço de venda do {produto} fora do Mercado Livre.",
  ],
  ean: [
    "Tem o código de barras do {produto}?",
    "Qual o EAN do {produto}? É o número embaixo do código de barras.",
    "Me manda o código de barras do {produto}.",
  ],
  vinculo: [
    "Que produto o anúncio \"{titulo}\" vende?",
    "O anúncio \"{titulo}\" é de qual produto do seu cadastro?",
    "Me diz qual produto está no anúncio \"{titulo}\".",
  ],
  "produto-faltando": [
    "O anúncio vende um produto que não está no cadastro. Posso cadastrar como \"{titulo}\", SKU {sku}?",
    "Achei um anúncio sem produto cadastrado. Crio \"{titulo}\" com o SKU {sku}?",
    "Falta cadastrar o produto deste anúncio. Pode ser \"{titulo}\", SKU {sku}?",
  ],
  "prazo-padrao": [
    "Quando o fornecedor não tem prazo, conto quantos dias? Hoje são {dias}.",
    "Qual prazo padrão eu uso na reposição? Hoje uso {dias} dias.",
    "Sem o prazo do fornecedor, quantos dias devo esperar? Hoje está em {dias}.",
  ],
  "despesas-fixas": [
    "Que contas a loja paga todo mês? Exemplo: aluguel 2.000, contador 450.",
    "Me lista as despesas fixas do mês. Exemplo: salário 3.500, Bling 120.",
    "Quais gastos se repetem todo mês na loja? Exemplo: aluguel 2.000, internet 150.",
  ],
  meta: [
    "Qual a sua meta de faturamento por mês?",
    "Quanto você quer vender no mês? Mostro o andamento na Visão geral.",
    "Me diz a meta do mês para eu acompanhar com você.",
  ],
  "margem-negativa": [
    "Cada venda do {produto} está dando {x} de prejuízo. O custo de {c} confere?",
    "O {produto} está vendendo no prejuízo, {x} por venda. O custo é mesmo {c}?",
    "Vi prejuízo de {x} em cada venda do {produto}. O custo de {c} está certo?",
  ],
  "sincronizar-anuncios": [
    "{n} anúncios estão sem tarifa ou frete atualizado. Sincronizo para a margem ficar certa?",
    "Falta atualizar tarifa ou frete em {n} anúncios. Vamos sincronizar?",
    "{n} anúncios precisam sincronizar para eu calcular a margem.",
  ],
  "estoque-divergente": [
    "{n} produtos têm estoque diferente do Bling. Confere antes de comprar?",
    "O estoque de {n} produtos não bate com o Bling. Vale olhar.",
    "Achei {n} produtos com saldo diferente do Bling.",
  ],
  "conectar-mercado-livre": [
    "Falta conectar a conta do Mercado Livre. Sem ela não vejo anúncios nem vendas.",
    "Vamos conectar o Mercado Livre? É de lá que vêm preço, vendas e anúncios.",
    "O Mercado Livre ainda não está ligado ao Skubo.",
  ],
  "conectar-bling": [
    "Falta conectar o Bling. É de lá que vêm estoque e custo.",
    "O Bling pediu atenção. Reconecta para o estoque voltar a atualizar?",
    "Vamos ligar o Bling? Sem ele não recebo estoque nem custo.",
  ],
  "venda-incompleta": [
    "{n} produtos venderam sem custo, frete ou vínculo nos últimos 30 dias. As próximas respostas resolvem isso.",
    "Tem venda incompleta em {n} produtos nos últimos 30 dias.",
    "Nos últimos 30 dias, {n} produtos venderam sem algum dado. Vamos completar.",
  ],
  "vinculo-nfe": [
    "Veio \"{item}\" por {valor} na nota da {fornecedor}. Que produto é?",
    "Na nota da {fornecedor} tem \"{item}\" a {valor}. É qual produto seu?",
    "Qual produto é o \"{item}\" ({valor}) da nota da {fornecedor}?",
  ],
  "custo-lote": [
    "{n} produtos da {fornecedor} estão sem custo. Tem a nota de compra? Me manda o XML.",
    "Falta o custo de {n} produtos da {fornecedor}. Com o XML da nota eu preencho todos.",
    "A {fornecedor} vende {n} produtos seus que estão sem custo. Manda a nota ou preenche a lista.",
  ],
  "abertura-fornecedores": [
    "Me conta de quem você compra e o que vem de cada um.",
    "Quais são os seus fornecedores e o que você compra de cada?",
    "De onde vem a sua mercadoria? Diz o fornecedor e o que compra dele.",
  ],
  "abertura-nota": [
    "Quando a nota de compra chega, ela traz frete, IPI ou ST além dos produtos?",
    "Na nota do fornecedor vem frete, IPI ou substituição tributária?",
    "A nota de compra costuma ter algum valor além do produto?",
  ],
  "abertura-aliquota": [
    "Quanto o contador disse que é a alíquota deste mês?",
    "Qual a alíquota do DAS deste mês?",
    "Me passa a alíquota que o contador mandou para este mês.",
  ],
};

export const FRASES_DE_LIGACAO_PADRAO = [
  "Próxima.",
  "Agora outra.",
  "Seguindo.",
  "Mais uma.",
  "Vamos para a próxima.",
  "Outra coisa.",
];

export function escolherSemRepetir(total: number, usados: number[]): number {
  if (total <= 0) return 0;
  for (let i = 0; i < total; i++) if (!usados.includes(i)) return i;
  return usados.length % total;
}
