import { z } from "zod";
import { calcularDesempenhoAnuncios } from "@/modules/anuncios/desempenho";
import { periodoSchema, resolverPeriodo, descreverPeriodo } from "./periodo";
import { definirFerramenta, percentual, reais, reaisOuZero } from "./tipos";

export const desempenhoAnuncios = definirFerramenta({
  nome: "desempenho_anuncios",
  rotulo: "Olhando o Mercado Ads",
  descricao:
    "Desempenho do Mercado Ads com foco em lucro: gasto, vendas por anúncio, ROAS, ACOS, TACOS, margem antes de ads, ROAS de equilíbrio, ROAS alvo da campanha, lucro por venda depois de ads, cobertura de estoque e a recomendação de cada anúncio. Use para 'meus anúncios pagos dão lucro', 'qual campanha está no prejuízo' e 'o que anunciar'. O Skubo só lê o Mercado Ads; mudanças são feitas lá.",
  esquema: periodoSchema.extend({
    somenteComRecomendacao: z.boolean().optional().describe("Só anúncios com alguma ação recomendada."),
  }),
  permissao: "VER_CUSTO",
  async executar(contexto, entrada) {
    const periodo = resolverPeriodo(entrada, contexto.agora);
    const dados = await calcularDesempenhoAnuncios(contexto.contaId, periodo.desde, periodo.ate, contexto.agora);
    const anuncios = dados.anuncios
      .filter((a) => !entrada.somenteComRecomendacao || (a.recomendacao.tipo !== "OK" && a.recomendacao.tipo !== "SEM_DADOS"))
      .slice(0, 40)
      .map((a) => ({
        mlItemId: a.mlItemId,
        titulo: a.titulo,
        gasto: reaisOuZero(a.gasto),
        vendasDiretas: reaisOuZero(a.valorDireto),
        vendasIndiretas: reaisOuZero(a.valorIndireto),
        roas: a.roas,
        acos: percentual(a.acos),
        tacos: percentual(a.tacos),
        margemAntesDeAds: percentual(a.margemAntesAdsPercentual),
        roasEquilibrio: a.recomendacao.roasEquilibrio,
        roasAlvoCampanha: a.roasAlvo,
        margemPorVendaDepoisDeAds: reais(a.lucroPorVendaDepoisDeAds),
        coberturaDias: a.coberturaDias == null ? null : Math.round(a.coberturaDias),
        recomendacao: a.recomendacao.mensagem,
      }));
    return {
      fonte: "Mercado Ads (tela Anúncios)",
      periodo: descreverPeriodo(periodo),
      leituraComFalha: dados.erroLeitura,
      resumo: {
        gasto: reaisOuZero(dados.resumo.gasto),
        vendasPorAds: reaisOuZero(dados.resumo.vendasPorAds),
        roas: dados.resumo.roas,
        acos: percentual(dados.resumo.acos),
        tacos: percentual(dados.resumo.tacos),
        margemDepoisDeAds: reaisOuZero(dados.resumo.lucroDepoisDeAds),
      },
      anuncios,
      campanhas: dados.campanhas.map((c) => ({
        nome: c.nome,
        status: c.status,
        estrategia: c.strategy,
        roasAlvo: c.roasAlvo,
        gasto: reaisOuZero(c.gasto),
        roas: c.roas,
      })),
      tela: "/anuncios",
    };
  },
});
