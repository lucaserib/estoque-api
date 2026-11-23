# Fontes de dados financeiros — Mercado Livre

Documento de referência do Ciclo 7 (módulo Financeiro). Cada linha diz de onde vem um número, qual confiança ele tem e se já foi confirmado contra um pedido real. Atualizar sempre que o diagnóstico (`GET /api/financeiro/diagnostico/mercado-livre?pedido=<id>`, só ADMIN) revelar divergência.

Este ambiente de desenvolvimento não alcança `api.mercadolibre.com` (bloqueado por `PolicyAgent` do próprio ML — confirmado no Ciclo 6). Os formatos abaixo vêm de documentação oficial e exemplos de resposta publicados por terceiros, **nenhum confirmado contra uma conta real nesta sessão**. Rodar o diagnóstico em produção é o próximo passo antes de confiar nestes números.

| Campo | Endpoint | Caminho na resposta | Confiança | Status |
|---|---|---|---|---|
| Faturamento bruto do item | `GET /orders/{id}` | `order_items[].unit_price × quantity` | CONFIRMADO (já usado desde o Ciclo 6, `sales-complete`) | Em uso |
| Tarifa de venda | `GET /orders/{id}` | `order_items[].sale_fee` | **Não confirmado se é por unidade ou por linha** — o Ciclo 6 assume por unidade (`sale_fee × quantity`) em `sales-complete/route.ts`; documentação pública encontrada é ambígua. **Ação**: conferir no diagnóstico com um pedido de quantidade > 1 e comparar com o valor da tarifa mostrado no painel do ML para aquele pedido. | Pendente de confirmação real |
| Desconto e quem custeia | `GET /orders/{id}/discounts` | `full` (desconto unitário total), `seller` (parte custeada pelo vendedor); pode haver mais de um desconto por venda (campanha, cupom, cashback) | ESTIMADO até confirmação — campos confirmados via documentação, não contra um pedido real | Pendente de confirmação real |
| Custo do frete pago pelo vendedor | `GET /shipments/{shippingId}/costs` | `senders[0].cost` menos `senders[0].compensations[].amount` (ou `compensation`, campo único visto em alguns exemplos — **confirmar qual dos dois o formato real usa**) | CONFIRMADO parcialmente no Ciclo 6 (`senders[0].cost` já em uso em `sales-complete`); a subtração de compensação é nova nesta fase | Pendente de confirmação real |
| Data de liberação do dinheiro | `GET /orders/{id}` → `payments[].money_release_date` (ISO 8601) | — | ESTIMADO — campo confirmado via documentação de Billing Reports, não visto num pedido real ainda | Pendente de confirmação real |
| Status do pagamento | `GET /orders/{id}` → `payments[].status` | — | CONFIRMADO (uso indireto já existente) | Em uso |
| Frete cobrado do comprador | `GET /orders/{id}` → `shipping` (campo solto hoje, tipo `Record<string, unknown>`) | — | A confirmar o nome exato do campo (`shipping.cost`? vem calculado no próprio `order_items`?) | Pendente de confirmação real |
| Cancelado × devolvido | `GET /orders/{id}` → `order.status === "cancelled"` + `order.order_request.return` (presença/truthiness) | ESTIMADO — campo já existia tipado no projeto (`order_request.return?: string`), mas nunca foi visto num pedido real. O mapeador (Fase 3) usa isso para decidir `CANCELADA` × `DEVOLVIDA`; sem esse campo, qualquer `cancelled` com pagamento aprovado vira `CANCELADA` | Pendente de confirmação real |
| Full × Flex × envio normal | `GET /orders/{id}` → `shipping.logistic_type` (`"fulfillment"` = Full, `"self_service"` = Flex, outros = envio padrão do ML) | ESTIMADO — valores de `logistic_type` vieram de documentação/exemplos públicos, não de um pedido real desta conta | Pendente de confirmação real |

## Perguntas abertas que o diagnóstico em produção precisa responder

1. `sale_fee` é por unidade ou já é o total da linha? (crítico — afeta toda tarifa calculada na DRE)
2. O campo de compensação em `/shipments/{id}/costs` é `compensation` (número único) ou `compensations` (lista de objetos com `amount`)? Os dois formatos aparecem em exemplos diferentes encontrados.
3. `discounts.seller` já vem em centavos por unidade, ou é a porcentagem?
4. Pedidos Full têm algum campo adicional de custo de armazenagem embutido no pedido, ou isso só aparece na cobrança mensal (Fase 4)?
5. `money_release_date` está mesmo dentro de `order.payments[]`, ou precisa de uma chamada separada a `/payments/{id}`?
6. `order_request.return` é mesmo o campo que indica devolução? Que valores ele assume (string de status? presença já basta?) — a Fase 3 implementou a melhor hipótese disponível (qualquer valor truthy = devolução), sem conseguir testar contra um pedido devolvido de verdade. Enquanto não confirmado, toda devolução real provavelmente está sendo registrada como `CANCELADA` em vez de `DEVOLVIDA` — as duas zeram a venda da mesma forma na margem, então o número financeiro não erra, só a categorização.

## Product Ads e Billing (Fase 4) — menor confiança de todo o ciclo

Diferente de pedidos/descontos/frete (APIs centrais e estáveis do ML, já usadas desde o Ciclo 6), estas duas integrações foram escritas de memória, contra documentação pública, **sem nenhuma confirmação de que o endpoint em si existe no caminho usado**. Qualquer falha (404, formato inesperado) já é tratada sem quebrar o cron — a lista fica vazia e a conta simplesmente não tem dado de ads/cobrança naquele dia, até alguém corrigir o endpoint com dado real.

| Campo | Endpoint (melhor esforço) | Confiança | Status |
|---|---|---|---|
| Anunciante (advertiser_id) | `GET /advertising/advertisers?product_id=PADS`, header `Api-Version: 1` | Caminho e versão confirmados em produção (Ciclo 11) — o código usava `Api-Version: 2`, corrigido para `1` | Confirmado o caminho; nomes de métrica diárias por campanha/anúncio ainda pendentes |
| Métricas de ads por dia | `GET /advertising/product_ads/ads?advertiser_id=&date_from=&date_to=` (header `Api-Version: 2`, mantido — só o endpoint de anunciante teve a versão corrigida) | Caminho da URL e nomes de métrica (`cost`, `clicks`, `prints`, `direct_amount`, `direct_items_quantity`) não confirmados; sem esse detalhamento por campanha/anúncio, a DRE usa o PADS da fatura como fallback (nunca os dois somados — `motor.ts`'s `origemAds`) | Pendente de confirmação real |
| Detalhe de cobrança mensal | `GET /billing/integration/periods/key/{AAAA-MM-01}/group/ML/details?document_type=BILL\|CREDIT_NOTE&sort_by=ID&order_by=ASC&from_id=<último id>` (Ciclo 8: corrigida a paginação, que usava `paging.next_from_id`, inexistente na resposta real — só a primeira página de até 1000 itens era lida) | Nomes de campo de cada linha (`charge_type`/`amount`/`order_id`) continuam um palpite; `PADS` (Product Ads) confirmado pelo prompt do Ciclo 8 | Paginação corrigida; nomes de campo pendentes de confirmação real |
| Notas de crédito da fatura | `document_type=CREDIT_NOTE` no mesmo endpoint acima (Ciclo 8) | Mesmo endpoint de BILL, mesma confiança nos nomes de campo | Pendente de confirmação real |
| Claims (devolução/mediação) | `GET /post-purchase/v1/claims/search?resource=order&resource_id=<pedido>` — exposto no diagnóstico (`?tipo=claims&pedido=`) desde o Ciclo 8, sem normalizador ainda | Endpoint e formato (`resource`/`resource_id`) não confirmados | Pendente de confirmação real |
| Liberação via Mercado Pago | `GET https://api.mercadopago.com/v1/payments/{id}` — exposto no diagnóstico (`?tipo=pagamento&id=`) desde o Ciclo 8; usado por `obterLiberacaoPagamento` com fallback para estimativa por `diasLiberacaoPadrao` | Host diferente (`api.mercadopago.com`), nomes de campo (`money_release_date`, `transaction_details.net_received_amount`) não confirmados | Pendente de confirmação real |
| Relatório de liberação do Mercado Pago | `GET https://api.mercadopago.com/v1/account/release_report?begin_date=&end_date=` usando o mesmo token OAuth da conta ML | Host diferente (`api.mercadopago.com`), nem se o token do ML é aceito aqui foi confirmado. Etapa opcional, desligada por padrão (`ConfiguracaoGeral.usarRelatorioLiberacaoMercadoPago`), só para conferência manual — nunca alimenta a DRE. | Pendente de confirmação real |

Mapeamento de `charge_type` → `tipoNormalizado` em `canais/mercadoLivre/mapeadorCobrancas.ts`: qualquer código fora do mapa cai em `NAO_MAPEADO` com o valor preservado (nunca descartado), para a tela de configurações (Fase 7) listar para revisão manual — exatamente como o prompt pede.

## Ciclo 8 — confirmado em produção (17/10/2026, conta LEAPSTORE)

Testado com 3 pedidos reais (comum, 2 unidades, cancelado pós-pagamento). Substitui as perguntas abertas correspondentes acima.

| Campo | Confirmado |
|---|---|
| `order.id`, `shipping.id`, `payments[].id` | Vêm como **número** na resposta real, não string — `pedidoSchema`/`envioSchema`/`pagamentoSchema` em `canais/mercadoLivre/esquemas.ts` convertem para string; `mapearPedido` também força `String(pedido.id)`. |
| `sale_fee` | Por unidade, confirmado (2,99 em pedido de 1 e de 2 unidades, mesmo anúncio) — mantém `sale_fee × quantity`. |
| `GET /orders/{id}/discounts` | Formato real é `{details:[{items:[{amounts:{total,seller}}], supplier:{funding_mode,offer_id}}]}`, não `{full,seller}` no topo. `unit_price` já vem líquido do desconto — `descontoVendedor` é informativo, não é subtraído de receita/imposto/margem/valorLiquidoReceber. `total − seller` é quanto o próprio ML custeou (`descontoCusteadoMl`, por item). |
| `GET /shipments/{id}/costs` | `senders[0].cost` e `senders[0].compensation`/`compensations` confirmados como já implementado (Ciclo 7). |
| Cancelamento pós-pagamento | `paid_amount` zera depois de um estorno — não serve para detectar se houve pagamento. `mapearStatus` passou a olhar o histórico de `payments[].status` (`approved`, `refunded`, `partially_refunded`, `charged_back`, `in_mediation`) com `transaction_amount > 0`. `cancel_detail.date` é a data real do cancelamento (fallback `last_updated`). |
| `shipping.logistic_type` | **Não vem no pedido** — o payload real só traz `{id}`. A logística confiável vem de `GET /shipments/{id}` (`mapearEnvio`), chamada separadamente pela ingestão antes de resolver o frete. |
| `money_release_date` | **Não vem nos pagamentos do pedido.** Fase 1 implementou busca em `GET https://api.mercadopago.com/v1/payments/{id}` (`obterLiberacaoPagamento`) — **não confirmado contra uma resposta real**, nomes de campo (`money_release_date`, `transaction_details.net_received_amount`) vieram de documentação pública. Sem resposta, cai em estimativa por `ConfiguracaoGeral.diasLiberacaoPadrao`. |

### Ainda não confirmado (introduzido na Fase 1 do Ciclo 8)

- `GET /shipments/{id}` devolvendo `order_id` (usado para religar o webhook de `shipments` ao pedido) — não confirmado.
- `GET /post-purchase/v1/claims/{id}` devolvendo `resource`/`resource_id` (usado no webhook de `claims`) — endpoint e formato não confirmados.
- `GET https://api.mercadopago.com/v1/payments/{id}` devolvendo `order.id` (usado no webhook de `payments` para religar ao pedido) — não confirmado.
- Devoluções (frete de retorno cobrado do vendedor via claims) e Full/Flex além do `logistic_type` básico: pendente para uma fase seguinte.

## Ciclo 9 — confirmado em produção (18/10/2026, conta LEAPSTORE, pedido 2000019043297364)

A fonte real de tarifa, frete e retenção por venda **não é** `sale_fee`/`/shipments/{id}/costs` (estimativas), é o pagamento no Mercado Pago.

| Campo | Confirmado |
|---|---|
| `GET https://api.mercadopago.com/v1/payments/{id}` | `fee_details` vem **vazio**; a fonte real é `charges_details[]`, com `name`, `type`, `accounts.{from,to}`, `amounts.{original,refunded}`, `metadata`, `reserve_id` (quando aplicável). |
| Tarifa de venda | Soma de `ml_sale_fee` + `mp_processing_fee` + qualquer `mp_financing_*` (ex.: `mp_financing_1x_fee`). No pedido de referência: `0,04 + 0,71 + 2,24 = 2,99`, igual ao `sale_fee` do pedido — a estimativa antiga já batia neste caso, mas não detalhava por componente nem cobria estorno parcial (`amounts.refunded`). |
| Frete do vendedor | Soma das cobranças com `type: "shipping"` ou nome iniciado por `shp_` (ex.: `shp_fulfillment`, 6,85). Tem prioridade sobre `/shipments/{id}/costs` quando o pagamento está disponível. |
| Retenção de dívida | `fee_spl` (e qualquer cobrança com `metadata.source === "direct-charges"` ou `reserve_id` presente) — o ML descontando da venda para quitar fatura/Full/ads. **Fica fora da margem de contribuição da venda** (não é custo do produto), mas reduz o líquido recebido e entra no fluxo de caixa. No pedido de referência: `fee_spl` 12,14, com `metadata.source: "direct-charges"` e `reserve_id` preenchido. Importante: `fee_spl.type` é `"fee"` — **igual ao tipo das tarifas** — por isso a checagem de retenção precisa vir antes da checagem de tarifa por nome exato (`mapeadorPagamento.ts`), nunca só por `type`. |
| Líquido a receber | `transaction_details.net_received_amount` (12,72 no pedido de referência) — usado direto, sem recalcular a partir dos componentes. |
| Liberação | `money_release_date`/`money_release_status` já confirmados desde o Ciclo 8 continuam vindo do mesmo payload. |
| Pagamento vinculado ao pedido | `payments[].id` dentro do pedido (`/orders/{id}` ou `/orders/search`) — usado como `pagamentoExternoId` para buscar o pagamento detalhado; prioriza o pagamento `approved`, cai para o primeiro da lista se nenhum estiver aprovado. |

Sem pagamento disponível (pedido ainda não tem `payments[]`, ou a chamada ao Mercado Pago falha), a venda continua usando a estimativa antiga (`sale_fee` por item, `/shipments/{id}/costs`), marcada `confianca: ESTIMADO` — nenhum número passa a faltar por causa desta mudança.

## Ciclo 9, Fase 4 — saldo da carteira Mercado Pago (não confirmado)

| Campo | Endpoint | Status |
|---|---|---|
| Saldo disponível e a liberar | `GET https://api.mercadopago.com/users/{mlUserId}/mercadopago_account/balance` (`available_balance`, `unavailable_balance`, `total_amount`) | **Pendente de confirmação real** — este ambiente não alcança `api.mercadopago.com` (mesma limitação de rede documentada nas seções acima). Exposto no diagnóstico (`?tipo=saldo`) para confirmar em produção. Qualquer falha (404, formato inesperado) devolve `disponivel`/`aLiberar` nulos com `confianca: ESTIMADO`, nunca um valor inventado. |

Enquanto não confirmado, a conta financeira automática "Mercado Pago — `<apelido>`" (criada em toda sincronização, `ContaFinanceira.automatica = true`, `contaCanalId` = id da `MercadoLivreAccount`) fica com `saldoAtual` calculado por lançamentos pagos (igual a qualquer outra conta), não pelo saldo da API — só passa a usar o valor da API quando a primeira resposta `CONFIRMADO` chegar.

## Como usar o diagnóstico

```
GET /api/financeiro/diagnostico/mercado-livre?pedido=<id_do_pedido>
```

Requer sessão ADMIN. Usa a primeira conta ML ativa da conta (ou `?accountId=<id>` para escolher outra). Devolve o pedido, os descontos, o custo do envio e os pagamentos **sem token e sem dado pessoal do comprador** (e-mail, nome, endereço, cartão). Rodar com pelo menos 3 pedidos reais antes de confiar nos mapeadores da Fase 3: um comum, um Full, um com desconto/cupom.

## Ciclo 19: o que passou a ser usado (provado com a conta real em 22/11/2026)

O diagnóstico `npm run diagnostico:ciclo19` (só leitura) rodou contra a conta principal em 22/11/2026, com uma amostra de 215 vendas dos últimos 120 dias, quase todas Full e abaixo de R$ 79. O relatório completo fica só na máquina de quem rodou (`docs/diagnosticos/`, fora do git, porque tem os números da loja e o repositório é público).

| Campo | Endpoint | Caminho | Uso no Skubo | Status |
|---|---|---|---|---|
| Frete que o comprador pagou | `GET /shipments/{id}/costs` | `receiver.cost` | Fonte principal do frete do comprador | Confirmado |
| Frete que o vendedor pagou | `GET /shipments/{id}/costs` | `senders[]` do `user_id` do vendedor, `cost − compensations` | Fonte principal do frete do vendedor | Confirmado: em 180 das 215 vendas é exatamente a cobrança de frete do pagamento menos o frete que o comprador pagou; o resto é pacote (a cobrança de um pedido leva o frete do envio inteiro) ou pedido antigo com o frete do comprador dentro de `transaction_amount` |
| Subsídio do ML | `GET /shipments/{id}/costs` | `gross_amount − receiver.cost − remetente` | `VendaCanal.subsidioFreteMl` | Confirmado; venda cancelada fica com subsídio zero |
| Quem pagou cada cobrança | `GET /v1/payments/{id}` | `charges_details[].accounts.from` (`collector` = vendedor) | Só o que sai do `collector` vira custo | Confirmado: `net_received_amount` = `transaction_amount` + `shipping_amount` + repasses do comprador − cobranças do `collector` em 201 das 215 vendas (as outras são pacote ou devolução) |
| Juros do parcelamento | `GET /v1/payments/{id}` | `financing_transfer` (do `payer` para o `collector`) e `financing_fee` (do `collector` para o `mp`) | A `financing_fee` compensada pelo repasse vira `REPASSE_COMPRADOR` e não entra na margem | Confirmado: nas 24 vendas parceladas as duas cobranças têm o mesmo valor |
| Frete pago pelo comprador no pagamento | `GET /v1/payments/{id}` | `shipping_amount` | Reserva sem custos do envio | Confirmado |
| `paid_amount − total_amount` em venda parcelada | `GET /orders/{id}` | | Não é usado com parcelamento | Refutado que inclua juros (0 de 13 vendas parceladas); a proteção não muda nenhum número |
| Cobranças sem classificação | `GET /v1/payments/{id}` | `charges_details[].name` fora de tarifa, frete e retenção | Viram `outrasTarifasMl` e aparecem na Conferência | Nenhuma na amostra depois do repasse do comprador; `fee_spl` continua retenção de dívida, `coupon_code` e `cashback-crypto` são pagos pelo ML ou pelo MP |
| Anunciante | `GET /advertising/advertisers?product_id=PADS`, `Api-Version: 1` | `advertisers[0].advertiser_id`, `site_id` | Primeiro passo do Mercado Ads | Confirmado |
| Product Ads por anúncio | `GET /advertising/{site}/advertisers/{id}/product_ads/ads/search`, `Api-Version: 2` | `results[].item_id`, `campaign_id`, `metrics.cost` e demais métricas | Gasto, vendas diretas e indiretas por dia (`date_from` = `date_to`) | Confirmado, aceita `limit=100`. O caminho com `/marketplace` na frente também responde; o sem site e o antigo `/advertising/product_ads/ads` dão 404 |
| Campanhas | `GET /advertising/{site}/advertisers/{id}/product_ads/campaigns/search`, `Api-Version: 2` | `results[]` com `name`, `status`, `strategy`, `budget`, `acos_target`, `roas_target`, `metrics` | `CampanhaAds` | Confirmado, aceita `limit=100`; `aggregation_type=DAILY` devolve o total por dia |
