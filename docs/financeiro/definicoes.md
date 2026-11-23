# Financeiro: definições (fonte única)

Todas as telas (Visão geral, DRE, Vendas, Produtos, Por logística, Conferência, Impostos, Anúncios e o dashboard principal) calculam pelo mesmo código: `src/modules/financeiro/relatorios/motor.ts` para a venda e o período, e `src/modules/financeiro/dominio/margemProduto.ts` para a margem de cada anúncio. Se um número diverge entre duas telas, o erro está nos dados de entrada, não numa fórmula paralela. O teste `margemUnica.test.ts` falha se alguém calcular margem fora desses lugares.

Todo número importante devolve a **memória do cálculo** (`dominio/memoria.ts`): as parcelas, a fonte de cada uma e o selo `confirmado`, `estimado` ou `faltando`. A tela só mostra a memória que o cálculo devolveu (componente `OrigemDoValor`).

## Em que dia uma venda cai
- Pela **data de criação do pedido** (`date_created`) no fuso **America/Sao_Paulo**, como o painel de vendas do Mercado Livre e a Conferência.
- Os períodos vão do início do primeiro dia ao fim do último dia em SP e incluem o dia de hoje.

## Status
- **Válida**: `PAGA`, `DEVOLVIDA_PARCIAL`, `EM_MEDIACAO`.
- **Cancelada**: `CANCELADA` e `DEVOLVIDA`. O valor vai para "Cancelamentos e devoluções", fora do faturamento.
- **Devolução parcial**: continua válida; só o valor estornado sai do faturamento.

## Frete em três partes
Fonte principal: `GET /shipments/{id}/costs` (`dominio/frete.ts`, `decomporFrete`).

| Parte | De onde vem |
|---|---|
| Frete que o comprador pagou | `receiver.cost` |
| Frete que você pagou | custo do remetente do vendedor (`senders[]` com o seu `user_id`) menos as compensações |
| Subsídio do Mercado Livre | `gross_amount − comprador − vendedor`, nunca negativo |

- As cobranças de frete do pagamento (`charges_details`) ficam como **conferência**: a diferença vai para `freteDiferencaPagamento` e aparece na Conferência quando passa de R$ 0,50.
- Sem custos do envio, o frete do vendedor vem das cobranças de frete do pagamento **menos** o frete que o comprador pagou no próprio pagamento (`shipping_amount`), marcado como estimado; depois o frete do produto, a regra da logística ou o ajuste manual.
- Só conta como custo seu a cobrança que sai da sua conta (`accounts.from = collector`). Cobrança paga pelo comprador nunca vira frete do vendedor.
- Frete do comprador no pedido: `payments[].shipping_cost`; `paid_amount − total_amount` só sem parcelamento (com parcelamento a diferença inclui juros).
- **Pacote**: os custos do envio (as três partes) são divididos entre os pedidos do mesmo envio pelo valor dos produtos, uma vez só.
- Provado com a conta real em 22/11/2026: a cobrança de frete do pagamento menos o frete que o comprador pagou é exatamente o custo do vendedor nos custos do envio; a diferença que aparecia era o frete do comprador passando pela sua conta. Detalhes em `fontes-mercado-livre.md`, seção do Ciclo 19.

## Linhas
| Linha | Regra |
|---|---|
| Vendas brutas | Σ preço × quantidade de todos os pedidos (inclusive cancelados) |
| Cancelamentos e devoluções | valor dos cancelados + estornos parciais |
| **Faturamento** | vendas brutas − cancelamentos. **Bate com o Mercado Livre.** |
| **Faturamento com frete** | faturamento + frete pago pelo comprador. **É o total da nota fiscal de venda.** O frete que você paga não entra. |
| Frete no faturamento | depende do modo (abaixo) |
| Receita bruta | faturamento ± frete no faturamento + outras receitas lançadas |
| Impostos | alíquota da competência de cada venda × base (abaixo); ou os lançamentos de imposto, se a conta não usa a estimativa |
| Tarifas | tarifa de venda + processamento do Mercado Pago + parcelamento (`charges_details`), mais **outras cobranças do Mercado Livre** pagas por você que não são tarifa, frete nem retenção (`outrasTarifasMl`). O que o comprador repassa para você no mesmo pagamento (`financing_transfer`, os juros do parcelamento) abate essas cobranças: a `financing_fee` compensada fica como `REPASSE_COMPRADOR` e não entra. Antes do detalhe chegar, vale o `sale_fee` do pedido. |
| Frete | só o frete que você pagou (acima) |
| Publicidade | gasto diário do Mercado Ads quando existir; senão a cobrança PADS da fatura. Nunca os dois. |
| Fatura do ML | cobranças da fatura sem venda associada (armazenagem e serviços do Full, fretes de devolução, outras) |
| CMV | custo unitário congelado na venda × quantidade |
| **Margem de contribuição** | receita líquida − tarifas − frete − publicidade − fatura do ML − CMV |
| Despesas operacionais | lançamentos de despesa do grupo DESPESA_OPERACIONAL com competência no período |
| **Lucro líquido** | margem − despesas operacionais ± resultado financeiro ± não operacional − IR/CSLL (fora do Simples) |
| % | sempre sobre a receita bruta |

## Imposto
- **Alíquota por competência**: a do mês da venda (`AliquotaMensal`, lançada em Financeiro → Impostos ou pelo Kubo). Sem alíquota do mês, usa a do último mês informado, marcada como estimada; antes de qualquer mês informado, a alíquota padrão.
- **Base**: faturamento + frete do comprador quando a nota leva o frete (`ConfiguracaoGeral.notaIncluiFrete`, padrão sim); senão só o faturamento.
- **Simples Nacional, Anexo I**: o Skubo calcula uma alíquota sugerida pelo faturamento dos 12 meses anteriores (RBT12, notas de produto + frete do comprador) com a tabela da LC 155/2016 (`dominio/simplesNacional.ts`): alíquota efetiva = (RBT12 × nominal − parcela a deduzir) ÷ RBT12. Ela não substitui a do contador; avisa quando diverge mais de 0,5 ponto ou quando a loja muda de faixa.
- **Lucro Presumido e Real**: alíquota padrão = soma dos tributos informados pelo contador (PIS, COFINS, ICMS, IRPJ, CSLL). DIFAL e ST não são calculados.
- **Reforma (IBS/CBS)**: a opção de 2027 fica guardada; nenhum cálculo neste momento.

## Margem do anúncio (uma margem só)
`calcularMargemDoAnuncio`, por anúncio (Clássico, Premium e kit de quantidade têm margens próprias):

| Parcela | Origem |
|---|---|
| Preço | preço do anúncio |
| Tarifa | média das tarifas (com outras cobranças) das últimas 30 vendas do anúncio; sem venda, a tarifa do anúncio (`listing_prices`), estimada |
| Frete | média do frete que você pagou nas últimas 30 vendas; sem venda e sem frete grátis, zero (o comprador paga); sem venda e com frete grátis, a cotação do anúncio, estimada |
| Imposto | alíquota do mês × (preço + frete médio do comprador quando a nota leva o frete) |
| Custo | custo médio + embalagem; kit = Σ componente × quantidade + embalagem; faltando componente, sem custo |
| Ads | gasto por unidade dos últimos 30 dias, à parte ("antes de ads" e "depois de ads") |

ROAS de equilíbrio = 1 ÷ margem antes de ads.

## Custo de aquisição
- Pedido de compra: o custo unitário efetivo de cada linha = (valor da linha + parte do frete, IPI, ST, seguro e outras despesas − parte do desconto) ÷ (quantidade × multiplicador), rateado pelo valor das linhas. É ele que entra no custo médio.
- NF-e de compra: custo do item = `vProd + vFrete + vSeg + vOutro − vDesc + vIPI + vICMSST`, dividido pelas unidades.

## Publicidade por produto
O gasto de cada anúncio no período entra no produto do período, tenha ou não venda no mesmo dia. A soma dos produtos bate com a linha de publicidade da DRE quando o ads vem do gasto diário.

## Modo de faturamento (Ajustes do financeiro)
| Modo | Faturamento | Frete como custo |
|---|---|---|
| `PRODUTOS` (igual ao ML) | produtos | frete do vendedor |
| `PRODUTOS_E_FRETE_COMPRADOR` (padrão de conta nova, porque a nota leva o frete) | produtos + frete do comprador | frete do vendedor + frete do comprador (repasse) |
| `PRODUTOS_MENOS_FRETE` | produtos − frete do vendedor | já descontado |
| `PRODUTOS_E_FRETE_TOTAL` | produtos + frete do vendedor + do comprador | frete do comprador |

A margem é a mesma nos modos. Só muda onde o frete aparece.

## Qualidade dos dados
- **Sem custo**: a venda entra com CMV zero e é contada em "vendas sem custo". A memória do lucro mostra o custo como faltando.
- **Aguardando detalhes**: gravada pela etapa rápida e ainda sem o pagamento do Mercado Pago. Tarifa pelo `sale_fee`, frete pela regra ou pelo valor confirmado anterior.

## Sincronização
1. **Etapa rápida (lote)**: `/orders/search`, 50 pedidos por chamada.
2. **Detalhamento**: pagamento no Mercado Pago, custos do envio e logística, 4 por vez, desiste depois de 5 falhas.
3. **Fila** (`TarefaSincronizacaoFinanceira`): importação por período, incremental, fatura e ads. Falha na leitura de ads fica gravada na tarefa e aparece em Anúncios e na Conferência.
4. **Quem move a fila**: as telas do Financeiro, o botão "Atualizar dados", os webhooks e o cron diário (que também grava a conferência do mês, mostrada no painel).
5. **Reimportação automática**: quando a regra muda, `VERSAO_DADOS_FINANCEIROS` sobe e o app reimporta 400 dias uma vez. Na versão 11 (Ciclo 19), antes de reimportar grava um retrato de 14 meses com as regras antigas e, ao terminar, o retrato novo e o aviso para a loja.

## Saldo
- A API de saldo do Mercado Pago responde 403 para o token do Mercado Livre. O saldo da carteira é calculado: último saldo informado + líquido das vendas liberadas + lançamentos pagos.
