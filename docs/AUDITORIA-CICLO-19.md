# Auditoria do Ciclo 19: números certos, produto vivo ou parado, Kubo que entrevista

Plano: `PROMPT-CICLO-19-NUMEROS-CERTOS.md`. Nada foi commitado nem publicado (instrução do plano). As mudanças de domínio/e-mail de 21/11/2026 (contato@skuboapp.com) também continuam fora de commit, nos mesmos arquivos de trabalho.

## Situação da prova com dado real

A Fase 0 pede ler a produção (`vercel env pull .env.producao` + banco e API do Mercado Livre). Neste ambiente essa leitura foi **recusada pela trava de permissões** duas vezes (22/11/2026), então nenhuma hipótese foi provada ou refutada aqui. O que foi feito:

- O diagnóstico está pronto para rodar na sua máquina, com um comando (seção Fase 0).
- As fases que não dependem da prova foram feitas inteiras.
- As fases de frete seguem a regra do plano (custos do envio como fonte principal, cobranças do pagamento como conferência). Se a hipótese for falsa, essa regra não muda nada nos números, porque as duas fontes já concordam. O gabarito (Fase 1) é que confirma, e ele depende de você rodar o diagnóstico.

## Fase 0: diagnóstico com dado real

Comando, na raiz do repositório:

```
npx vercel env pull .env.producao --environment production
npm run diagnostico:ciclo19 -- --gabarito
```

- `scripts/diagnostico-ciclo19.ts` (+ `scripts/diagnostico-ciclo19-env.ts`, que lê `.env.producao`, fora do git).
- Banco: uma única transação com `SET TRANSACTION READ ONLY` antes de qualquer consulta; o Postgres recusa qualquer escrita dentro dela. Testado contra um Postgres descartável.
- Mercado Livre e Mercado Pago: só `GET`. **O script não renova o token** (renovar grava o token novo no banco e o refresh do ML é de uso único, então renovar fora do app quebraria a conexão da produção). Com o token vencido ele para e pede para abrir o Financeiro no Skubo, que renova sozinho.
- Amostra: até 200 vendas válidas dos últimos 120 dias, revezando entre baldes de faixa de preço (abaixo de R$ 19, R$ 19 a R$ 78,99, R$ 79 ou mais) × logística (Full, Flex, coleta/agência, outra) × pacote × kit; mais os irmãos de cada pacote e até 15 canceladas/devolvidas. Opções: `--limite`, `--dias`, `--conta-ml <apelido ou id>` (padrão: a conta cujo apelido contém "leap").
- Por venda: `GET /orders/{id}`, `GET https://api.mercadopago.com/v1/payments/{id}`, `GET /shipments/{id}/costs`.
- Ads: o anunciante e nove caminhos candidatos de Product Ads (o atual, o legado de campanhas e as variações com site, `marketplace` e sem site para campanhas, anúncios e itens, com `metrics`, `metrics_summary` e `aggregation_type=DAILY`). A documentação do ML (`developers.mercadolivre.com.br`) recusa leitura automática (HTTP 403), por isso o script testa as variações e o relatório diz qual respondeu e com que chaves.
- Saída: `docs/diagnosticos/2026-11-ciclo19.md` (relatório) e `docs/diagnosticos/dados/amostra-ciclo19.json` (respostas anonimizadas, fora do git). Com `--gabarito`, também as 12 vendas do gabarito e `docs/diagnosticos/gabarito-para-conferir.md`.
- Anonimização por lista branca de campos (`modules/financeiro/diagnostico/ciclo19/anonimizar.ts`): nada de comprador, cartão, documento ou endereço; o remetente do envio vira `eh_vendedor: true/false`, sem `user_id`.
- A classificação "como o Skubo faz hoje" ficou congelada em `analise.ts` (`classificarComoHoje`), para o relatório continuar comparando com a regra antiga mesmo depois das correções.
- Impacto por mês: margem de contribuição de cada mês (pelo motor) e o efeito de cada correção. Frete e juros vêm da amostra aplicada às vendas de cada faixa × logística do mês (estimado); cobranças descartadas usam as cobranças gravadas do mês com a proporção paga pelo vendedor vista na amostra.
- Testes: `diagnostico/ciclo19/__tests__/analise.test.ts` (15).

## Achados no código (sem precisar de dado real)

- `lib/pendencias.ts` soma o custo dos componentes do kit **sem multiplicar pela quantidade** e não inclui imposto nem embalagem; usa só o primeiro anúncio ativo. É a origem provável das "margens negativas" falsas e verdadeiras escondidas. `lib/custo.ts` (`calcularCustoKit`) e a ingestão já multiplicam.
- `faturamentoComFrete.ts` soma frete do comprador **e** do vendedor ao faturamento; a nota leva só o do comprador.
- O imposto do motor é `alíquota atual × faturamento`, sem competência e sem o frete do comprador na base.

## Fase 1: gabarito

- O diagnóstico com `--gabarito` escolhe 12 vendas que cobrem o máximo de casos (faixas, Full, Flex, coleta/agência, kit, kit de quantidade, pacote com 2 pedidos, parcelada com juros, cancelada, devolvida parcial, com ads) e grava `src/modules/financeiro/__tests__/gabarito/vendas/pedido-<id>.json` (pedido, pagamento e custos do envio anonimizados, mais o que está gravado) e `pedido-<id>.esperado.json`, além de `docs/diagnosticos/gabarito-para-conferir.md`.
- O esperado sai só das fontes primárias (`receiver.cost`, remetente do vendedor menos compensações, cobranças com `from = collector`), nunca do código (`diagnostico/ciclo19/gabarito.ts`). Em pacote, o envio é dividido pelo valor dos produtos com o mesmo `ratear` do app.
- `gabarito.test.ts` roda cada venda pelo caminho inteiro (mapeador do pedido → mapeador do pagamento → custos do envio → `decomporFrete` → motor) e exige igualdade em centavos. **Sem as vendas reais ele fica marcado como pulado**; quando você rodar o diagnóstico, ele passa a valer.
- Um caso montado no formato da API (abaixo de R$ 79, frete pago pelo comprador) roda sempre: antes da Fase 5 ele falhou só no imposto (2,99 contra 4,19); depois passou.

## Fase 2: frete certo

- `dominio/frete.ts`: `lerCustosEnvio` (acha o remetente do vendedor pelo `user_id`; com dois remetentes e nenhum do vendedor, não chuta) e `decomporFrete` → comprador pagou (`receiver.cost`), vendedor pagou (custo do remetente menos compensações), subsídio do ML (`gross_amount − comprador − vendedor`, nunca negativo), origem e confiança. Custos do envio são a fonte principal; o pagamento é conferência (`freteDiferencaPagamento`) e reserva.
- Reserva sem custos do envio: frete do vendedor = cobranças de frete do pagamento menos o `shipping_amount` que o comprador pagou no próprio pagamento, marcado como estimado.
- `mapeadorPagamento.ts`: classifica cada cobrança (`TARIFA`, `FRETE`, `RETENCAO`, `OUTRA_TARIFA`, `COMPRADOR`, `OUTRA_PARTE`). Só conta como custo do vendedor o que sai do `collector` (ou sem `from`, como nas respostas antigas). Cobrança desconhecida do vendedor vira `outrasTarifasMl` (entra na margem e na linha de tarifas da DRE). Nome repetido com a mesma origem é somado.
- `CobrancaPagamento` ganhou `origem` (`accounts.from`) e `classe`; a chave única passou a incluir a origem.
- `extrairFreteComprador`: usa `payments[].shipping_cost` quando existe; `paid_amount − total_amount` só sem parcelamento; com parcelamento e sem `shipping_cost`, fica zero com origem desconhecida até os custos do envio chegarem.
- Pacote: os custos do envio (comprador, vendedor e subsídio) são divididos entre os pedidos do mesmo envio pelo valor dos produtos, uma vez só, e os irmãos são atualizados.
- `VendaCanal` ganhou `subsidioFreteMl`, `freteOrigemComprador`, `freteDiferencaPagamento` e `outrasTarifasMl`. **Decisão:** o plano pedia o valor `CUSTOS_ENVIO` em `FreteOrigem`; já existia `CUSTO_ENVIO_CANAL` com o mesmo significado, então ele foi reaproveitado em vez de criar um sinônimo.
- Faturamento com frete = faturamento + frete pago pelo comprador (o total da nota); cartão, tabela por dia e texto da explicação corrigidos.
- Conferência ganhou três listas (`GET /api/financeiro/conferencia/avisos`): cobranças novas a classificar, vendas em que o frete do pagamento difere do frete do envio em mais de R$ 0,50, e falhas na leitura de anúncios.
- Mudança de regra coberta por teste: o teste do Ciclo 9 que dava prioridade ao pagamento passou a exigir os custos do envio e guardar a diferença.
- Migração `20261122100000_ciclo19_fase2_frete`.
- **Pendente de prova:** se o diagnóstico mostrar que, em Full, o custo do remetente não bate com `shp_fulfillment`, a lista de fretes divergentes vai mostrar; aí a prioridade para Full volta para o pagamento.

## Fase 3: uma margem só

- `dominio/margemProduto.ts` (`calcularMargemDoAnuncio`, `custoDoProduto`) e o carregador `margemAnuncios.ts` (`calcularMargensDosAnuncios`): margem por anúncio, com tarifa e frete do vendedor pela média das últimas 30 vendas daquele anúncio (com outras tarifas e frete do comprador rateados pelo valor do item); sem venda, tarifa e cotação do anúncio marcadas como estimadas; sem frete grátis, frete do vendedor zero. Imposto do mês sobre preço + frete do comprador médio. Custo = custo médio + embalagem; kit = componente × quantidade + embalagem; faltando componente, sem custo. Ads por unidade dos últimos 30 dias mostrado à parte (antes e depois de ads) e ROAS de equilíbrio.
- Usam a margem única: pendências (`MARGEM_NEGATIVA` agora conta anúncios ativos com prejuízo, e `lib/pendencias.ts` não calcula mais nada), saúde dos anúncios (preço abaixo do custo), pergunta de margem negativa do Kubo, ficha do produto (`GET /api/produtos/[id]/margens`, uma margem por anúncio, com a conta no título) e a ferramenta `detalhe_produto` do assistente (campos de margem somem para quem não vê custo).
- `lib/margem.ts` foi removido.
- Testes: margem com e sem vendas, frete do comprador, kit com quantidade, dois anúncios do mesmo produto, sem custo; coerência (com uma venda no histórico a margem do anúncio é exatamente a margem da venda no motor; com mais vendas a diferença é só a da média); e `margemUnica.test.ts`, que falha se algum arquivo fora do domínio, do motor e da ingestão calcular margem.
- Achado provado no código: `lib/pendencias.ts` e `saudeAnunciosService.ts` somavam o custo dos componentes do kit sem a quantidade, sem imposto e sem embalagem, e olhavam só o primeiro anúncio ativo.

## Fase 4: custo de aquisição e preço preservado

- `PedidoCompra` ganhou `freteCompra`, `ipi`, `icmsSt`, `seguro`, `outrasDespesas` e `desconto`; `PedidoProduto` ganhou `custoUnitarioEfetivo` (`modules/compras/custoEfetivo.ts`: rateio de cada custo pelo valor da linha, menos desconto, dividido por quantidade × multiplicador). Gravado na criação e no recebimento; o recebimento usa o efetivo no custo médio, e `lib/custo.ts` usa o efetivo na média ponderada.
- Bug achado e corrigido: o rascunho automático de pedidos (`replenishment/gerar-pedidos`) gravava o preço da caixa no campo de custo por unidade; como o pedido multiplica por quantidade × multiplicador, o custo médio saía multiplicado pelo tamanho da caixa (R$ 60,00 em vez de R$ 5,00 numa caixa de 12). Agora grava o preço unitário.
- NF-e: custo do item = `vProd + vFrete + vSeg + vOutro − vDesc + vIPI + vICMSST`, dividido pelas unidades; a resposta do Kubo mostra a composição de cada item que teve custo além do produto. Fixture nova `nfe-com-ipi-st.xml`. `vFCPST` (fundo de pobreza da ST) não entra: o plano não pede e depende do estado; registrado para o contador.
- Preço manual preservado: a sincronização do Bling só troca `precoVenda` quando a origem não é `MANUAL` e sempre guarda `Produto.precoBling`; a ficha do produto avisa "o preço no Bling é R$ X" com o botão "Usar o do Bling" (`POST /api/produtos/[id]/preco-bling`, pelo serviço de cadastro).
- Migração `20261122120000_ciclo19_fase4_custo`.
- Tela: bloco "Custos da nota", recolhido por padrão, no formulário de novo pedido e no recebimento (`components/compras/CustosDaNotaCampos.tsx`); o recebimento já traz o que foi lançado no pedido.

## Fase 5: perfil fiscal e imposto por venda

- `ConfiguracaoGeral` ganhou `anexoSimples`, `uf`, `notaIncluiFrete` (padrão sim), `opcaoIbsCbs2027`, `aliquotasPorTributo` e `aliquotasPorUfDestino`; modelo novo `AliquotaMensal` (uma por conta e competência, com origem `CONTADOR` ou `CALCULADA`, observação e DAS pago).
- Motor: imposto de cada venda = alíquota da competência da venda (fuso de SP) × (faturamento + frete do comprador quando a nota leva o frete). Sem alíquota do mês, usa a do último mês informado e marca como estimada; antes de qualquer mês informado, usa a alíquota padrão. A memória do cálculo vai junto (`memoriaImposto`). As chaves de cache passaram a incluir a tabela de alíquotas.
- Presumido e Real: alíquota padrão = soma dos tributos informados (PIS, COFINS, ICMS, IRPJ, CSLL). DIFAL e ST não são calculados; há um campo por UF de destino, só de referência.
- Alíquota calculada (Simples, Anexo I): RBT12 = notas (produto + frete do comprador) dos 12 meses anteriores pelo próprio Skubo; tabela do Anexo I da LC 155/2016 (fonte: planalto.gov.br, `lcp155.htm`, Anexo I, vigência 01/01/2018; seis faixas de 4% a 19%). Só sugestão: avisa quando diverge mais de 0,5 ponto da do contador e quando a loja muda de faixa; "Usar a calculada" grava com origem `CALCULADA`. Acima de R$ 4,8 milhões, avisa que passou do teto do Simples.
- Tela **Financeiro → Impostos** (`/financeiro/impostos`): perfil fiscal, tributos (fora do Simples), referência por UF, opção de 2027 com aviso, e a alíquota mês a mês com usada, calculada, receita, imposto estimado, DAS pago e diferença. **Decisão:** ficou no grupo Financeiro da barra lateral, ao lado de "Ajustes do financeiro", que ganhou o link.
- Decisão do dono aplicada a contas novas: `modoFaturamento` passou a ter padrão `PRODUTOS_E_FRETE_COMPRADOR` (a nota leva o frete). Contas existentes não mudam.
- Testes atualizados por mudança de regra: dois testes do motor tinham imposto sem o frete do comprador na base.
- Migração `20261122110000_ciclo19_fase5_impostos`.

## Fase 10: reprocessar o histórico e avisar

- `VERSAO_DADOS_FINANCEIROS` subiu de 10 para 11. A reimportação forçada regrava cada venda na etapa rápida, que zera `enriquecidoEm`; o detalhamento então refaz todas com as regras novas (custos do envio, cobranças por origem, outras tarifas).
- Antes de enfileirar, `garantirHistoricoAtualizado` grava o retrato "antes" de 14 meses (`RetratoFinanceiroMensal`: faturamento, faturamento com frete, frete, imposto, custo, margem, lucro). **O retrato de antes usa as regras antigas** (imposto só sobre o produto com a alíquota padrão, faturamento com frete somando o frete do vendedor), porque o motor novo já entra no ar junto; assim o "antes" é o que a loja via. Se o retrato falhar, a reimportação não começa e tenta de novo depois.
- Quando a fila da conta esvazia (sem tarefa e sem venda aguardando detalhes), `concluirRecalculoSeTerminou` grava o retrato "depois" e avisa o dono e os admins da conta (`NotificationType.RECALCULO_FINANCEIRO`) com o mês que mudou (o mês passado, se mudou; senão o de maior diferença; só acima de R$ 1,00), no texto pedido no plano, com link para `/financeiro/o-que-mudou`.
- `/financeiro/o-que-mudou`: cada correção em linguagem simples e o mês a mês com o número novo e o antigo riscado.
- Admin → **Financeiro** (`/admin/financeiro`): recálculo do Ciclo 19 por conta (situação, lucro antes, depois e diferença), abrindo o mês a mês com imposto e frete. Só leitura, sem auditoria.
- Migração `20261122130000_ciclo19_fase10_recalculo`.
- Testes: retrato antes com as regras antigas, não fecha com fila pendente, retrato depois e aviso com o mês certo, idempotência (banco); reimportação não começa sem o retrato de antes.

## Fase 9: de onde veio este número

- `dominio/memoria.ts`: a memória do cálculo (rótulo, valor, parcelas com sinal, fonte e selo `confirmado`, `estimado` ou `faltando`). O próprio cálculo devolve a memória: `calcularVenda` (lucro da venda, com a fonte do frete, a alíquota e a competência do imposto, e "pago pelo comprador" quando é o caso), `calcularMargemDoAnuncio` (antes e depois de ads), `gerarLucroPorProduto` (margem do produto), `calcularFaturamentoComFrete` (produtos + frete do comprador) e `memoriaDoCusto` (custo médio ou componentes × quantidade, mais embalagem).
- `components/ui/OrigemDoValor.tsx`: clicar no valor abre a conta, com a fonte de cada parcela e o selo. Usado no lucro de cada venda (lista e detalhe; o imposto do detalhe mostra a alíquota e a origem), na margem de cada anúncio da ficha do produto (antes e depois de ads), na margem por produto, no faturamento com frete e no custo por unidade da ficha. O ROAS de equilíbrio usa o mesmo componente na tela de Anúncios (Fase 7).
- Teste: em cada modo de faturamento, cancelada, devolvida parcial, sem custo e sem frete, a soma das parcelas é exatamente o valor mostrado.
- Selo da Conferência no painel principal: cada conferência (tela ou cron diário) grava o resultado do mês em `ConferenciaMensal`; o painel mostra "Novembro bate com o Mercado Livre: diferença de R$ 0,00" ou a diferença com link. O selo antigo "Confere com o ML" dizia isso sempre que não faltava custo, sem conferir nada; saiu.
- Migração `20261122140000_ciclo19_fase9_origem`.

## Fase 6: produto vivo, parado ou fora de linha

- `Produto` ganhou `foraDeLinha`, `foraDeLinhaEm`, `inativoNoBling` e `createdAt`; `ConfiguracaoGeral` ganhou `diasParaParado` (padrão 90).
- `catalogo/cicloDeVida.ts` (`estadoDoProduto`, `calcularEstadosDaConta`): fora de linha (marcado por você) → sem anúncio (nenhum anúncio ativo e não é componente de kit com anúncio ativo) → parado (sem venda há `diasParaParado`, contando a venda de kit no componente; sem venda nenhuma, conta da data de cadastro) → novo (cadastrado há menos de 30 dias) → ativo. **Decisão:** "parado" mede a partir da última venda ou, se nunca vendeu, do cadastro; assim um produto novo nunca nasce parado.
- Efeitos: reposição zera a compra e o envio ao Full fora de novo/ativo (`SugestaoReposicao.estadoCiclo`); pendências e a fila do Kubo só olham novo/ativo; a nota da Central herda das duas; o capital parado continua vendo tudo que tem estoque; o Financeiro mostra tudo.
- **Inativo no Bling vira só aviso:** a sincronização e o aviso de exclusão do Bling gravam `inativoNoBling` em vez de `ativo = false`. A migração passa os produtos com `ativo = false` e `blingId` para `inativoNoBling = true` e `ativo = true` (até aqui, só o Bling desligava `ativo`). A regra de SKU repetido no Bling passou a olhar `inativoNoBling`.
- **Decisão:** produtos que já existiam ganharam `createdAt` de 01/01/2000 na migração, para não aparecerem todos como novos por 30 dias.
- Tela Produtos: filtro por estado (com contagem), selo em cada linha com o motivo ao passar o mouse, selo "inativo no Bling" e o botão "Marcar como fora de linha" / "Voltar para a linha" (`POST /api/produtos/[id]/fora-de-linha`, pelo serviço de cadastro).
- Migração `20261122150000_ciclo19_fase6_ciclo_de_vida` (com os dois ajustes de dado acima).
- Testes: cada estado (puro) e, no banco, a classificação com venda de kit no componente, pendências e reposição ignorando parado, sem anúncio e fora de linha.

## Fase 7: Anúncios (Mercado Ads) com foco em lucro

- **Endpoints ainda sem prova.** A documentação de Product Ads recusa leitura automática (403 em developers.mercadolivre.com.br, .com.ar e global-selling). O cliente novo (`canais/mercadoLivre/clienteAds.ts`) lê o anunciante (`/advertising/advertisers?product_id=PADS`, `Api-Version: 1`, já confirmado no Ciclo 11) e tenta, nesta ordem, `/advertising/{site}/advertisers/{id}/product_ads/ads/search`, a mesma com `/marketplace` na frente e a sem site, com `metrics`, paginação e `api-version: 2`; guarda o caminho que funcionou e, se nenhum responder, tenta o endpoint antigo (`/advertising/product_ads/ads`). Campanhas do mesmo jeito (`.../campaigns/search`). O diagnóstico da Fase 0 testa todas essas variações; quando ele rodar, a lista fica só com a que funciona.
- Nomes de métrica e de campanha usados (pendentes de confirmação): `cost`, `clicks`, `prints`, `direct_amount`, `indirect_amount`, `direct_units_quantity`/`direct_items_quantity`, `indirect_units_quantity`/`indirect_items_quantity`, `organic_units_quantity`; campanha `name`, `status`, `strategy`, `roas_target` ou `acos_target` (ROAS alvo = 100 ÷ ACOS alvo quando só vem o ACOS), `budget`, `automatic_budget`.
- **Falha deixa de ser silenciosa:** sem anunciante (404 ou lista vazia) é "sem ads"; qualquer outra falha lança `ErroLeituraAds`, a tarefa `ADS` grava o erro e a tela de Anúncios e a Conferência mostram o aviso. Falha só nas campanhas fica no `erro` da tarefa concluída.
- `CampanhaAds` (novo) e `GastoAdsCanal` com `vendasDiretas`, `vendasIndiretas`, `valorDireto`, `valorIndireto` e `unidadesOrganicas`; `ConfiguracaoGeral.regrasAnuncios` (Json).
- **Atribuição:** em `gerarLucroPorProduto`, quando o ads vem do gasto diário, cada produto recebe o gasto dos seus anúncios no período (tenha ou não venda no dia) e o ads rateado na venda sai da conta do produto. Teste: a soma do ads dos produtos é o ads da DRE, inclusive um produto sem venda no período (margem negativa só do anúncio). Com ads só pela fatura (PADS), não há como separar por produto; fica como antes.
- Recomendações (`anuncios/recomendacoes.ts`, configuráveis por loja): estoque para menos de 10 dias com anúncio → pausar ou baixar orçamento; prejuízo antes do anúncio → tirar da campanha; ROAS real dos últimos 14 dias abaixo do equilíbrio → "Está dando prejuízo: suba o ROAS alvo para X ou tire da campanha"; ROAS alvo abaixo do equilíbrio → "O alvo atual aceita prejuízo: suba para X"; margem boa (15%), estoque para 30 dias e sem ads → bom candidato. X = 1 ÷ (margem antes de ads − lucro mínimo, padrão 5% do preço). Equilíbrio = 1 ÷ margem antes de ads (margem única da Fase 3).
- Tela `/anuncios` (barra lateral, seção Anúncios, item "Mercado Ads"; **decisão:** a seção já se chama Anúncios, então o item leva o nome do produto do ML): resumo (gasto, vendas por ads, ROAS, ACOS, TACOS, lucro depois de ads), tabela por anúncio (gasto, vendas diretas e indiretas, ROAS, ACOS, TACOS, margem antes de ads, ROAS de equilíbrio com a conta, ROAS alvo, lucro por venda depois de ads, cobertura, recomendação e "Abrir no Mercado Ads"), campanhas e as regras. Só leitura no ML. Só para quem vê custo.
- Ferramenta do assistente `desempenho_anuncios` (permissão `VER_CUSTO`), pela mesma fonte.
- Migração `20261122160000_ciclo19_fase7_anuncios`.
- Decisão revista na Fase 6 ao ligar o Kubo: produto **novo** vem antes de **sem anúncio**. Um produto recém-cadastrado ainda não tem anúncio; com a ordem do plano, o Kubo o ignorava justo quando ele está sendo configurado. A definição do dono fala de anúncio pausado ou finalizado.

## Fase 8: Kubo que entrevista

- **Abertura geral antes do detalhe:** três tipos novos que entram na frente da fila (`ORDEM_DA_ABERTURA` dá um bônus de prioridade): `abertura-fornecedores` (só com 3 ou mais produtos sem fornecedor), `abertura-nota` (enquanto a loja não respondeu) e `abertura-aliquota` (Simples sem alíquota do mês).
  - Fornecedores: uma chamada do modelo rápido com saída estruturada (`fornecedores: [{nome, marcas, categorias, termos}]`, 900 tokens) transforma a resposta em vínculos; o Skubo casa pela marca, pela categoria ou pelos termos (com singular) e mostra um cartão só, para confirmar em lote. **Decisão:** o pedido da lista vai na mensagem do usuário, não no prompt fixo, para não mudar a interpretação das outras perguntas sem rodar a avaliação.
  - Nota de compra: botões (com frete, com IPI ou ST, os dois, só o produto) e regra local para texto; vira a preferência `notaCompra` da loja.
  - Alíquota: vira `AliquotaMensal` do mês com origem `CONTADOR` (operação nova `ALIQUOTA_MES`, com desfazer).
- **Agrupar:** `custo-lote` junta 3 ou mais produtos sem custo do mesmo fornecedor principal ("você tem a nota? Me manda o XML"), com "Preencher a lista" (um campo de custo por produto, até 12) e "Vou mandar o XML"; esses produtos saem das perguntas de custo uma a uma. O lote por marca → fornecedor já existia (`fornecedor-lote`).
- **Por que importa:** perguntas de custo dizem a parte do faturamento dos últimos 30 dias e quanto o lucro aparece acima do real (pelo último custo de compra ou preço do fornecedor, quando há); margem negativa diz o prejuízo dos últimos 30 dias; o lote e a abertura dizem o tamanho do problema. **Decisão:** a base é "últimos 30 dias" (a fila já tem esse número), não o mês de calendário.
- **Devolver o efeito:** depois de confirmar custo ou preço, o resultado traz "Pronto. Margem do {produto}: {z}%" pela margem única; a cada 5 confirmações, um resumo do que mudou na conversa.
- **Texto que não se repete:** cada tipo tem 3 variações além do texto padrão (`agente/variacoes.ts`) e há frases de ligação; o Kubo escolhe sem repetir na sessão (`SessaoAgente.memoria`). As duas coisas são editáveis em Admin → Kubo → Perguntas e passam pela regra de texto humano.
- **Memória da loja:** `PreferenciaLoja` guarda fornecedor preferido, nota de compra, alíquota informada e unidade de compra (caixa com N). O fornecedor preferido vira o botão pronto das perguntas de fornecedor quando a conversa ainda não tem um.
- **Só o que importa:** a fila já ignora produtos fora de novo/ativo (Fase 6) e usa a margem única (Fase 3).
- Avaliação: 10 frases novas da abertura em `avaliacao/frases.ts` (as de regra local passam no teste). **Pendente:** rodar `npm run avaliar:agente` com a chave de produção (não há chave neste ambiente).
- Migração `20261122170000_ciclo19_fase8_kubo`.
- Testes: variações e frases sem cara de IA, escolha sem repetir, pergunta com variação, ligação e impacto, validação do admin, impacto em reais, agrupamento, casamento da abertura, preferência e alíquota, resumo; no banco, abertura de fornecedores com o modelo falso até os vínculos gravados e a memória da loja, e nota e alíquota virando configuração.

## Fase 11: testes, documentação e relatório

- Testes novos ou ampliados: diagnóstico (15), frete (`decomporFrete` com faixas, Full, pacote e reserva), mapeador do pagamento (origem, outras tarifas, outra parte), frete do comprador do pedido (parcelado), faturamento com frete = total da nota, imposto (competência, mês anterior, base com frete, Anexo I, tributos), serviço de impostos no banco, margem única e coerência com o motor, varredura de margem fora do domínio, custo efetivo, NF-e com IPI e ST, preço manual preservado, rascunho de pedido com custo por unidade, ciclo de vida (puro e banco), memória do cálculo (soma exata em todos os modos), recálculo (banco), ads por produto = DRE, recomendações, Kubo (variações, ligação, impacto, agrupamento, abertura, resumo; banco com o modelo falso) e o gabarito (pulado até haver vendas reais; o caso montado roda sempre).
- E2E `e2e/12-numeros-certos.spec.ts` nas três telas, com contas próprias semeadas (`e2e-numeros-<projeto>@skubo.test`): venda abaixo de R$ 79 com frete do comprador não fica negativa e a conta do lucro mostra "pago pelo comprador" e a alíquota do contador; fora de linha tira o produto da reposição e do Kubo; Mercado Ads com recomendação e a conta do ROAS de equilíbrio; Kubo junta os produtos sem custo do fornecedor. As contas do Kubo do e2e ganharam as respostas da abertura (nota e alíquota) para o roteiro do Ciclo 18 continuar igual.
- Achados do e2e, corrigidos: o clique no valor com a conta também abria o detalhe do pedido na lista de vendas (o `OrigemDoValor` agora não propaga o clique); o e2e 06 exigia o faturamento com frete antigo (com o frete do vendedor) e passou a exigir o total da nota; na reposição o produto fora de linha some da lista (que só mostra quem precisa de ação), e o teste confere isso.
- Documentação: `docs/financeiro/definicoes.md` reescrito; `docs/financeiro/fontes-mercado-livre.md` com a seção do Ciclo 19 (tudo ainda pendente de prova); `CLAUDE.md` (fontes da verdade novas, comando do diagnóstico, e2e 12 e ciclo atual); manual (`docs/MANUAL-DO-USUARIO.md` e `/ajuda/manual`): faturamento com frete, frete em três partes, de onde veio este número, Impostos, Mercado Ads e produto vivo/parado/fora de linha.

## Decisões tomadas sozinho (resumo)

1. Fase 0 sem acesso à produção: o diagnóstico ficou pronto para rodar na sua máquina; as fases seguiram a regra do plano (custos do envio como fonte principal), que não muda número quando a hipótese é falsa.
2. `CUSTO_ENVIO_CANAL` reaproveitado no lugar de criar `CUSTOS_ENVIO`.
3. Reserva do frete do vendedor sem custos do envio: cobrança de frete do pagamento menos o `shipping_amount` do comprador, marcada como estimada.
4. Frete do comprador do pedido pelo `shipping_cost` dos pagamentos; `paid − total` só sem parcelamento.
5. Contas novas com `modoFaturamento` padrão "produtos + frete do comprador" (a nota leva o frete).
6. Retrato de antes do recálculo calculado com as regras antigas, para comparar com o que a loja via.
7. Produto novo vem antes de "sem anúncio" no ciclo de vida.
8. Produtos que já existiam ganharam data de cadastro de 2000 (não aparecem como novos).
9. Inativo no Bling deixou de desligar `Produto.ativo`; a migração religou os desligados pelo Bling e marcou `inativoNoBling`.
10. Ads por produto pelo gasto do período, não pelo rateio na venda do dia.
11. Item "Mercado Ads" na seção Anúncios da barra lateral; Impostos no grupo Financeiro.
12. Pedido da lista de fornecedores ao modelo na mensagem, não no prompt fixo.
13. Impacto em reais das perguntas pelos últimos 30 dias.
14. Bug corrigido sem estar no plano: rascunho automático de pedido gravava o preço da caixa como custo por unidade.

## Riscos

- **Prova pendente.** Se a Fase 0 refutar alguma hipótese de frete (por exemplo, em Full o custo do remetente diferente de `shp_fulfillment`), a regra de prioridade do frete precisa de ajuste antes de ir ao ar. A lista "frete diferente entre envio e pagamento" na Conferência mostra o tamanho disso depois do deploy.
- **Mercado Ads sem caminho confirmado.** Até o diagnóstico rodar, a leitura tenta caminhos candidatos; se nenhum responder, o aviso aparece e a DRE cai na cobrança PADS da fatura, como antes.
- **Recálculo de 400 dias** refaz o detalhamento de todas as vendas (chamadas ao ML e ao Mercado Pago por venda). Em conta grande leva horas, dentro dos limites da fila.
- **Primeiro acesso de cada conta depois do deploy** grava o retrato de 14 meses (14 cálculos de indicadores) antes de reimportar.
- **Imposto muda de valor** para quem tem frete do comprador (a base passou a incluir o frete) e para quem lançar alíquota mensal. Era o pedido do dono, mas o lucro de meses antigos cai um pouco.
- **Kubo**: a abertura entra na frente da fila para todas as lojas; quem já está no meio da configuração vai ver as três perguntas novas primeiro.

## Checklist antes de ir ao ar

- [x] Rodar `npx vercel env pull .env.producao --environment production` e `npm run diagnostico:ciclo19 -- --gabarito` (22/11/2026, seção abaixo).
- [ ] Conferir `docs/diagnosticos/gabarito-para-conferir.md` contra o painel do Mercado Livre. As 12 vendas ficam só na máquina que rodou o diagnóstico (repositório público); lá o `npm test` já passa com elas.
- [x] Cliente de ads: o primeiro caminho candidato é o que responde, com os nomes de métrica reais e `limit=100`; nada a mudar.
- [ ] Rodar `npm run avaliar:agente` com a chave de produção (frases da abertura incluídas).
- [ ] Alíquota de novembro/2026 do contador em Financeiro → Impostos.
- [ ] Backup do banco e ensaio da reimportação numa cópia restaurada, com o antes e depois revisado em Admin → Financeiro.
- [ ] Tela de Mercado Ads lendo dados reais da conta.
- [ ] Texto do aviso de recálculo revisado (`financeiro/recalculo/ciclo19.ts`, `textoDoAviso`).

## Bateria final (22/11/2026)

| Verificação | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erros |
| `npm run lint` | sem avisos nem erros |
| `npm test` (com `TESTE_BANCO_URL`, Postgres descartável) | 217 arquivos, 1435 testes passando |
| Gabarito | caso montado passando; as 12 vendas reais ainda não existem (o bloco fica pulado até o diagnóstico rodar) |
| `npm run build` | ok (contra o banco descartável do e2e, com as 8 migrações) |
| `npm run test:e2e` | 66 passando, 0 falhando, 48 pulados de propósito (fluxos de uma tela só e o áudio desligado); `12-numeros-certos` passou nas três telas |
| `prisma migrate diff` contra o banco descartável | vazio depois de cada migração |

## Antes do push (22/11/2026)

- Pedido do dono: finalizar tudo e fazer um push só.
- O diagnóstico da Fase 0 foi bloqueado de novo pela trava de permissões deste ambiente (ler as variáveis de produção). Fica com você: `npx vercel env pull .env.producao --environment production` e `npm run diagnostico:ciclo19 -- --gabarito`.
- As variáveis da Vercel também foram bloqueadas aqui. Ficam com você, em Settings → Environment Variables (produção): `NEXT_PUBLIC_APP_URL=https://www.skuboapp.com`, `DESCADASTRO_SEGREDO` (gerar com `openssl rand -hex 32`), apagar `NEXT_AUTH_URL`; `ML_REDIRECT_URI` e `BLING_REDIRECT_URI` só depois de cadastrar o endereço novo nos painéis do ML e do Bling. Variável nova só vale a partir do próximo deploy (Redeploy na Vercel).
- Sem backup manual do banco: a leitura da produção é bloqueada aqui. O Neon guarda histórico para restaurar um ponto no tempo; vale conferir a retenção do plano antes do primeiro acesso das contas (é quando o recálculo começa).

## Ida a produção (22/11/2026, 22:32 de Brasília)

- Push único com dois commits: `6c1fb94` (domínio) e `cf12634` (Ciclo 19). Deploy `dpl_2aRUMbAQXThRKjYYnGGNi3BwNGY1`, pronto em cerca de 3 min.
- As 8 migrações `20261122*_ciclo19_*` foram aplicadas no build sem erro.
- Teste rápido em www.skuboapp.com: `/login` 200; `/anuncios` e `/financeiro/impostos` levam ao login; `/api/anuncios/desempenho`, `/api/financeiro/impostos` e `/api/financeiro/conferencia/selo` respondem 401 sem sessão.
- Um erro na janela da troca: às 01:35:16 UTC o deploy antigo (`dpl_ZeLy4…`) recebeu um aviso de envio do ML e tentou gravar a cobrança com a chave única antiga, que a migração da Fase 2 já tinha trocado (`42P10`). O código novo usa a chave nova. A venda desse envio volta na reimportação de 400 dias da versão 11.
- Lição: migração que troca chave única quebra o deploy antigo durante os ~2 min entre a migração (início do build) e o deploy novo no ar. Na próxima troca de chave, criar a chave nova primeiro e apagar a antiga num deploy seguinte.

## Fase 0 com dado real (22/11/2026, 23:09 de Brasília)

Com a autorização do dono para mexer nas variáveis da Vercel, o `.env.producao` foi baixado (só `DATABASE_URL` legível entre as que o diagnóstico usa) e o diagnóstico rodou: uma transação `READ ONLY`, só GET no ML e no Mercado Pago, sem renovar token. Amostra de 215 vendas dos últimos 120 dias da conta principal, quase todas Full e abaixo de R$ 79. O relatório e o gabarito ficam só na máquina que rodou (`.gitignore`), porque têm faturamento, custos e campanhas da loja e o repositório é público.

| Hipótese | Resultado |
|---|---|
| 1. Frete do comprador contado como custo do vendedor | **Confirmada** em 29% das vendas da amostra. Nos 6 meses analisados o Skubo antigo mostrava lucro menor que o real. A regra da Fase 2 (custos do envio) corrige. |
| 3. Cobranças do vendedor descartadas | **Refutada** depois de uma correção. A única cobrança fora das classes conhecidas era `financing_fee` (do vendedor para o MP), sempre igual à `financing_transfer` que o comprador paga ao vendedor. O líquido do Mercado Pago prova que o efeito é zero. |
| 5. `paid_amount − total_amount` inclui juros | **Refutada** (0 de 13 parceladas). A proteção (não usar a diferença com parcelamento) não muda número; a fonte principal é `shipping_cost`. |

Correções feitas a partir da prova, sem mudar a direção do plano:

- **Repasse do comprador** (`mapeadorPagamento.ts`): o que vem do `payer` para o `collector` no mesmo pagamento abate as cobranças sem classe; a compensada fica `REPASSE_COMPRADOR` (texto, sem migração) e não entra em `outrasTarifasMl` nem nos avisos da Conferência. Sem isso a regra nova da Fase 2 tiraria da margem os juros que o comprador pagou. O diagnóstico e o gabarito usam a mesma compensação (`descartadasLiquidasDoVendedor`).
- **Token no relatório**: o ML devolve o `access_token` dentro da mensagem de erro dos endpoints que não existem. O primeiro relatório saiu com ele; o arquivo foi limpo antes de qualquer commit e o script passou a passar todo texto por `removerSegredosDoTexto` (teste em `analise.test.ts`). O token do ML vale 6 horas.
- **Gabarito com 12 vendas**: a escolha parava quando os casos da amostra já estavam cobertos (3 vendas); agora completa com combinações ainda não escolhidas. Venda cancelada fica com subsídio zero, como no motor. As 12 batem em centavos do pedido ao motor (pacote, parcelada, devolução parcial, cancelada, Flex).
- **Frete conferido com o dinheiro**: em 180 das 215 vendas, a cobrança de frete do pagamento menos o frete do comprador é exatamente o custo do vendedor nos custos do envio; o restante é pacote ou pedido antigo com o frete do comprador dentro do valor da transação. Os custos do envio ficam como fonte principal.
- **Mercado Ads**: `/advertising/MLB/advertisers/{id}/product_ads/ads/search` e `.../campaigns/search` respondem com `Api-Version: 2` e `limit=100`; o caminho antigo dá 404. O cliente do Ciclo 19 já tenta o certo primeiro.
- **Margem negativa**: nenhum produto apareceu com `MARGEM_NEGATIVA` na amostra.
- **Fora do Ciclo 19, para olhar**: numa devolução parcial do gabarito, o CMV continua com todas as unidades, mesmo a devolvida, e a venda fica negativa. Essa regra é do Ciclo 8 e não foi mexida.

Variáveis da Vercel configuradas no mesmo dia: `TOKEN_ENCRYPTION_KEY` (produção e prévia), `DESCADASTRO_SEGREDO`, `NEXT_PUBLIC_APP_URL`, `EMPRESA_ENDERECO_RODAPE` (sem CNPJ: o número informado não bate com a cidade no cadastro público) e `BLING_REDIRECT_URI` no `www`; `NEXT_AUTH_URL` apagada. `ML_REDIRECT_URI` ficou como estava (a página de autorização do ML não deixa conferir de fora se a URI nova está cadastrada). O login com Google no `www` ainda dá `redirect_uri_mismatch`.
