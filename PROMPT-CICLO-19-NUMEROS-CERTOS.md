# Ciclo 19: números certos (frete, custo, imposto, ads), produto vivo ou parado, e Kubo que entrevista

> Cole este arquivo inteiro no Claude Code, na raiz do repositório `estoque-api`. Execute do começo ao fim. Só pare para me perguntar se uma prova da Fase 0 contradisser este plano de um jeito que mude o que vai ser construído. Toda decisão tomada sozinho vai para `docs/AUDITORIA-CICLO-19.md`.

---

## 0. Por que este ciclo existe

O Skubo mostra lucro, frete e imposto errados. O diagnóstico de 22/11/2026 (documento "Skubo: diagnóstico de produto") achou 15 problemas, e a causa de fundo é uma só: as regras foram escritas pela documentação e nunca conferidas contra vendas reais. Os campos marcados como "pendente de confirmação real" em `docs/financeiro/fontes-mercado-livre.md` nunca foram fechados.

Este ciclo **prova cada erro com dado real antes de corrigir**, corrige em ordem de dinheiro, reprocessa o histórico e deixa todo número com a sua origem visível.

### Respostas do dono (não reabra)
- **Regime:** Simples Nacional, Anexo I. A alíquota efetiva vem do contador.
- **Nota fiscal de venda:** sai com o frete pago pelo comprador somado ao produto. O imposto incide sobre produto + frete do comprador, e "faturamento com frete" tem que bater com o total da nota.
- **Produto inativo** para ele é: sem venda há muito tempo, sem anúncio ativo (pausado ou finalizado) ou marcado por ele como fora de linha. Inativo no Bling vira só aviso.
- **Anúncios:** só Mercado Ads, com foco em **lucro**.
- **Kubo:** está mecânico. Resolver os três motivos: texto repetido, pergunta sobre o que não importa e um produto de cada vez.

### Método obrigatório
1. **Causa provada antes do conserto.** Para cada erro: hipótese, prova com dado real (Fase 0), teste que falha, correção, teste passando. Se a prova refutar a hipótese, não corrija o que não está quebrado: registre e siga.
2. **Teste antes da correção.** Todo conserto de cálculo começa por um teste que falha com o valor certo, tirado do gabarito (Fase 1).
3. **Nada de "pronto" sem evidência.** Uma fase só termina com `npx tsc --noEmit`, `npm run lint`, `npm test` verdes **e** o gabarito passando.

### Regras de engenharia (as de sempre)
- Sem comentários no código; o porquê vai para `docs/`.
- Dado de negócio por `user.contaId`; dinheiro em centavos; reais só na borda.
- Texto de interface sem travessão e sem as frases proibidas de `src/lib/textoHumano.ts` (o teste de varredura do Ciclo 18 continua valendo).
- Uma migração por fase que mexe no banco, `2026112xxxxxxx_ciclo19_<fase>`, com `prisma migrate diff` vazio contra um Postgres descartável.
- Responsivo (1440, 1366, 390), claro e escuro.
- **Não faça commit, push nem deploy.** Deixe tudo para revisão com `git diff`.

### Leia antes de começar
`CLAUDE.md`; `docs/financeiro/definicoes.md`; `docs/financeiro/fontes-mercado-livre.md`; `docs/AUDITORIA-CICLO-18.md`; e o código de cada área:
- Frete e pagamento: `src/modules/financeiro/canais/mercadoLivre/mapeadorPagamento.ts` (`ehFrete`, `desconhecidos`), `mapeador.ts` (`extrairFreteComprador`, `mapearCustoEnvio`), `cliente.ts`, `src/modules/financeiro/ingestao/sincronizador.ts` (`resolverFrete`, `resolverFreteSemChamadas`, `ratearFreteDoPacoteEAtualizarIrmaos`, `resolverCustoAtualDoProduto`), `src/modules/financeiro/relatorios/motor.ts` (`calcularVenda`), `relatorios/faturamentoComFrete.ts` (linha do `comFrete`).
- Margem e custo: `src/lib/margem.ts`, `src/lib/pendencias.ts`, `src/lib/custo.ts`, `src/services/mercadoLivreService.ts` (`fetchCustosAnuncio`), `src/services/blingProductSync.ts` (`dadosComuns`, `precoVenda`), `src/modules/agente/nfe.ts`, `src/modules/agente/notaDeCompra.ts`, `src/modules/cadastro/*`.
- Imposto: `ConfiguracaoGeral` no `prisma/schema.prisma`, `motor.ts` (linha do imposto e `montarDre`).
- Inativos: `blingProductSync.ts` (`isProductActive`, `inativarProdutoPorBlingId`), `src/services/reposicaoService.ts`, `src/services/pendenciasService.ts`, `src/modules/agente/dados.ts`, `src/modules/controle/diagnostico.ts`, `src/modules/catalogo/listaProdutos.ts`.
- Ads: `canais/mercadoLivre/cliente.ts` (`listarGastosAds`), `mapeadorAds.ts`, `ingestao/ingestaoAds.ts`, `motor.ts` (`somarAds`, `origemAds`).
- Kubo: `src/modules/agente/**`, `src/components/agente/**`.

---

## Fase 0: diagnóstico com dado real (somente leitura)

Objetivo: medir cada erro em reais na conta da Leap Store antes de mexer em qualquer regra.

- Crie `scripts/diagnostico-ciclo19.ts` e o comando `npm run diagnostico:ciclo19`. Ele lê `DATABASE_URL` de produção (use `vercel env pull .env.producao` se não houver) e **só lê**: toda consulta roda dentro de `BEGIN TRANSACTION READ ONLY`, e as chamadas ao Mercado Livre e ao Mercado Pago são só `GET`. Nunca grave nada na produção nesta fase.
- O script escolhe as últimas 200 vendas válidas da conta da leapstore (mistura de preço abaixo de R$ 19, de R$ 19 a R$ 78,99, R$ 79 ou mais; Full, coleta/agência e Flex; pedidos de pacote) e, para cada uma, busca de novo, ao vivo:
  1. `GET https://api.mercadopago.com/v1/payments/{id}`: lista completa de `charges_details` com `name`, `type`, `accounts.from`, `accounts.to`, `amounts`.
  2. `GET /shipments/{id}/costs`: `receiver.cost`, `senders[].cost`, `senders[].compensation(s)`, `gross_amount`, `discounts`.
  3. `GET /orders/{id}`: `total_amount`, `paid_amount`, `payments[].installments`, `payments[].total_paid_amount`, `payments[].shipping_cost` se existir.
- Gere `docs/diagnosticos/2026-11-ciclo19.md` com:
  - **Tabela de cobranças:** cada combinação `name` × `type` × `from` × `to`, quantas vezes apareceu e soma em reais. Marque quais o `mapeadorPagamento` classifica como tarifa, frete, retenção ou descarta.
  - **Frete gravado × frete real:** por venda, `VendaCanal.freteVendedor` contra `senders[].cost − compensações` e `VendaCanal.freteComprador` contra `receiver.cost`. Totais da diferença por faixa de preço e por logística.
  - **Hipótese 1** (frete do comprador contado como custo do vendedor): confirmada ou não, com 3 exemplos.
  - **Hipótese 3** (cobranças descartadas): nomes e soma do que caiu em `desconhecidos`, em especial a tarifa por unidade abaixo de R$ 79 depois de 02/03/2026.
  - **Hipótese 5** (`paid_amount − total_amount` inclui juros): vendas parceladas em que a diferença não bate com `receiver.cost`.
  - **Margem do produto:** produtos hoje marcados `MARGEM_NEGATIVA` e a margem recalculada com frete real médio, imposto, embalagem e quantidade do kit.
  - **`list_cost` × frete real:** por anúncio com frete grátis, o `mlCustoFrete` gravado contra a média de `senders[].cost` das últimas vendas.
  - **Ads:** resposta crua (sem token) de `GET /advertising/advertisers?product_id=PADS`, do endpoint que o código usa hoje (`/advertising/product_ads/ads`) e dos endpoints da documentação atual de Product Ads (`/advertising/{site}/advertisers/{id}/product_ads/campaigns/search` com `metrics` e `aggregation_type=DAILY`, e o de métricas por item). Confira os caminhos e headers em https://developers.mercadolivre.com.br/pt_br/product-ads-leitura antes de chamar. Diga qual funciona e o que devolve.
  - **Impacto por mês** (últimos 6 meses): lucro como está hoje × lucro com cada correção, separado por erro.
- Se alguma hipótese for **refutada**, escreva isso no topo do relatório e ajuste as fases seguintes (não conserte o que não está quebrado).
- O relatório não pode ter token, nome, e-mail, CPF ou endereço de comprador.

---

## Fase 1: gabarito de vendas reais

- Escolha no diagnóstico 12 vendas que cubram: abaixo de R$ 19, entre R$ 19 e R$ 78,99, R$ 79 ou mais, Full, Flex, coleta/agência, kit, kit de quantidade, pacote com 2 pedidos, parcelada com juros, cancelada, devolvida parcialmente e uma com ads.
- Salve as respostas cruas anonimizadas em `src/modules/financeiro/__tests__/gabarito/vendas/*.json` (pedido, pagamento, custos do envio) e, para cada uma, um `esperado.json` com: faturamento, frete do comprador, frete do vendedor, subsídio do ML, tarifas (por componente), cobranças extras, imposto (alíquota do mês e base), custo, ads atribuído, margem de contribuição e total da nota (produto + frete do comprador).
- Os valores esperados saem das fontes primárias (custos do envio e cobranças do pagamento com `from = collector`), nunca do código atual.
- Teste `gabarito.test.ts`: roda as 12 vendas pelo pipeline inteiro (mapeador → resolução de frete → cálculo → motor) e exige igualdade em centavos.
- Gere `docs/diagnosticos/gabarito-para-conferir.md`: uma linha por venda com o número do pedido e os valores esperados, para eu conferir no painel do Mercado Livre. Se eu apontar diferença depois, o gabarito é corrigido e os testes refeitos.

---

## Fase 2: frete certo

- Crie `src/modules/financeiro/dominio/frete.ts` com `decomporFrete(custosEnvio, pagamento, pedido)` → `{ compradorPagou, vendedorPagou, subsidioMl, origem, confianca }`, onde:
  - `compradorPagou` = `receiver.cost`;
  - `vendedorPagou` = `senders[].cost` do vendedor menos compensações;
  - `subsidioMl` = `gross_amount − compradorPagou − vendedorPagou` (nunca negativo);
  - a fonte principal é `/shipments/{id}/costs` (é o que a documentação do ML manda usar para saber quem pagou); as cobranças do pagamento servem de conferência e de reserva.
- `mapeadorPagamento.ts`: só conta como custo do vendedor a cobrança com `accounts.from` do vendedor (`collector`, confirme o valor real no diagnóstico). Cobrança de frete paga pelo comprador nunca vira `freteVendedor`.
- **Fim do descarte silencioso:** toda cobrança paga pelo vendedor que não for tarifa, frete ou retenção vira `outrasTarifasMl` na venda (com o nome guardado em `CobrancaPagamento`), entra na margem e aparece na tela de Conferência numa lista "cobranças novas a classificar". Classifique no mapa as que o diagnóstico encontrou (inclusive a tarifa por unidade abaixo de R$ 79, com o nome real).
- Guarde em `CobrancaPagamento` também a origem (`accounts.from`).
- `extrairFreteComprador`: usa `receiver.cost` quando houver custos do envio; o `paid_amount − total_amount` fica só como reserva e nunca quando houver parcelamento com juros.
- Pacotes: frete do envio dividido entre os pedidos do pacote pelo valor dos produtos, uma vez só (sem dobrar quando cada pedido tem pagamento próprio).
- `VendaCanal` ganha `subsidioFreteMl` e `freteOrigemComprador`; o `freteOrigem` ganha o valor `CUSTOS_ENVIO`.
- **Faturamento com frete:** `faturamentoComFrete.ts` passa a ser `faturamento + frete pago pelo comprador` (o total da nota). Corrija o cartão, a tela e o texto de ajuda. Atualize `docs/financeiro/definicoes.md`.
- Os 4 modos de faturamento (`ModoFaturamento`) continuam, com a definição corrigida, e o padrão de conta nova passa a respeitar a resposta "a nota leva o frete" do perfil fiscal (Fase 5).

---

## Fase 3: uma margem só

- Crie `src/modules/financeiro/dominio/margemProduto.ts` com `calcularMargemDoAnuncio(contexto)` e use **em todos os lugares** que hoje calculam margem fora do motor: `lib/pendencias.ts`, `lib/margem.ts` (vira um invólucro ou sai), `services/saudeAnunciosService.ts`, `modules/agente/**`, `modules/ia/ferramentas/catalogo.ts`, `app/api/produtos/[id]/route.ts`.
- Entradas, cada uma com origem e confiança:
  - preço do anúncio;
  - tarifa real: média das tarifas das últimas 30 vendas daquele anúncio; sem venda, `listing_prices`; inclui a tarifa por unidade abaixo de R$ 79;
  - frete do vendedor: média do `vendedorPagou` das últimas 30 vendas do anúncio; sem venda, cotação de `shipping_options/free` marcada como estimada; zero quando o comprador ou o ML pagam (faixa e logística do anúncio);
  - imposto: alíquota do mês (Fase 5) sobre preço + frete do comprador quando a nota leva o frete;
  - custo: custo de aquisição (Fase 4) + embalagem; kit soma componente × **quantidade**;
  - ads: gasto médio por unidade do anúncio nos últimos 30 dias (Fase 7), mostrado separado ("antes de ads" e "depois de ads").
- Produto com mais de um anúncio mostra a margem **de cada anúncio** (Clássico e Premium, kit de quantidade), nunca "o primeiro ativo".
- Teste de coerência: para cada venda do gabarito, a margem unitária do anúncio na data da venda e a margem da venda no motor diferem no máximo pela média (explique a diferença no teste). E um teste que falha se algum arquivo fora de `dominio/` calcular margem por conta própria.

---

## Fase 4: custo de aquisição e preço preservado

- `PedidoCompra` ganha `freteCompra`, `ipi`, `icmsSt`, `seguro`, `outrasDespesas`, `desconto` (centavos, padrão 0). `PedidoProduto` ganha `custoUnitarioEfetivo`, calculado ao salvar: preço + rateio pelo valor de cada linha de frete, IPI, ST, seguro e outras, menos desconto, dividido por `quantidade × multiplicador`. A tela de pedido de compra ganha esses campos num bloco "Custos da nota" recolhido por padrão.
- `lib/custo.ts` usa `custoUnitarioEfetivo` na média ponderada.
- `modules/agente/nfe.ts` e `notaDeCompra.ts`: custo por item = `vProd + vFrete + vSeg + vOutro − vDesc + vIPI (imposto/IPI/IPITrib) + vICMSST (imposto/ICMS*)`, dividido pelas unidades. A prévia mostra a composição. Teste com fixtures de NF-e com e sem IPI e ST.
- **Preço manual preservado:** em `blingProductSync.ts`, `precoVenda` só é sobrescrito quando `precoOrigem` não é `MANUAL` (mesma regra que já protege o custo). Quando o Bling diverge do manual, o produto mostra o aviso "o preço no Bling é R$ X" com o botão "usar o do Bling".
- Custo do kit: confira `calcularCustoKit` e todo lugar que soma componentes; todos multiplicam pela quantidade.

---

## Fase 5: perfil fiscal e imposto por venda

- `ConfiguracaoGeral` ganha: `anexoSimples` (padrão `I`), `uf`, `notaIncluiFrete` (padrão `true`), `opcaoIbsCbs2027` (`DENTRO_DAS` | `FORA_DAS` | `NAO_INFORMADO`). Novo modelo `AliquotaMensal` (`userId`, `competencia` AAAA-MM, `aliquota`, `origem` `CONTADOR` | `CALCULADA`, `observacao`, único por conta e competência).
- Imposto da venda = alíquota da competência da venda × base, onde base = faturamento + frete do comprador quando `notaIncluiFrete`. Sem alíquota do mês, usa a do mês anterior informado e marca como estimada.
- **Alíquota calculada** (só Simples, Anexo I): a partir do faturamento dos últimos 12 meses do próprio Skubo, pela fórmula (RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12, com a tabela do Anexo I em `dominio/simplesNacional.ts` (confira os valores vigentes em fonte oficial antes de escrever e cite a fonte no arquivo de docs). Ela **não substitui** a do contador: aparece como sugestão e gera aviso quando diverge mais de 0,5 ponto ou quando a loja muda de faixa.
- Tela **Configurações → Impostos**: regime, anexo, UF, nota com frete, opção IBS/CBS 2027, tabela das alíquotas mês a mês (informada × calculada) e campo para lançar o DAS pago, com a diferença entre o imposto estimado e o pago.
- Lucro Presumido e Real: alíquota por tributo (PIS, COFINS, ICMS, IRPJ, CSLL) informada pelo contador e somada, com a memória do cálculo. Sem regra automática de DIFAL ou ST; deixe um campo opcional por UF de destino documentado como "a preencher com o contador".
- Reforma: guarde a opção de 2027 e mostre um aviso no perfil fiscal; nenhum cálculo de IBS/CBS neste ciclo.

---

## Fase 6: produto vivo, parado ou fora de linha

- `Produto` ganha `foraDeLinha` (manual) e `foraDeLinhaEm`. Crie `src/modules/catalogo/cicloDeVida.ts` com `estadoDoProduto(produto, vendas, anuncios, config, agora)` → `NOVO` | `ATIVO` | `PARADO` | `SEM_ANUNCIO` | `FORA_DE_LINHA`, mais `avisoBlingInativo`:
  - `FORA_DE_LINHA`: marcado pelo dono;
  - `SEM_ANUNCIO`: nenhum anúncio ativo vinculado (pausado ou finalizado conta como sem anúncio) e não é componente de kit com anúncio ativo;
  - `PARADO`: sem venda há `diasParaParado` (padrão 90, configurável por conta);
  - `NOVO`: cadastrado há menos de 30 dias;
  - `ATIVO`: o resto.
- Efeitos: reposição sugere compra só para `NOVO` e `ATIVO`; pendências, Kubo e nota da Central de controle ignoram `PARADO`, `SEM_ANUNCIO` e `FORA_DE_LINHA` (que aparecem só em "capital parado" quando têm estoque); Financeiro mostra tudo.
- Produto inativo no Bling que ainda vende continua vivo, com o aviso "inativo no Bling".
- Tela Produtos: filtro por estado, selo em cada linha, ação "Marcar como fora de linha" / "Voltar para a linha", e explicação do estado ao passar o mouse.

---

## Fase 7: Anúncios (Mercado Ads) com foco em lucro

- Reescreva `listarGastosAds` com os endpoints que a Fase 0 provou que funcionam: anunciante, campanhas com métricas diárias e métricas por item. Novo modelo `CampanhaAds` (`id externo`, `nome`, `status`, `strategy`, `roasAlvo`, `orcamento`, `orcamentoAutomatico`, `atualizadaEm`). `GastoAdsCanal` passa a guardar também vendas e valor diretos e indiretos e unidades orgânicas, quando a API trouxer.
- Falha na leitura de ads deixa de ser silenciosa: grava erro na sincronização e mostra aviso na tela de Anúncios e na Conferência.
- **Atribuição:** o gasto de cada anúncio no período entra no custo do produto do período, tenha ou não venda no mesmo dia. A soma dos produtos tem que bater com o total de ads da DRE (teste).
- **Tela `/anuncios`** (item "Anúncios" na barra lateral, grupo Vendas):
  - resumo do período: gasto, vendas por ads, ROAS, ACOS, TACOS, lucro depois de ads;
  - tabela por anúncio: gasto, vendas diretas e indiretas, ROAS, ACOS, TACOS, margem antes de ads (Fase 3), **ROAS de equilíbrio** (1 ÷ margem antes de ads), ROAS alvo da campanha, lucro por venda depois de ads, cobertura de estoque (local + Full) e a **recomendação** com o motivo em uma frase;
  - regras de recomendação (foco em lucro, configuráveis): ROAS real abaixo do equilíbrio por 14 dias → "Está dando prejuízo: suba o ROAS alvo para X ou tire da campanha"; ROAS alvo abaixo do equilíbrio → "O alvo atual aceita prejuízo: suba para X"; margem boa, estoque para 30 dias e sem ads → "Bom candidato para anunciar"; estoque para menos de 10 dias → "Pause ou baixe o orçamento até repor"; lucro mínimo desejado por venda (padrão 5% do preço) entra no cálculo do alvo sugerido;
  - campanhas: lista com status, estratégia, alvo e resultado.
- Só leitura no Mercado Livre: o Skubo recomenda, você muda no Mercado Ads. Botão "Abrir no Mercado Ads" quando houver link.
- Ferramenta nova do assistente de IA `desempenho_anuncios` usando a mesma fonte.

---

## Fase 8: Kubo que entrevista

- **Abertura geral antes do detalhe.** Nova etapa inicial com até 3 perguntas abertas: "De quais fornecedores você compra e o que compra de cada um?", "A nota de compra costuma vir com frete, IPI ou ST?", "Qual a alíquota que o contador passou para este mês?". Uma chamada do modelo rápido com saída estruturada transforma a primeira em vínculos fornecedor → produtos (por marca, categoria e nome), mostrados num único cartão para confirmar em lote. As outras duas viram configuração da loja.
- **Agrupar.** Perguntas do mesmo tipo e mesmo fornecedor ou marca viram uma pergunta só, com lista marcável ("Estes 12 produtos da marca X: você tem a nota? Me manda o XML").
- **Por que importa.** Cada pergunta traz o impacto em reais, calculado pela margem única: "O {produto} foi {x}% do faturamento do mês. Sem o custo, o lucro de {mês} está R$ {y} acima do real."
- **Devolver o efeito.** Depois de cada confirmação: "Pronto. Margem do {produto}: {z}%". A cada 5 respostas, um resumo do que mudou.
- **Texto que não se repete.** Cada tipo ganha 4 variações de pergunta e um conjunto de frases de ligação, guardadas e editáveis em Admin → Kubo → Perguntas, escolhidas sem repetir na mesma sessão. O modelo continua entrando só para entender texto livre e para a abertura geral.
- **Memória da loja.** O que o dono já disse (fornecedor preferido, nota com frete, alíquota, unidade de compra) vira `PreferenciaLoja` e botão pronto nas próximas perguntas.
- **Só o que importa.** A fila ignora produtos fora de `NOVO` e `ATIVO` (Fase 6) e usa a margem única (Fase 3), então "margem negativa" falsa some.
- Atualize o conjunto de avaliação (`npm run avaliar:agente`) com as frases da abertura geral e rode com a chave de produção; guarde o relatório em `docs/avaliacoes/`.

---

## Fase 9: de onde veio este número

- Componente `src/components/ui/OrigemDoValor.tsx`: ao clicar num valor, mostra a conta com os números, a fonte de cada parcela e o selo `confirmado`, `estimado` ou `faltando`. Exemplo: "Lucro R$ 8,40 = 79,90 venda − 10,39 tarifa − 0,00 frete (pago pelo comprador) − 4,79 imposto (6,00%, informado pelo contador para 11/2026) − 56,32 custo (última compra, 12/11)".
- Use em: lucro e margem da venda, frete, imposto, custo do produto, margem do anúncio, faturamento com frete, lucro do produto, ROAS de equilíbrio.
- O cálculo devolve a memória junto (não remonte a conta na tela).
- Painel principal: selo da Conferência com o Mercado Livre ("Novembro bate com o Mercado Livre: diferença de R$ 0,00" ou a diferença com o link para ver).

---

## Fase 10: reprocessar o histórico e avisar

- Suba `VERSAO_DADOS_FINANCEIROS` para reimportar 400 dias com as regras novas (o mecanismo já existe).
- Antes de reprocessar em produção, grave um retrato por conta e mês (faturamento, faturamento com frete, frete, imposto, custo, margem, lucro). Depois, gere o antes e depois por conta em `/admin` (aba Financeiro → Recalculo do Ciclo 19).
- Aviso dentro do app, para cada conta com diferença: "Recalculamos frete, custo e imposto com os dados do Mercado Livre. O lucro de {mês} mudou de R$ {a} para R$ {b}. Veja o que mudou." com link para uma página que explica cada correção em linguagem simples.

---

## Fase 11: testes, documentação e relatório

Testes unitários (além do gabarito):
- `decomporFrete` em todas as faixas e logísticas, pacote, parcelado com juros, cancelado, devolvido.
- `mapeadorPagamento` com `from` do comprador e do vendedor, cobrança desconhecida virando `outrasTarifasMl`.
- `faturamentoComFrete` igual ao total da nota.
- Margem única: kit com quantidade, imposto com frete na base, anúncio sem venda (estimado), dois anúncios do mesmo produto.
- Custo efetivo do pedido de compra e da NF-e (com IPI, ST, frete, desconto).
- Preço manual preservado na sincronização do Bling.
- Alíquota mensal: informada, calculada pelo RBT12, aviso de mudança de faixa.
- Ciclo de vida: cada estado e o efeito em reposição, pendências e Kubo.
- Ads: soma por produto igual à DRE; cada regra de recomendação; leitura falhando gera aviso.
- Kubo: agrupamento, variação de texto, impacto em reais, memória da loja, abertura geral com provedor falso.
- `OrigemDoValor`: a memória do cálculo soma exatamente o valor mostrado.

E2E (`e2e/12-numeros-certos.spec.ts`): venda abaixo de R$ 79 com frete do comprador não fica negativa; abrir a origem do lucro de uma venda; marcar produto fora de linha e ver sumir da reposição e do Kubo; tela de Anúncios com recomendação; Kubo agrupando produtos de um fornecedor; tudo também no celular 390.

Documentação:
1. `docs/financeiro/definicoes.md` reescrito: frete em três partes, faturamento com frete = total da nota, imposto por competência com base configurável, margem única, ads por período.
2. `docs/financeiro/fontes-mercado-livre.md`: cada campo confirmado na Fase 0 sai de "pendente" com a data e o pedido de referência (sem dado pessoal).
3. `CLAUDE.md`: fontes da verdade novas (frete, margem do anúncio, custo efetivo, alíquota mensal, ciclo de vida do produto, ads e recomendações, memória do cálculo) e "Ciclo atual".
4. `docs/MANUAL-DO-USUARIO.md` e `/ajuda/manual`: Anúncios, Impostos, Fora de linha, "de onde veio este número".
5. `docs/AUDITORIA-CICLO-19.md`: hipóteses confirmadas e refutadas com números, decisões tomadas sozinho, impacto do recálculo por mês, riscos e próximos passos.

Bateria final, com os números no relatório: `npx tsc --noEmit`, `npm run lint`, `npm test`, gabarito, `npm run build`, `npm run test:e2e`.

### Checklist antes de ir ao ar (no fim da auditoria)
- [ ] Eu conferi `docs/diagnosticos/gabarito-para-conferir.md` contra o painel do Mercado Livre.
- [ ] Alíquota de novembro/2026 informada pelo contador lançada em Configurações → Impostos.
- [ ] Backup do banco e ensaio da reimportação numa cópia restaurada, com o antes e depois revisado.
- [ ] Tela de Anúncios lendo dados reais da conta.
- [ ] Texto do aviso de recálculo revisado.

---

## Ordem se o tempo apertar

**0 → 1 → 2 → 3 → 4 → 5 → 10 → 9 → 6 → 7 → 8 → 11.**
Frete, margem, custo e imposto vêm antes de qualquer tela nova, porque toda tela nova depende deles. O que ficar de fora fica registrado na auditoria.

## Relatório final

Em português, curto: hipóteses confirmadas e refutadas com o valor de cada erro, o que mudou por área, números da bateria e do gabarito, impacto do recálculo no lucro de cada mês, decisões tomadas sozinho, o que eu preciso conferir ou configurar e os riscos. Não faça commit nem deploy.
