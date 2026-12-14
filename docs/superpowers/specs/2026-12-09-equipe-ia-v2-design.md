# Equipe IA de verdade: desenho (Ciclo 22)

Data: 09/12/2026. Substitui as Entregas B e C do `PROMPT-CICLO-21-EQUIPE-IA.md`. A Entrega A do Ciclo 21 fica como base.

## 1. Por que

O dono testou a Entrega A localmente e achou a parte de IA amadora: a Sala de comando parece demonstração, não tem gráfico, e os agentes não conversam com o resto do Skubo. O código confirma o diagnóstico:

- **Três IAs que não se falam.** O Assistente (`modules/ia/assistente.ts`) lê 14 ferramentas de dado da loja, mas só responde. O Kubo que configura a loja (`modules/agente/**`) só preenche cadastro. O Kubo da Sala (`modules/equipeIa/kubo/`) tem 4 ferramentas (`criar_trabalho`, `pedir_esclarecimento`, `perguntas_em_aberto`, `fila_da_equipe`) e não enxerga venda, estoque nem margem.
- **Uma especialista só.** A cena tem a Nina e o Kubo; os outros cinco estão no registro com `disponivel: false`.
- **A Sala não mostra dinheiro.** Quatro cartões de número, nenhum gráfico, nenhum valor gerado.
- **Pagamentos espalhados.** A assinatura do Skubo (`cobranca/webhookMercadoPago.ts`), a compra de créditos (`ia/compraCreditos.ts`) e o plano da Equipe (`equipeIa/assinatura.ts`) são separados pelo começo do `external_reference`. Referência desconhecida cai na assinatura do Skubo. A gravação de `PagamentoPlataforma` falha em silêncio (`.catch(console.error)`). Não há conciliação com o Mercado Pago, a implantação não tem pagamento e nenhum pagamento emite nota fiscal.

O dono pediu: arquitetura de IA robusta, com boas práticas (cada agente com sua responsabilidade e rotina, agentes que conversam entre si, RAG, guardrails, cache), tudo voltado ao Mercado Livre e a mais lucro, escalável, separado por modelo de negócio e com os pagamentos configurados corretamente.

## 2. Objetivos

1. Uma equipe só, com um cérebro de conversa só (o Kubo) presente em todas as telas.
2. Sete agentes com responsabilidade, rotina, limites, métrica de lucro e orçamento próprios: Kubo, Nina, Caio, Beto, Duda, Téo e Lia.
3. Agentes que colaboram por pedidos tipados, sem loop e sem texto livre entre modelos.
4. Conhecimento em camadas com fonte para toda afirmação.
5. Proteções em seis camadas, com conjunto de ataques que precisa passar inteiro.
6. Custo previsível: cache por agente, lote pela metade do preço, modelo certo por tarefa, orçamento por agente.
7. Escala para 5.000 lojas, provada com teste de carga de 1.000 lojas falsas.
8. Cada linha de receita como produto próprio, com cobrança, custo e margem separados.
9. Pagamentos de ponta a ponta: um módulo de cobrança, todas as situações, conciliação diária, nota fiscal e prova antes da produção.
10. Uma Sala de comando que mostra trabalho real e dinheiro: gráficos, valor protegido, página de cada agente.

## 3. Não objetivos

- Outro marketplace além do Mercado Livre (a interface fica pronta para isso, a integração não).
- Geração de imagem.
- Chat entre clientes ou atendimento humano dentro do Skubo.
- Busca por significado (vetores) antes de a avaliação provar ganho.

## 4. Anti-objetivos (falha mesmo se funcionar)

- Agente que decide preço, prazo ou permissão pelo modelo.
- Qualquer item da lista "nunca automático" do Ciclo 21 feito sem a pessoa.
- Animação de trabalho que não aconteceu, número inventado ou "valor gerado" sem a conta aberta.
- Loja que custa mais de IA do que paga.
- Pagamento aprovado no Mercado Pago que o Skubo não registra, ou crédito entregue sem pagamento.
- Escrita real no Mercado Livre durante o desenvolvimento.
- Raspar página do Mercado Livre.

## 5. Restrições

- Tudo do `CLAUDE.md` e das regras de engenharia do Ciclo 21 (sem comentários, `contaId`, centavos, `verifyUserAtivo`, zod, executor único, `embrulharDadosExternos`, `humanizarTexto`, migração que só acrescenta, responsivo, claro e escuro).
- `EQUIPE_IA` e `EQUIPE_IA_ESCRITA` desligados na produção até o dono ligar.
- Sem commit, push ou deploy sem pedido.
- Duda e Téo só saem de `OBSERVA` com as fases do Ciclo 20 de que dependem no código.
- Repositório público: dado de loja fica fora do git.
- Banco de produção no Neon já estourou cota (novembro de 2026): eventos, rastros e índices precisam de retenção e de agregados.
- A Anthropic proíbe login de conta Claude em app de terceiro: só chave de API ou conector.

## 6. Abordagens consideradas

| Tema | Escolhida | Descartadas |
|---|---|---|
| Orquestração | Orquestrador próprio no Postgres, estendendo a fila da Entrega A | Managed Agents da Anthropic (perde controle de custo por loja, dado e token do ML fora da casa); framework de agentes (dependência sem ganho) |
| Conversa entre agentes | Quadro da loja com sinais e pedidos tipados, validados por código | Modelos conversando em texto livre (caro, imprevisível, loop) |
| Entrada de conversa | Um Kubo só, que une Assistente, configurador e gerente | Três entradas |
| Conhecimento | Fatos por código, depois busca por palavras em português no Postgres; vetores só com ganho provado | Vetores desde o início |
| Cobrança da Equipe | Cobranças separadas por linha no cartão, tela única "Minha assinatura" | Uma cobrança única somando tudo (troca de valor, falha parcial e cancelamento ficam acoplados) |
| Fila em escala | Três faixas e controle de vazão no Postgres; processador dedicado só se o teste de carga pedir | Serviço de fila externo desde já |

## 7. O desenho

### 7.1 Camadas

```
Sinais (aviso do ML, Bling, ação no app, rotina)
  → Roteador (código: agente, faixa, prioridade, prazo, chave idempotente)
  → Agente: montarContexto (código + busca) → decidir (código) → redigir (modelo) → conferir (código e modelo nas classes de risco)
  → Proposta → pessoa ou limite → executor único → ML ou módulo do Skubo
  → Resultado medido → memória da loja → avaliação → autonomia
```

### 7.2 Contrato do agente

`modules/equipeIa/agentes/<id>/` com `gatilhos`, `rotinas`, `montarContexto`, `decidir`, `redigir`, `conferir`, `paraPropostas`, `limitesPadrao`, `nunca`, `metricaDeLucro`, `orcamento` e `pedidosQueAceita`. O registro central (`agentes.ts`) alimenta Sala, admin, avaliações e testes. Agente novo é uma pasta nova; o núcleo não muda.

### 7.3 Os agentes

| Agente | Responsabilidade | Rotina | Nunca | Métrica |
|---|---|---|---|---|
| Kubo | Conversa, divide o trabalho, resolve conflito, resumo | Sob demanda, 8h, sexta 17h | Executar sem especialista | Decisões resolvidas |
| Nina | Perguntas e pós-venda | Aviso, varredura de 15 min | Prometer reembolso, contato fora do ML | Tempo de resposta, perguntas que viram venda (estimado) |
| Caio | Reclamações, atrasos, devoluções, reputação | Aviso, 8h e 16h | Reembolso, devolução, mediação sozinho | Resolvidas no prazo, reputação |
| Beto | Estoque, Full, compras | 7h | Enviar pedido ao fornecedor | Ruptura evitada, capital liberado |
| Duda | Preço e concorrência | 6h em lote | Abaixo da margem mínima, durante promoção | Lucro por anúncio antes e depois |
| Téo | Mercado Ads | Diária e semanal | Aumentar orçamento, criar campanha | Gasto cortado sem perder venda |
| Lia | Ficha e qualidade do anúncio | Semanal em lote, ou por pedido | Criar, pausar ou encerrar anúncio, inventar fato | Dúvidas repetidas a menos, conversão |

### 7.4 Quadro da loja

`SinalLoja` (fato observado, com origem e validade) e `PedidoEntreAgentes` (de, para, tipo de um catálogo fechado, dados validados por zod, motivo, profundidade, chave). Profundidade máxima 3. Pedido para agente desligado ou não contratado vira item para a pessoa, nunca fica preso. Conflito resolvido pelo Kubo por prioridade fixa: prazo do ML > ruptura > margem > crescimento.

### 7.5 Kubo único

Um ponto de conversa em todas as telas. Intenção por regras e, se não bastar, modelo rápido: pergunta de número (ferramentas de leitura de hoje), configurar (fila do configurador), ordem (trabalho), ajuda (base), ação (proposta). Busca de ferramentas da API para manter o começo do pedido estável. Regras de cobrança preservadas: configurar continua sem débito; pergunta de número e ordem debitam como hoje. Botão "Pedir à equipe" com o contexto da tela em Reposição, Anúncios, Produtos, Financeiro e Central de controle. A Central mostra quem cuida de cada item crítico e deixa delegar.

### 7.6 Conhecimento

1. Fatos da loja por código (produto, anúncio, estoque, frete, garantia, prazo).
2. Memória da loja: políticas (troca, garantia, nota, horário, envio), tom, aprendizados e respostas aprovadas.
3. Regras do Mercado Livre escritas e versionadas no repositório.
4. Base do Skubo (manual e perguntas frequentes).

Busca: identificação direta para fatos; `tsvector` em português mais `pg_trgm` para memória, regras e base. Toda afirmação aponta para a fonte; o código confere número e medida do texto contra os fatos. Sem fonte, o agente pergunta à loja. Dado pessoal do comprador nunca vai para índice.

### 7.7 Proteções

Entrada (dado externo embrulhado, instrução do Skubo só no canal de sistema, detecção de comando escondido), política (código: níveis, nunca, limites por ação, dia e anúncio, interruptores por agente, loja e plataforma), saída (formato, número contra fonte, proibições do ML, promessa proibida, texto humano), ação (executor único, idempotência, releitura, conferência do resultado, desfazer de 24 h onde o ML permite), custo (orçamento por agente e rotina, disjuntor), pessoas e LGPD (custo oculto sem `VER_CUSTO`, texto do comprador oculto no admin, rastro de aprovação). Conjunto de ataques que precisa passar inteiro.

### 7.8 Cache e custo

Começo do pedido em três trechos por agente (fixo; loja; variável). TTL de 5 min como padrão; 1 h só onde a conta fechar. Taxa de acerto no admin a partir de `UsoIa.tokensCacheLeitura`. Pergunta repetida no mesmo anúncio reaproveita a resposta aprovada sem modelo. Lote pela metade do preço para o que ninguém espera. Modelo e esforço por tarefa em `tarefas.ts`. Orçamento por agente e por rotina, mostrado antes de salvar.

### 7.9 Escala

Três faixas na fila (urgente, normal, lote) com justiça por loja; lote espera quando a fila enche. Controle de vazão global para a Anthropic e por app e vendedor no ML. Pool de conexões obrigatório; eventos, rastros e uso com retenção apagada em lotes (partição declarativa só se o teste de carga pedir, porque o Prisma não a gerencia); a Sala e o admin leem agregados diários. Cache compartilhado e limite de uso no Redis quando o teste de carga indicar. Interface de canal para o marketplace. Metas com alerta: pergunta até proposta abaixo de 2 min no p95, falha de execução abaixo de 1%, fila atrasada, custo do dia perto do teto. Teste de carga com 1.000 lojas falsas.

### 7.10 Linhas de receita

| Linha | Cobrança | Pagamento | Custo direto |
|---|---|---|---|
| Skubo | Mensal ou anual | Assinatura no cartão | Infraestrutura |
| Equipe IA | Mensal pelo tamanho da equipe | Assinatura separada | IA |
| Créditos avulsos | Pacote | Pix ou cartão, único | IA |
| Chave própria | Taxa mensal menor | Assinatura | Quase nenhum |
| Implantação | Uma vez | Pix ou cartão, único | Horas da equipe |
| Conector | Incluído com limite | Nenhum | Infraestrutura |

Indicação é desconto (custo de aquisição). Planos da Equipe por tamanho, mantendo os ids de hoje: Degustação e Essencial (Kubo e Nina), Profissional (mais Caio, Beto e Lia), Escala (todos). Admin com MRR, cancelamento, taxa do Mercado Pago, imposto e margem por linha; simulador por linha.

### 7.11 Pagamentos

Módulo de cobrança único com referência tipada (`skubo:v2:<linha>:<id>`, aceitando as antigas); referência desconhecida recusada com alerta; gravação obrigatória com fila de nova tentativa; todas as situações por linha; troca de plano proporcional; implantação paga; conciliação diária com o Mercado Pago; livro da plataforma por linha; nota fiscal de serviço por uma interface de emissor (falso até o dono escolher o emissor); `npm run verificar:pagamentos` somente leitura e e2e com usuários de teste do Mercado Pago.

### 7.12 Sala de comando

Telas de exemplo aprovadas pelo dono antes de qualquer código de tela. Cena com os 7 (contratados acesos, os outros apagados mostrando o que encontrariam por código); gráficos de custo × valor protegido por semana, tempo de resposta × meta, termômetro de reputação e fila por agente; "Esperando você" por prazo com o dinheiro em jogo; "Acontecendo agora" com link para o objeto; página de cada agente; briefing da manhã; celular com aprovações primeiro. Gráficos com Recharts (já no projeto).

### 7.13 Rastro e avaliação

Rastro por trabalho com cada passo, tempo, tokens, cache e custo, visível no admin. Avaliação por agente antes de subir prompt ou modelo (Duda e Téo com tabela de decisão de pelo menos 30 casos; Caio e Lia com avaliação de texto; ataques). Medição em produção: aprovada sem edição, motivo de recusa, tempo até aprovar, resultado em 14 dias. Edição da pessoa vira candidata a aprendizado. Autonomia pela regra dos 20 aprovados com 90% sem mudança.

## 8. Ordem

1. Fundação, Kubo único e Sala nova (com a parada para as telas de exemplo).
2. Linhas de receita e pagamentos.
3. Caio e Beto, com Operação e Compras.
4. Dinheiro certo (Ciclo 20, Fases 0, 1, 3, 4, 5 e 6), Duda e Téo.
5. Lia, agenda, reunião da semana e rotinas da loja.
6. Chave própria, conector, diagnóstico grátis, crescimento e o teste de carga final.

## 9. Decisões tomadas sem o dono (para conferir)

1. "Separar por modelo de negócio" entendido como linhas de receita com produto, cobrança, custo e margem próprios.
2. As fases do Ciclo 20 de que Duda e Téo dependem entram neste ciclo (1, 3, 4 e 5), junto com a Fase 0 que as prova e a Fase 6 (Full parado), que é do Beto.
3. Pagamentos sobem para a Entrega 2, logo depois da fundação, porque a equipe precisa ser vendida com cobrança certa antes de crescer.
4. Escala dimensionada para 5.000 lojas e provada com 1.000.
5. Cobranças separadas por linha no cartão.
6. Planos da Equipe por tamanho de equipe, mantendo os ids `degustacao`, `essencial`, `profissional` e `escala`.
7. Busca por palavras no Postgres antes de vetores.

## 10. O que fica para quem constrói

Nomes de tabela e rota, forma exata dos esquemas zod, divisão interna dos componentes da Sala, escolha das bibliotecas de teste de carga dentro do que já existe, desenho exato das telas (depois da aprovação das telas de exemplo), escolha do emissor de nota dentre os que tiverem API documentada (o dono confirma com o contador).
