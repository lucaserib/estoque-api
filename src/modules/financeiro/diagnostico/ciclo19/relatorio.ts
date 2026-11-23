import {
  ROTULO_FAIXA,
  ROTULO_LOGISTICA,
  reais,
  type CobrancaDescartada,
  type Faixa,
  type GrupoLogistica,
  type ImpactoMes,
  type LinhaTabelaCobranca,
  type ListCostDiagnostico,
  type MargemProdutoDiagnostico,
  type ResultadoHipotese,
  type SondaAds,
  type TotalFrete,
} from "./analise";
import type { EsperadoVenda } from "./gabarito";

export interface DadosRelatorio {
  geradoEm: Date;
  conta: string;
  vendasAnalisadas: number;
  vendasComErro: number;
  errosFrequentes: Array<{ erro: string; vezes: number }>;
  aliquota: number;
  hipotese1: ResultadoHipotese;
  hipotese3: ResultadoHipotese;
  hipotese5: ResultadoHipotese;
  cobrancas: LinhaTabelaCobranca[];
  fretePorFaixa: TotalFrete[];
  fretePorLogistica: TotalFrete[];
  descartadas: CobrancaDescartada[];
  margens: MargemProdutoDiagnostico[];
  listCost: ListCostDiagnostico[];
  ads: SondaAds[];
  impacto: ImpactoMes[];
}

const ROTULO_SITUACAO = { CONFIRMADA: "confirmada", REFUTADA: "refutada", SEM_DADOS: "sem dados" } as const;
const ROTULO_CLASSE = { TARIFA: "tarifa", RETENCAO: "retenção", FRETE: "frete", DESCARTADA: "descartada" } as const;

function rotuloChave(chave: string): string {
  if (chave in ROTULO_FAIXA) return ROTULO_FAIXA[chave as Faixa];
  if (chave in ROTULO_LOGISTICA) return ROTULO_LOGISTICA[chave as GrupoLogistica];
  return chave;
}

function linhaHipotese(numero: number, nome: string, h: ResultadoHipotese): string {
  return `| ${numero} | ${nome} | ${ROTULO_SITUACAO[h.situacao]} | ${h.vendasAfetadas} de ${h.vendasAnalisadas} | ${reais(h.valor)} |`;
}

function secaoHipotese(titulo: string, h: ResultadoHipotese): string[] {
  return [
    `## ${titulo}`,
    "",
    `**${ROTULO_SITUACAO[h.situacao]}.** ${h.detalhe}`,
    "",
    `Vendas afetadas: ${h.vendasAfetadas} de ${h.vendasAnalisadas}. Valor na amostra: ${reais(h.valor)}.`,
    "",
    ...(h.exemplos.length ? h.exemplos.map((e) => `- ${e}`) : ["- Nenhum exemplo."]),
    "",
  ];
}

function tabelaFrete(titulo: string, totais: TotalFrete[]): string[] {
  return [
    `### ${titulo}`,
    "",
    "| Grupo | Vendas | Comparáveis | Vendedor gravado | Vendedor real | Diferença | Comprador gravado | Comprador real | Diferença | Subsídio do ML |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...totais.map(
      (t) =>
        `| ${rotuloChave(t.chave)} | ${t.vendas} | ${t.comparaveis} | ${reais(t.vendedorGravado)} | ${reais(t.vendedorReal)} | ${reais(
          t.vendedorGravado - t.vendedorReal
        )} | ${reais(t.compradorGravado)} | ${reais(t.compradorReal)} | ${reais(t.compradorGravado - t.compradorReal)} | ${reais(t.subsidioMl)} |`
    ),
    "",
  ];
}

export function montarRelatorio(d: DadosRelatorio): string {
  const refutadas = [
    ["Hipótese 1", d.hipotese1],
    ["Hipótese 3", d.hipotese3],
    ["Hipótese 5", d.hipotese5],
  ].filter(([, h]) => (h as ResultadoHipotese).situacao === "REFUTADA");

  const linhas: string[] = [
    "# Diagnóstico do Ciclo 19 com dado real",
    "",
    `Gerado em ${d.geradoEm.toISOString()} pelo \`npm run diagnostico:ciclo19\`, só com leitura. Conta: ${d.conta}. Vendas analisadas: ${d.vendasAnalisadas} (${d.vendasComErro} com alguma chamada que falhou). Alíquota usada hoje: ${(
      d.aliquota * 100
    ).toFixed(2)}%.`,
    "",
    "Sem token, nome, e-mail, CPF ou endereço de comprador. Valores em reais; \"real\" vem de `/shipments/{id}/costs` e de `charges_details` do pagamento, \"gravado\" é o que está hoje em `VendaCanal`.",
    "",
  ];

  if (refutadas.length) {
    linhas.push(
      "> **Refutado:** " +
        refutadas.map(([nome]) => nome).join(", ") +
        ". As fases seguintes não corrigem o que estas hipóteses diziam.",
      ""
    );
  }

  linhas.push(
    "## Resumo das hipóteses",
    "",
    "| # | Hipótese | Situação | Vendas | Valor na amostra |",
    "|---|---|---|---|---|",
    linhaHipotese(1, "Frete do comprador contado como custo do vendedor", d.hipotese1),
    linhaHipotese(3, "Cobranças do vendedor descartadas", d.hipotese3),
    linhaHipotese(5, "paid_amount menos total_amount inclui juros", d.hipotese5),
    ""
  );

  if (d.errosFrequentes.length) {
    linhas.push("Falhas nas chamadas:", "", ...d.errosFrequentes.map((e) => `- ${e.erro}: ${e.vezes}`), "");
  }

  linhas.push(
    "## Tabela de cobranças",
    "",
    "| name | type | from | to | Vezes | Soma | Hoje o Skubo trata como |",
    "|---|---|---|---|---|---|---|",
    ...d.cobrancas.map(
      (c) => `| ${c.nome || "-"} | ${c.tipo || "-"} | ${c.de} | ${c.para} | ${c.vezes} | ${reais(c.soma)} | ${ROTULO_CLASSE[c.classeHoje]} |`
    ),
    "",
    "## Frete gravado e frete real",
    "",
    ...tabelaFrete("Por faixa de preço", d.fretePorFaixa),
    ...tabelaFrete("Por logística", d.fretePorLogistica),
    ...secaoHipotese("Hipótese 1: frete do comprador contado como custo do vendedor", d.hipotese1),
    ...secaoHipotese("Hipótese 3: cobranças descartadas", d.hipotese3),
    "| name | type | Vezes | Soma | Abaixo de R$ 79 depois de 02/03/2026 | Soma nesse recorte |",
    "|---|---|---|---|---|---|",
    ...(d.descartadas.length
      ? d.descartadas.map(
          (c) =>
            `| ${c.nome || "-"} | ${c.tipo || "-"} | ${c.vezes} | ${reais(c.soma)} | ${c.vezesAbaixoDe79DepoisDeMarco} | ${reais(
              c.somaAbaixoDe79DepoisDeMarco
            )} |`
        )
      : ["| - | - | 0 | R$ 0,00 | 0 | R$ 0,00 |"]),
    "",
    ...secaoHipotese("Hipótese 5: juros no frete do comprador", d.hipotese5),
    "## Margem do produto",
    "",
    "Produtos que hoje aparecem com `MARGEM_NEGATIVA` e a margem refeita com frete real médio da amostra, imposto, embalagem e quantidade do kit.",
    "",
    "| SKU | Anúncio | Tipo | Preço | Margem hoje | Margem refeita | Frete hoje | Frete real médio | Imposto | Custo hoje | Custo certo | Observação |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|",
    ...(d.margens.length
      ? d.margens.map(
          (m) =>
            `| ${m.sku} | ${m.anuncio} | ${m.tipoAnuncio} | ${reais(m.preco)} | ${reais(m.margemHoje)} | ${
              m.margemRecalculada == null ? "-" : reais(m.margemRecalculada)
            } | ${reais(m.freteUsadoHoje)} | ${m.freteRealMedio == null ? "-" : reais(m.freteRealMedio)} | ${reais(m.imposto)} | ${reais(
              m.custoHoje
            )} | ${m.custoRecalculado == null ? "-" : reais(m.custoRecalculado)} | ${m.observacao} |`
        )
      : ["| - | - | - | - | - | - | - | - | - | - | - | nenhum produto com margem negativa |"]),
    "",
    "## list_cost e frete real",
    "",
    "Anúncios com frete grátis: o `mlCustoFrete` gravado na sincronização contra a média do custo real do envio por unidade nas vendas da amostra (só pedidos de um item).",
    "",
    "| Anúncio | Gravado | Real médio | Vendas | Diferença |",
    "|---|---|---|---|---|",
    ...(d.listCost.length
      ? d.listCost.map(
          (l) => `| ${l.anuncio} | ${reais(l.freteGravado)} | ${reais(l.freteRealMedio)} | ${l.vendas} | ${reais(l.diferenca)} |`
        )
      : ["| - | - | - | 0 | - |"]),
    "",
    "## Ads",
    "",
    "Cada chamada abaixo foi feita só com GET. A amostra mostra as chaves e o começo da resposta, sem token.",
    ""
  );

  for (const sonda of d.ads) {
    linhas.push(
      `### ${sonda.nome}`,
      "",
      `\`GET ${sonda.caminho}\`${sonda.apiVersion ? `, header \`Api-Version: ${sonda.apiVersion}\`` : ""}: HTTP ${sonda.status ?? "sem resposta"}.`,
      "",
      `Chaves: ${sonda.chaves.length ? sonda.chaves.map((c) => `\`${c}\``).join(", ") : "-"}`,
      "",
      "```json",
      sonda.amostra,
      "```",
      ""
    );
  }

  linhas.push(
    "## Impacto por mês",
    "",
    "Margem de contribuição de cada mês como está hoje e com cada correção. O frete vem da amostra aplicada às vendas de cada faixa e logística do mês (estimado); as cobranças descartadas usam as cobranças gravadas do mês com a proporção paga pelo vendedor vista na amostra; o imposto sobre o frete usa o frete do comprador gravado, ajustado pela diferença da amostra.",
    "",
    "| Mês | Vendas | Faturamento | Margem hoje | + frete do comprador | + frete do vendedor real | − cobranças descartadas | − imposto sobre o frete | Margem corrigida | Diferença |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...d.impacto.map(
      (m) =>
        `| ${m.competencia} | ${m.vendas} | ${reais(m.faturamento)} | ${reais(m.margemHoje)} | ${reais(m.freteDoComprador)} | ${reais(
          m.freteDoVendedorDiferente
        )} | ${reais(m.cobrancasDescartadas)} | ${reais(m.impostoSobreFrete)} | ${reais(m.margemCorrigida)} | ${reais(
          m.margemCorrigida - m.margemHoje
        )} |`
    ),
    ""
  );

  return linhas.join("\n");
}

export function montarGabaritoParaConferir(esperados: EsperadoVenda[], geradoEm: Date): string {
  return [
    "# Gabarito para conferir no Mercado Livre",
    "",
    `Gerado em ${geradoEm.toISOString()}. Abra cada pedido em Vendas no painel do Mercado Livre (Detalhe da venda) e confira os valores. Se algum não bater, me diga o pedido e o valor certo: o gabarito é corrigido e os testes refeitos.`,
    "",
    "| Pedido | Casos | Faturamento | Frete do comprador | Frete do vendedor | Subsídio do ML | Tarifas | Outras cobranças | Imposto | Custo | Ads | Margem | Total da nota |",
    "|---|---|---|---|---|---|---|---|---|---|---|---|---|",
    ...esperados.map((e) => {
      const extras = Object.values(e.cobrancasExtras).reduce((s, v) => s + v, 0);
      return `| ${e.pedido} | ${e.categorias.join(", ")} | ${reais(e.faturamento)} | ${
        e.freteComprador == null ? "-" : reais(e.freteComprador)
      } | ${e.freteVendedor == null ? "-" : reais(e.freteVendedor)} | ${e.subsidioMl == null ? "-" : reais(e.subsidioMl)} | ${reais(
        e.tarifaTotal
      )} | ${reais(extras)} | ${reais(e.imposto.valor)} | ${e.custo == null ? "-" : reais(e.custo)} | ${reais(e.ads)} | ${
        e.margemContribuicao == null ? "-" : reais(e.margemContribuicao)
      } | ${reais(e.totalNota)} |`;
    }),
    "",
    "Observações por pedido:",
    "",
    ...esperados.flatMap((e) => (e.observacoes.length ? [`- ${e.pedido}: ${e.observacoes.join("; ")}`] : [])),
    "",
  ].join("\n");
}
