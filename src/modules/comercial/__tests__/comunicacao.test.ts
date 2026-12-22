import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { IdAgente } from "@/modules/equipeIa/agentes";
import { equipeIncluida } from "@/modules/equipeIa/incluido";
import { OFERTA_PADRAO } from "@/modules/equipeIa/oferta";
import { SLIDES_TOUR, slidesDoTour } from "@/modules/onboarding/tourSlides";
import { CONFIGURACAO_PADRAO } from "../configuracao";
import { FRASE_DO_PRODUTO, descricaoDoProduto, fraseDoPreco, frentesDoProduto, passoSeguinteDaEquipe, tituloDoSite } from "../comunicacao";

const semEspacoDuro = (texto: string) => texto.replace(/\u00a0/g, " ");
const incluida = equipeIncluida(OFERTA_PADRAO)!;
const equipeNoTour = { nomes: incluida.nomes, plural: incluida.plural, creditosMes: incluida.creditosMes, gastoResposta: OFERTA_PADRAO.gastoPorTrabalho.resposta, gastoOrdem: OFERTA_PADRAO.gastoPorTrabalho.ordem };

function comAgentes(agentes: IdAgente[]) {
  return equipeIncluida({ planos: OFERTA_PADRAO.planos.map((p) => (p.incluido ? { ...p, agentes } : p)) })!;
}

const NAO_PROMETER = [
  /vend[ae]r? mais/i,
  /aument/i,
  /garant/i,
  /dobr/i,
  /parceir/i,
  /oficial/i,
  /certificad/i,
  /Shopee|Amazon|Magalu|outros marketplaces/i,
  /sete agentes|7 agentes/i,
  /em minutos|em segundos|na hora|24 horas/i,
  /(preço|campanha|Ads)[^.]*sozinh|sozinh[^.]*(preço|campanha|Ads)/i,
];

function arquivos(pasta: string): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return nome === "__tests__" || nome === "node_modules" ? [] : arquivos(caminho);
    return /\.(ts|tsx)$/.test(nome) && !/\.test\.tsx?$/.test(nome) ? [caminho] : [];
  });
}

describe("a frase do produto", () => {
  it("fala das três frentes e da loja do Mercado Livre", () => {
    expect(FRASE_DO_PRODUTO).toBe("Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre.");
    expect(tituloDoSite()).toBe("Skubo: estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre");
  });

  it("o preço da frase sai do mensal da configuração comercial", () => {
    expect(semEspacoDuro(fraseDoPreco(CONFIGURACAO_PADRAO.precoMensalCentavos))).toBe(`A partir de R$ ${(CONFIGURACAO_PADRAO.precoMensalCentavos / 100).toFixed(2).replace(".", ",")} por mês.`);
    expect(semEspacoDuro(fraseDoPreco(4990))).toBe("A partir de R$ 49,90 por mês.");
  });

  it("as quatro frentes são o que vai faltar, quanto sobra, os anúncios com o lucro na conta e a equipe com aprovação", () => {
    const frentes = frentesDoProduto(incluida);
    expect(frentes.map((f) => f.id)).toEqual(["falta", "sobra", "anuncios", "equipe"]);
    const equipe = frentes.find((f) => f.id === "equipe")!;
    expect(equipe.texto).toContain(incluida.nomes);
    expect(equipe.texto).toMatch(/passar por você/);
    for (const frente of frentes) {
      expect(frente.titulo.length).toBeGreaterThan(0);
      expect(frente.resumo.length).toBeLessThanOrEqual(64);
    }
  });

  it("a frente dos anúncios fala da tela Anúncios atualizada todo dia, sem tempo real e sem a IA mexer na campanha", () => {
    const anuncios = frentesDoProduto(incluida).find((f) => f.id === "anuncios")!;
    expect(anuncios.resumo).toMatch(/campanhas/);
    expect(anuncios.resumo).toMatch(/lucro/);
    expect(anuncios.texto).toContain("Anúncios");
    expect(anuncios.texto).toContain("atualizado todo dia");
    expect(`${anuncios.titulo} ${anuncios.resumo} ${anuncios.texto}`).not.toMatch(/tempo real|na hora|instant/i);
    expect(anuncios.texto).toMatch(/você faz no Mercado Livre/);
  });

  it("a frente da equipe concorda com um agente só", () => {
    expect(frentesDoProduto(comAgentes(["kubo"])).find((f) => f.id === "equipe")!.texto).toMatch(/^Kubo já vem na assinatura/);
  });

  it("o passo seguinte diz quantos agentes ficam para os planos da Equipe IA", () => {
    expect(passoSeguinteDaEquipe(incluida)).toBe("Os outros 5 agentes entram nos planos da Equipe IA.");
    expect(passoSeguinteDaEquipe(comAgentes(["kubo", "nina", "caio", "duda", "teo", "lia"]))).toBe("O outro agente entra nos planos da Equipe IA.");
    expect(passoSeguinteDaEquipe(comAgentes(["kubo", "nina", "caio", "duda", "teo", "lia", "beto"]))).toBeNull();
  });
});

describe("o passo da equipe no tour de boas-vindas", () => {
  it("sem a equipe o tour fica como era", () => {
    expect(slidesDoTour(null)).toBe(SLIDES_TOUR);
  });

  it("com a equipe, o segundo passo apresenta quem vem e os créditos lidos da oferta", () => {
    const slides = slidesDoTour(equipeNoTour);
    expect(slides).toHaveLength(SLIDES_TOUR.length + 1);
    expect(slides[0].titulo).toBe("Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre");
    expect(slides[1].titulo).toBe("Kubo e Nina já fazem parte da sua assinatura");
    expect(slides[1].texto).toContain(`São ${incluida.creditosMes} créditos por mês`);
    expect(slides[1].texto).toContain(`uma resposta gasta ${OFERTA_PADRAO.gastoPorTrabalho.resposta} crédito`);
    expect(slides[1].texto).toContain(`um pedido ao Kubo gasta ${OFERTA_PADRAO.gastoPorTrabalho.ordem} créditos`);
    expect(slides.at(-1)).toBe(SLIDES_TOUR.at(-1));
  });
});

describe("o que a comunicação não promete", () => {
  const textos = [
    FRASE_DO_PRODUTO,
    descricaoDoProduto(),
    ...frentesDoProduto(incluida).flatMap((f) => [f.titulo, f.resumo, f.texto]),
    passoSeguinteDaEquipe(incluida),
    ...slidesDoTour(equipeNoTour)
      .slice(0, 2)
      .flatMap((s) => [s.titulo, s.texto]),
  ];

  it("nem resultado, nem prazo, nem parceria, nem outro marketplace, nem os sete agentes na assinatura", () => {
    for (const texto of textos) for (const padrao of NAO_PROMETER) expect(texto, `"${texto}" bate em ${padrao}`).not.toMatch(padrao);
  });

  it("não usa travessão nem meia-risca", () => {
    for (const texto of textos) expect(texto).not.toMatch(/[—–]| -- /);
  });
});

describe("valor da oferta nunca escrito à mão", () => {
  it("nenhum arquivo de tela ou módulo traz o preço ou os créditos do plano por extenso", () => {
    const achados = arquivos(join(process.cwd(), "src")).filter((caminho) => /37,90|R\$\s?37\b|\b30 créditos/.test(readFileSync(caminho, "utf8")));
    expect(achados.map((c) => c.replace(process.cwd(), ""))).toEqual([]);
  });
});
