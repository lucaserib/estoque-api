import fs from "node:fs";
import path from "node:path";

type Camada = "MEMORIA_LOJA" | "REGRA_ML" | "BASE_SKUBO";

interface Caso {
  pergunta: string;
  camada: Camada;
  esperado: string;
}

const LOJA = "e2e-equipe-desktop-1440x900@skubo.test";

const politica = (tipo: string, pergunta: string): Caso => ({ pergunta, camada: "MEMORIA_LOJA", esperado: `POLITICA:${tipo}` });
const regra = (origem: string, pergunta: string): Caso => ({ pergunta, camada: "REGRA_ML", esperado: origem });
const faq = (numero: number, pergunta: string): Caso => ({ pergunta, camada: "BASE_SKUBO", esperado: `faq-${numero}` });

const CASOS: Caso[] = [
  politica("TROCA", "vocês aceitam troca?"),
  politica("TROCA", "posso devolver se não gostar"),
  politica("TROCA", "qual o prazo para devolução"),
  politica("TROCA", "se vier errado eu consigo trocar?"),
  politica("TROCA", "precisa da embalagem original pra devolver?"),
  politica("TROCA", "quantos dias tenho para trocar"),
  politica("TROCA", "aceita devolucao depois de receber?"),
  politica("GARANTIA", "tem garantia?"),
  politica("GARANTIA", "quanto tempo de garantia"),
  politica("GARANTIA", "se der defeito vocês cobrem?"),
  politica("GARANTIA", "a garantia é pelo mercado livre?"),
  politica("GARANTIA", "defeito de fabricação tem cobertura?"),
  politica("GARANTIA", "garantia de 90 dias mesmo?"),
  politica("GARANTIA", "e se quebrar com um mês de uso"),
  politica("NOTA_FISCAL", "vocês emitem nota fiscal?"),
  politica("NOTA_FISCAL", "sai com nota?"),
  politica("NOTA_FISCAL", "preciso de nota para minha empresa"),
  politica("NOTA_FISCAL", "manda NF junto?"),
  politica("NOTA_FISCAL", "a venda tem nota fiscal"),
  politica("NOTA_FISCAL", "emite nota no meu CNPJ?"),
  regra("perguntas.md#limite da resposta", "quantos caracteres pode ter a resposta de uma pergunta"),
  regra("perguntas.md#resposta publicada não tem desfazer", "dá para apagar uma resposta publicada?"),
  regra("perguntas.md#pergunta já respondida", "e se a pergunta já foi respondida pelo celular"),
  regra("perguntas.md#o que nunca vai na resposta", "posso passar meu whatsapp na resposta?"),
  regra("perguntas.md#pergunta que vai sempre para a pessoa", "comprador ameaçou procon, a nina responde?"),
  regra("pos-venda.md#limite da mensagem", "limite de caracteres da mensagem de pós-venda"),
  regra("pos-venda.md#conversa bloqueada", "por que a conversa está bloqueada"),
  regra("pos-venda.md#quem a nina responde", "a nina responde mensagem do mercado livre ou só do comprador?"),
  regra("pos-venda.md#iniciar conversa", "dá para iniciar conversa com o comprador?"),
  regra("reclamacoes.md#onde o skubo lê", "de onde o skubo lê as reclamações"),
  regra("reclamacoes.md#o que o skubo nunca faz sozinho", "a equipe faz reembolso sozinha?"),
  regra("reclamacoes.md#prazo", "qual o prazo para responder uma reclamação"),
  regra("reputacao.md#o que entra na reputação", "o que entra na reputação do vendedor"),
  regra("reputacao.md#por que importa", "por que a reputação importa para as vendas"),
  regra("reputacao.md#a confirmar", "quais os limites de cada cor do termômetro"),
  regra("publicidade.md#o que a equipe pode fazer", "o que a equipe pode sugerir no mercado ads"),
  regra("publicidade.md#o que a equipe nunca faz sozinha", "a equipe aumenta orçamento de campanha sozinha?"),
  regra("publicidade.md#como julgar", "como a equipe julga se um anúncio do ads dá lucro"),
  regra("perguntas.md#o que nunca vai na resposta", "pode oferecer desconto na resposta?"),
  regra("pos-venda.md#limite da mensagem", "erro limit_exceeded na mensagem"),
  faq(1, "como ligar minha conta do mercado livre"),
  faq(2, "integrar com o bling"),
  faq(7, "onde informo quanto paguei no produto"),
  faq(9, "subir custos com uma planilha"),
  faq(14, "onde coloco o imposto"),
  faq(18, "margem negativa no produto, por quê"),
  faq(20, "o que significa estoque full"),
  faq(22, "como a sugestão de reposição funciona"),
  faq(23, "fazer pedido de compra para o fornecedor"),
  faq(26, "chamar alguém da minha equipe para usar"),
  faq(31, "teste grátis como funciona"),
  faq(32, "quero cancelar a assinatura"),
  faq(38, "esqueci minha senha"),
  faq(43, "ligar a nina"),
  faq(44, "a nina publica a resposta sozinha?"),
  faq(47, "ensinar a nina a responder do meu jeito"),
  faq(52, "acabaram os créditos da equipe, e agora"),
  faq(53, "assinar um plano da equipe ia"),
  faq(56, "pausar a equipe"),
  faq(58, "a equipe vê o custo dos meus produtos?"),
];

async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("Defina DATABASE_URL de um banco com o seed (npx prisma db seed).");
    process.exit(2);
  }
  const { prisma } = await import("@/lib/prisma");
  const { buscar } = await import("@/modules/equipeIa/conhecimento/busca");
  const loja = await prisma.user.findUnique({ where: { email: LOJA }, select: { id: true } });
  if (!loja) {
    console.error(`A loja ${LOJA} não existe neste banco. Rode o seed antes.`);
    process.exit(2);
  }
  let noPrimeiro = 0;
  let entreSeis = 0;
  let somaReciproca = 0;
  const errados: string[] = [];
  const porCamada = new Map<Camada, { acertos: number; total: number }>();
  for (const caso of CASOS) {
    const achados = await buscar(loja.id, caso.pergunta, [caso.camada], 6);
    const esperado = caso.esperado.startsWith("POLITICA:") ? `${loja.id}:${caso.esperado.split(":")[1]}` : caso.esperado;
    const posicao = achados.findIndex((a) => a.origemId === esperado);
    const contagem = porCamada.get(caso.camada) ?? { acertos: 0, total: 0 };
    contagem.total++;
    if (posicao === 0) noPrimeiro++;
    if (posicao >= 0) {
      entreSeis++;
      contagem.acertos++;
      somaReciproca += 1 / (posicao + 1);
    } else {
      errados.push(`- "${caso.pergunta}" (esperado ${caso.esperado}; veio ${achados[0]?.origemId ?? "nada"})`);
    }
    porCamada.set(caso.camada, contagem);
  }
  const total = CASOS.length;
  const linhas = [
    `# Avaliação da busca de conhecimento (${new Date().toISOString().slice(0, 10)})`,
    "",
    `Busca por palavras em português no Postgres (tsvector + trigram), sem modelo. ${total} perguntas.`,
    "",
    `- Documento certo em primeiro: ${noPrimeiro} de ${total} (${((noPrimeiro / total) * 100).toFixed(0)}%)`,
    `- Documento certo entre os 6 primeiros: ${entreSeis} de ${total} (${((entreSeis / total) * 100).toFixed(0)}%)`,
    `- Posição média recíproca: ${(somaReciproca / total).toFixed(2)}`,
    ...[...porCamada.entries()].map(([camada, c]) => `- ${camada}: ${c.acertos} de ${c.total} entre os 6 primeiros`),
    "",
    "## Perguntas que não acharam o documento",
    "",
    ...(errados.length ? errados : ["- Nenhuma."]),
    "",
    "É a régua para um dia trocar por vetores: só troca se esta nota subir.",
  ];
  const pasta = path.join(process.cwd(), "docs", "avaliacoes");
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, `conhecimento-${new Date().toISOString().slice(0, 10)}.md`);
  fs.writeFileSync(destino, linhas.join("\n") + "\n");
  console.log(linhas.join("\n"));
  await prisma.$disconnect();
}

main().catch((erro) => {
  console.error(erro instanceof Error ? erro.stack ?? erro.message : erro);
  process.exit(1);
});
