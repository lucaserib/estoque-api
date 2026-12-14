# QA do Skubo — 08/12/2026

Rodado numa cópia limpa do commit 9d0055a, com Postgres descartável. Mudanças em `docs/qa/skubo-qa-08-12.patch` (já aplicado na árvore de trabalho, sem commit).

## Resultado da bateria

| Camada | Resultado |
| --- | --- |
| Testes de unidade (vitest) | 1.358 passam, 0 falham |
| Testes com banco (`TESTE_BANCO_URL`) | 83 passam (antes pulavam sem o banco) |
| Jornadas novas (banco real + ML/Bling/MP simulados) | 14 passam |
| Tipagem (tsc) e lint | limpos |
| Build de produção | passa |
| E2E Playwright, 3 tamanhos de tela | 66 passam, 0 falham, 48 pulados de propósito (um tamanho por fluxo; áudio desligado) |
| E2E novo: sem rolagem lateral em 9 telas × 3 tamanhos | falhava em /controle; passa depois da correção |

## Jornadas novas (`src/__jornadas__/`)

1. **Venda do Mercado Livre até o DRE:** aviso de pedido pago → venda com tarifa 2,99, frete 6,85, imposto, custo e margem R$ 10,78; a margem gravada é a mesma da tela Lucro por venda; aviso repetido não duplica; cancelado não soma; DRE do mês conta o pedido.
2. **Estoque do Bling até o saldo do Skubo:** aviso de estoque cria o armazém do depósito e grava o saldo; novo saldo substitui o antigo; aviso de outra empresa não mexe na conta.
3. **Teste grátis, assinatura e cobrança:** teste libera; teste vencido trava; assinatura autorizada libera; pagamento aprovado abre o período e repetido não conta duas vezes; recusado dá tolerância de 5 dias e depois trava; cancelada usa até o fim do período.

Rodar: `TESTE_BANCO_URL=postgresql://... npx vitest run src/__jornadas__`

## Problemas encontrados

| # | Problema | Situação |
| --- | --- | --- |
| 1 | Central de controle rola para o lado no celular (491 px em 390) e em 1366 px: coluna `1fr` esticada pela linha de exemplos que não quebra | Corrigido (`minmax(0,1fr)` + `min-w-0`) e protegido pelo e2e 13 |
| 2 | No celular, o aviso "Instale o Skubo", o botão do Kubo e a barra de baixo empilham e cobrem cerca de 1/4 da tela por cima do conteúdo | Para o Claude Code |
| 3 | Alvos de toque menores que 36 px: Produtos 190 de 232, Financeiro 44 de 74, Visão geral 32 de 70 | Para o Claude Code |
| 4 | Tabelas largas no celular (Visão geral, Financeiro, Produtos, Anúncios) rolam dentro do cartão em vez de virar lista | Para o Claude Code |
| 5 | Visão geral no celular: 4 botões e avisos antes do número principal; o faturamento só aparece depois do banner de indicação e das tarefas | Para o Claude Code |
| 6 | Os e2e chamam a API real do Mercado Livre com token falso (UNAUTHORIZED em reposição e conta ML): o teste não é isolado e a tela mostra "Parte da atualização falhou" | Para o Claude Code |
| 7 | Marketing: o Reel 2 dizia "Skubo cruza Bling e Mercado Livre" para estoque. O app compara o saldo local com o Bling (ESTOQUE_DIVERGENTE) e mostra o estoque do anúncio e do Full, mas não compara Bling × anúncio do ML | Pauta corrigida; recurso novo é decisão do Lucas |

## Prompt para o Claude Code (projeto estoque-api-1)

```
Leia docs/qa/RELATORIO-QA-08-12.md. O patch já está aplicado na árvore: revise, rode
`npx vitest run` com TESTE_BANCO_URL, `npx playwright test e2e/13-sem-rolagem-lateral.spec.ts`
e commite. Depois, só no layout até 430 px, sem mudar regra de negócio:
1. Camadas flutuantes: o aviso de instalar o app e o botão do Kubo nunca cobrem conteúdo nem um ao
   outro; o aviso vira faixa que some depois de fechado e o Kubo fica acima da barra de baixo.
2. Alvos de toque de 44 px em botões, links e ícones de Produtos, Financeiro e Visão geral.
3. Tabelas da Visão geral, Financeiro, Produtos e Anúncios viram lista de cartões no celular.
4. Visão geral no celular: o número principal primeiro; ações secundárias num menu "Mais".
5. E2E isolado: apontar ML_API_BASE (ou equivalente) para um servidor falso no playwright.config
   para nenhum teste chamar o Mercado Livre de verdade.
6. Acrescentar ao e2e 13 uma checagem de alvos de toque menores que 44 px no celular.
Capturas antes e depois em 390x844 e 1440x900; rode a bateria inteira e mostre o resumo.
```
