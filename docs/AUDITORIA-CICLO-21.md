# Auditoria do Ciclo 21: Equipe IA (Entrega A)

Plano: `PROMPT-CICLO-21-EQUIPE-IA.md` (fora do git). Esta sessão executa só a **Entrega A** (Fases 0 a 9). Nada foi commitado, enviado ou publicado. `EQUIPE_IA` e `EQUIPE_IA_ESCRITA` ficam desligados; nenhuma resposta, preço ou mensagem real vai ao Mercado Livre.

Mudanças não commitadas que não são deste ciclo e foram preservadas como estavam: `src/app/(root)/controle/page.tsx`, `src/components/controle/AnaliseIaCard.tsx`, `docs/qa/`, `src/__jornadas__/`, `e2e/13-sem-rolagem-lateral.spec.ts` e a mudança do `.gitignore`.

Se o contexto acabar no meio, retome pela tabela de situação abaixo, sem refazer o que já está marcado como pronto.

## Situação

| Fase | Situação |
|---|---|
| 0. Provas (somente leitura) | pronta (prova com a conta real pendente, comando abaixo) |
| 1. Custo medido e teto | pronta |
| 2. Trabalho, eventos e políticas | pronta |
| 3. Executor único | pronta |
| 4. Nina | pronta (avaliação com o modelo real pendente) |
| 5. Kubo gerente, ordens e áudio | pronta (aba Equipe e microfone entregues com a Fase 6) |
| 6. Sala de comando e Aprovações | pronta |
| 7. Cobrança, créditos e Planos | pronta |
| 8. Admin | pronta |
| 9. Testes e fechamento | pronta |

Linha de base antes de qualquer mudança (08/12/2026, banco descartável em `TESTE_BANCO_URL`): 220 arquivos de teste, 1.466 testes, todos passando (inclui as jornadas de `src/__jornadas__`).

O Postgres descartável precisa de `max_connections` acima de 100 (usei 600): com 100, cada arquivo de teste abre o próprio pool e a bateria falha ao acaso com "too many clients". Não é defeito do código.

## Plano em etapas

### Fase 0: provas
1. `scripts/verificar-ciclo21.ts` + `npm run verificar:ciclo21`, com as travas do diagnóstico do Ciclo 19: lê `.env.producao`, uma transação `READ ONLY`, só `GET` no ML, não renova token, `removerSegredosDoTexto` em tudo que grava, saída em `docs/diagnosticos/` (fora do git).
2. Sondas: permissões do app (`/applications/{id}`), perguntas (`/questions/search` com `api_version=4`), pós-venda (`/messages/packs/...`, `action_guide`, `caps_available`), reclamações (`/post-purchase/v1/claims/search`), preço (`/suggestions/user/{id}/items`, `price_to_win?version=v2`, `/pricing-automation/items/{id}/automation`), demanda (visitas, `highlights`, avaliações), Ads (leitura e, sem escrever, se a conta tem permissão de escrita), volume de 90 dias (só contagens).
3. Documentação do ML e preços da Anthropic conferidos na web; o que não deu para confirmar fica pendente, com o comando para rodar na sua máquina.

### Fase 1: custo e teto
1. `UsoIa`: `custoMicroCentavos`, `agente`, `trabalhoId`, `origemChave`. Somas novas pela coluna nova, com o valor antigo convertido quando ela for nula.
2. `modules/ia/precos.ts`: tabela de preços versionada (`TabelaPrecosIa`), valores iniciais das variáveis `IA_PRECO_*`, faixa longa do Haiku, transcrição por minuto e cotação.
3. `modules/equipeIa/orcamento.ts`: reserva antes (`SELECT ... FOR UPDATE` na linha `OrcamentoIaConta` do ciclo), acerto depois, degraus por conta (principal até 80%, rápido até 100%, só código depois, folga de 10% para crédito pago), disjuntor da plataforma (teto diário e mensal, avisos em 50/80/100%).
4. `IA_ORCAMENTO_MENSAL_CENTAVOS` volta a ter padrão 1000 no código.

### Fase 2: trabalho, eventos e políticas
1. Modelos `ConfiguracaoEquipeIa`, `AgenteLoja`, `TrabalhoEquipeIa`, `PropostaEquipeIa`, `EventoEquipeIa`, `AprendizadoLoja`, `PerguntaMl`, `ConversaMl`, `ReclamacaoMl`.
2. `modules/equipeIa/fila.ts`: reserva com `FOR UPDATE SKIP LOCKED`, `travadoAte`, espera crescente, no máximo 3 por conta, `after()` + cron `equipe-ia-fila`.
3. Papéis `EQUIPE_IA_VER`, `EQUIPE_IA_APROVAR_ATENDIMENTO`, `EQUIPE_IA_APROVAR_PRECO`, `EQUIPE_IA_APROVAR_COMPRA`, `EQUIPE_IA_CONFIGURAR`; custo e lucro só com `VER_CUSTO`.
4. Registro dos agentes, níveis, ações proibidas e `prontidaoDosAgentes` (Duda e Téo travados em Observa enquanto o Ciclo 20 não estiver no código).

### Fase 3: executor único
`modules/equipeIa/executor.ts` com as 6 checagens, `ExecucaoMl`, `EQUIPE_IA_ESCRITA=0` gravando `SIMULADA`, ML falso para e2e (`ML_PROVEDOR_FALSO=1`), desfazer e teste de varredura da escrita no ML.

### Fase 4: Nina
Tópico `questions` no webhook, busca dos últimos 7 dias ao ligar, conferência a cada 15 minutos, contexto por código, regra local, modelo rápido com saída estruturada, conferência por código, segunda conferência, escalada, nível `FAZ_COM_LIMITE` com a regra dos 20, aprendizados, pós-venda e `npm run avaliar:equipe` (120 perguntas).

### Fase 5: Kubo gerente
`POST /api/equipe-ia/ordem` (SSE) com o laço do assistente e `criar_trabalho`, áudio com `EQUIPE_IA_AUDIO`, resumo do dia às 8h e a aba Equipe no botão do Kubo.

### Fase 6: Sala de comando
Cena isométrica em SVG (`components/equipeIa/cena/`), letreiro da loja, tempo real por consulta (4 s / 30 s / parado), estados tirados do banco, Esperando você, Acontecendo agora, barra de pedido, faixa do dia, Personalizar, primeira visita, vazio/erro/sem crédito e `/equipe-ia/aprovacoes`.

### Fase 7: cobrança e Planos
`ConfiguracaoComercial.equipeIa`, `AssinaturaEquipeIa`, lote do ciclo pelo pagamento, subir/descer/cancelar, avisos de 80/100%, migração de perguntas para créditos (× 5), `/equipe-ia/planos`, seção em `/planos`, termos e privacidade (rascunho para advogado).

### Fase 8: admin
`/admin/equipe-ia` com visão geral, agentes, planos e simulador de margem, contas, execuções, testar, implantações e prontidão. Toda mudança com motivo e `auditar()`.

### Fase 9: testes e fechamento
Testes unitários e de banco da lista do plano, `e2e/14-equipe-ia.spec.ts`, documentação e relatório da Entrega A.

## Decisões tomadas sozinho

1. **Só Kubo e Nina aparecem na Entrega A.** Caio, Duda, Téo, Lia e Beto são da Entrega B. Para não deixar nada pela metade na tela, a cena, o admin e os planos mostram os agentes que já trabalham; o registro (`agentes.ts`) tem a lista completa com `disponivelNaEntrega`, e a Entrega B só liga a chave.
2. **Agenda fica fora do menu** até a Fase 15 (Entrega B). O menu da Equipe IA tem Sala de comando, Aprovações e Planos.
3. **Chave própria e conector ficam fora da tela de Planos** até a Entrega C. A implantação assistida entra como pedido (sem pagamento): a loja pede, o admin acompanha. A compra pelo Checkout Pro é da Fase 18.
4. **Mensagem do agente do ML na conversa:** a Nina só responde o comprador do pedido (ver Fase 0, item 3).
5. **Pacotes avulsos num lugar só.** Os pacotes da Equipe e do Skubo IA são os mesmos (`ConfiguracaoComercial.iaPacotes`, agora 250 créditos por R$ 29,70 e 800 por R$ 79,00); a oferta da Equipe (`equipeIa`) não tem pacote próprio, para o preço do crédito não existir em dois lugares.
6. **`/planos` público** só mostra a Equipe IA quando ela está aberta a todas as lojas (`EQUIPE_IA=1` e a plataforma com "liberar todas"). Com a lista de contas liberadas, a seção não aparece para quem não pode contratar.
7. **Implantação assistida** é um pedido sem pagamento (`PedidoImplantacao`): a loja deixa contato e horário, o admin acompanha. A cobrança é combinada na primeira chamada até a Fase 18.
8. **Termos e privacidade** ganharam a seção da Equipe IA marcada como "rascunho para revisão do advogado"; nada foi publicado como versão nova dos termos.
9. **Conversão de perguntas para créditos** em duas partes: o SQL da migração multiplica por 5 os lotes ativos (com um movimento `AJUSTE` de chave `migracao-creditos:<lote>`, então não roda duas vezes) e cria versões novas da configuração comercial e da configuração do Kubo; `migrarPerguntasParaCreditos` faz o mesmo em código, com data de corte, para o teste e para quem precisar repetir à mão.
10. **Os 30 créditos incluídos** no Skubo entram na primeira cobrança do mês com a equipe ligada (`garantirCreditosIncluidos`, chave por conta e ciclo), não num cron: loja que não usa a equipe não acumula lote.
11. **Avisos de 80% e 100%** dos créditos do ciclo são notificação no app (uma de cada por ciclo), não e-mail: o resumo diário por e-mail já mostra o saldo.
12. **Premissas do simulador ficam na oferta versionada** (`equipeIa.custos`: taxa do Mercado Pago 4,99%, imposto 6%, infraestrutura R$ 2 por loja, uso típico 40%, custo típico 1 centavo por crédito). Cada versão guarda as premissas com que foi aprovada. O custo medido dos últimos 30 dias aparece ao lado, com "usar o medido".
13. **O plano incluído no Skubo (Degustação) não passa pela regra do prejuízo**: ele não tem preço próprio, o custo sai da mensalidade. O simulador mostra o custo máximo dele contra o preço do Skubo.
14. **Modelo por tarefa**: o admin escolhe o modelo da tarefa principal de cada agente (rascunho da Nina, pedido ao Kubo), e isso muda as chamadas de verdade. Conferência, resumo e explicação ficam no rápido por código. A versão do prompt é do código (avaliada por `npm run avaliar:equipe`), então o admin vê a versão em uso e o resultado por versão, sem editar o texto.
15. **Tentar de novo nunca aprova pela loja.** O Skubo relê o Mercado Livre antes: se a resposta já está lá, só acerta o registro; se o ML recusou o conteúdo (4xx), a proposta volta para Aprovações da loja; se foi falha técnica (sem resposta, 5xx, 429 ou envio preso há 10 minutos), reenvia o texto que a loja já aprovou, pelo mesmo executor e com o mesmo aprovador. Envio que o ML aceitou e a releitura ainda não mostrou não é reenviado.
16. **Teste do admin não toca a loja**: roda o mesmo caminho da Nina com `testeDoAdmin`, sem reservar o orçamento da loja, sem debitar crédito, sem proposta e sem execução. O custo fica em `UsoIa` com agente `teste-admin` e aparece separado na visão geral.
17. **Tetos da plataforma continuam nas variáveis** (`EQUIPE_IA_TETO_DIARIO_CENTAVOS`, `EQUIPE_IA_TETO_MENSAL_CENTAVOS`), mostrados na Prontidão. Mudar exige deploy, de propósito: é a última trava se o resto falhar.
18. **Permissões do app no DevCenter** não são lidas pelo app. A Prontidão mostra a prova indireta (avisos de `questions` e `messages` recebidos nos últimos 7 dias) e o comando da Fase 0.

## Fase 0: provas

### Prova com a conta real: pendente

Ler a produção pede `vercel env pull` (credenciais de produção) e, desde 24/11/2026, o banco da Neon estava recusando conexões por cota. Não puxei variáveis da Vercel nem li a produção nesta sessão (mesma trava do Ciclo 19). O script está pronto e testado contra o Postgres descartável (abre a transação `READ ONLY` e para sem conta do ML). Para rodar na sua máquina:

```
npx vercel env pull .env.producao --environment production
npm run verificar:ciclo21
rm .env.producao
```

Opção `--conta-ml <apelido ou id>` (padrão: a conta cujo apelido contém "leap"). Saída em `docs/diagnosticos/AAAA-MM-ciclo21.md` (fora do git), sem texto de comprador, com `removerSegredosDoTexto` em tudo. O volume de 90 dias usa `modules/equipeIa/diagnostico/volume.ts` (testado).

### O que a documentação confirma (08/12/2026)

A documentação do ML (`developers.mercadolivre.com.br`) recusa leitura automática (HTTP 403), como no Ciclo 19. As confirmações abaixo vieram das páginas oficiais por busca; o que não apareceu fica como pendente.

| Item | Confirmado | Pendente (prova com a conta real) | Efeito no que é construído |
|---|---|---|---|
| 1. Permissões | | quais permissões funcionais o app tem no DevCenter | nenhum na Entrega A: tudo fica atrás de `EQUIPE_IA_ESCRITA=0` |
| 2. Perguntas | `GET /questions/search?seller_id=...&api_version=4`, `POST /answers` com `{ question_id, text }`, texto vazio em pergunta `BANNED`, pergunta sem resposta some depois de 7 meses, corpo em UTF-8 | limite de caracteres da resposta (a documentação não traz; uso 2.000, configurável); edição da resposta (não documentada) | resposta publicada não tem desfazer, como o plano já diz |
| 3. Pós-venda | limite de 350 caracteres do vendedor (`seller_max_message_length`, erro 400 `limit_exceeded`), `GET /messages/packs/{pack}/sellers/{seller}?tag=post_sale&mark_as_read=false`, `action_guide` e `caps_available`, bloqueios com `cause` (`blocked_by_conversation_expired` depois de 18 meses) | ID do agente do ML que intermedia conversas no Brasil | a Nina só responde mensagem cujo remetente é o comprador do pedido (comparado com o `buyer.id` do pedido), então o agente do ML fica de fora sem depender do ID |
| 4. Reclamações | `/post-purchase/v1/claims/search`, `available_actions` com `due_date` e `mandatory`, `expected-resolutions` | `status_history` e `v2/claims/{id}/returns` | Entrega B (Caio) |
| 5. Preço | `price_to_win?version=v2`, `/suggestions/user/{id}/items`, `/suggestions/items/{id}/details`; desde 18/03/2026 o `PUT /items` que muda só `price` em anúncio com automatização recebe 400; automatização em `/pricing-automation/items/{id}/automation` | promoção ativa por item | Entrega B (Duda), que segue travada em Observa |
| 6. Demanda | | visitas, `highlights`, avaliações | Entrega B |
| 7. Mercado Ads | `roas_target` substituiu `acos_target`; a documentação mostra `PUT` de campanha com `status` e `roas_target` | se este app pode escrever (permissão de parceiro) | Entrega B (Téo), travado em Observa |
| 8. Volume da loja | | contagens de 90 dias | o teto por plano usa a tabela da seção 1 até a prova |
| 9. Modelos e preços | ver abaixo | | `modules/ia/precos.ts` |

Preços oficiais da Anthropic em 08/12/2026 (`platform.claude.com/docs/en/about-claude/pricing`), em US$ por milhão de tokens:

| Modelo | Entrada | Escrita de cache 5 min | Escrita de cache 1 h | Leitura de cache | Saída |
|---|---|---|---|---|---|
| `claude-haiku-5-5` (prompt até 100 mil tokens) | 0,10 | 0,125 | 0,20 | 0,01 | 0,50 |
| `claude-haiku-5-5` (prompt acima de 100 mil tokens) | 0,50 | 0,625 | 1,00 | 0,05 | 2,50 |
| `claude-sonnet-5-5` | 2,00 | 2,50 | 4,00 | 0,10 | 10,00 |

O prompt do Haiku conta todos os tokens de entrada, inclusive leitura e escrita de cache, para decidir a faixa. A leitura de cache do Sonnet 5.5 é 0,05 × a entrada (US$ 0,10), não 0,1 ×.

Nenhuma prova refutou algo que muda o que a Entrega A constrói.

## Fase 1: custo medido e teto

- Migração `20261208100000_ciclo21_fase1_custo` (só acrescenta; `migrate diff` vazio depois): `UsoIa.custoMicroCentavos`, `agente`, `trabalhoId`, `origemChave` (`PLATAFORMA` | `CLIENTE`), tabelas `tabelas_precos_ia`, `orcamentos_ia_conta`, `reservas_orcamento_ia`.
- `modules/ia/precos.ts`: tabela de preços versionada (uma linha por versão, nunca editada), com faixa longa por modelo (Haiku acima de 100 mil tokens de prompt, contando cache), cotação e transcrição por minuto. Sem versão no banco, vale a tabela das variáveis `IA_PRECO_*` (versão 0). Modelo sem preço devolve `null`, nunca zero. `somarCustoMicroCentavos` soma a coluna nova e converte o centavo antigo quando ela é nula.
- `registrarUsoIa` grava o custo em micro centavos pela tabela; `custoCentavos` continua preenchido (arredondado) para o que já lê. O consumo da Skubo IA (`obterConsumoDoMes`) e o teto do Kubo (`agente/limites.ts`) passaram a somar em micro centavos; a Equipe IA (`agente` preenchido) fica fora do teto da Skubo IA, porque tem orçamento próprio.
- `modules/equipeIa/orcamento.ts`: reserva antes (`INSERT ... ON CONFLICT` + `SELECT ... FOR UPDATE` na linha do ciclo) e acerto depois, idempotente pela chave. Degraus: até 80% do teto vale o modelo principal, de 80% a 100% só o rápido, em 100% só código; com crédito pago sobrando, folga de 10% no rápido e aviso ao admin uma vez por ciclo. Reserva esquecida há 15 minutos é liberada pelo valor máximo (lado seguro).
- Disjuntor da plataforma: soma do custo da Equipe IA (chave da plataforma) no dia e no mês de São Paulo contra `EQUIPE_IA_TETO_DIARIO_CENTAVOS` (padrão R$ 50) e `EQUIPE_IA_TETO_MENSAL_CENTAVOS` (padrão R$ 500); e-mail `aviso-plataforma` aos admins em 50, 80 e 100% (idempotente por janela e nível). Em 100%, toda reserva com a chave da plataforma é recusada.
- `IA_ORCAMENTO_MENSAL_CENTAVOS` volta a ter padrão 1000 no código, como diz o `CLAUDE.md`.
- Testes: `ia/__tests__/precos.test.ts` (7), `equipeIa/__tests__/orcamento.test.ts` (7), `orcamento.banco.test.ts` (5: mil chamadas de 0,4 centavo somam R$ 4,00; duas reservas ao mesmo tempo não passam juntas do teto; acerto uma vez só; degraus; reserva esquecida), `uso.test.ts` atualizado.
- Bateria: tsc e lint limpos, 1.489 testes passando.

Decisão: a entrada da reserva é estimada por caracteres ÷ 2 (sempre acima da contagem real) no preço mais caro entre entrada e escrita de cache, em vez de chamar `count_tokens` antes de cada resposta. Garante o teto sem uma ida a mais à Anthropic por pergunta.

## Fase 2: trabalho, eventos e políticas

- Migração `20261208110000_ciclo21_fase2_trabalho`: enums `NivelAgente`, `OrigemTrabalhoEquipe`, `StatusTrabalhoEquipe`, `StatusPropostaEquipe` (com `SIMULADA`), valores novos em `RecursoIa` (`EQUIPE_*`) e `NotificationType.EQUIPE_IA`; tabelas `configuracao_plataforma_equipe_ia` (linha única do admin: interruptor, contas liberadas, por agente ligado/nível máximo/modelo/versão do prompt, minutos poupados), `configuracoes_equipe_ia` (por conta), `agentes_loja`, `trabalhos_equipe_ia`, `propostas_equipe_ia`, `eventos_equipe_ia` (id sequencial, que é a sequência que a Sala lê), `aprendizados_loja`, `perguntas_ml`, `conversas_ml`, `reclamacoes_ml` (sem nome, endereço, documento ou telefone; o texto do comprador tem `textoApagarEm` de 90 dias).
- `modules/equipeIa/agentes.ts`: registro dos sete (nome, papel, o que faz, o que nunca faz, cor, permissão de aprovar, minutos por trabalho). `disponivel` liga Kubo e Nina na Entrega A.
- `politica.ts`: ações proibidas da decisão 6 numa lista fixa no código, que nada abre; `decidirCaminho` (Observa só mostra, Sugere espera, Faz com limite executa só dentro do limite, proibida ou não executável vai para a pessoa fora do Skubo); `ofereceFazComLimite` (20 aprovadas, 90% sem mudança); `registrarDecisao` (3 recusas seguidas ou 2 correções de fato em 24 h voltam para Sugere).
- `prontidao.ts`: `prontidaoDosAgentes` e `nivelMaximoPermitido`. As dependências do Ciclo 20 são conferidas no código (campos do Prisma: `VendaCanal.diferencaLiquido`, `VendaCanalItem.unidadesDevolvidas`, `VendaCanal.devolucaoSituacao`, modelo `RecomendacaoAds`; e os módulos `freteEstimado`/`liquido` numa constante que um teste compara com os arquivos de verdade). Hoje nenhuma existe: **Duda e Téo ficam travados em Observa**.
- `fila.ts`: `enfileirar` idempotente pela chave (um evento só), `reservarTrabalhos` com trava consultiva + `FOR UPDATE SKIP LOCKED`, no máximo 3 por conta em andamento, trabalho travado volta quando `travadoAte` passa, nova tentativa com espera crescente (2, 4, 8 min) e falha com aviso na terceira, `processarFila` com orçamento de tempo. Cron `equipe-ia-fila` a cada minuto (`vercel.json`), que não faz nada com `EQUIPE_IA` desligado.
- `eventos.ts`: o custo de um evento vai em `dados.custoTexto`, que `removerCustos` tira para quem não tem `VER_CUSTO`; o texto público nunca leva custo.
- `configuracao.ts`: configuração da plataforma e da loja, ligar/desligar agente, nível limitado pelo máximo do admin, pelo Ciclo 20 e pela regra dos 20, personalização validada com zod, horário de silêncio.
- `acesso.ts`: a equipe só funciona com `EQUIPE_IA=1`, o interruptor do admin ligado, a conta na lista (`EQUIPE_IA_CONTAS_LIBERADAS`, a lista do admin ou "liberar todas"), a assinatura do Skubo ativa e preço cadastrado para o modelo rápido; cada motivo tem o seu texto.
- Papéis: `EQUIPE_IA_VER` (todos; LEITURA só vê), `EQUIPE_IA_APROVAR_ATENDIMENTO` (ADMIN, VENDAS), `EQUIPE_IA_APROVAR_PRECO` (ADMIN), `EQUIPE_IA_APROVAR_COMPRA` (ADMIN, COMPRAS), `EQUIPE_IA_CONFIGURAR` (ADMIN).
- Testes: `politica.test.ts` (10), `acesso.test.ts` (6), `fila.banco.test.ts` (5: chave repetida, dois processadores ao mesmo tempo, limite de 3 por conta, trabalho travado, espera crescente).
- Bateria: tsc e lint limpos, 1.509 testes passando.

Achado: data mandada em SQL cru (`$queryRaw` com `Date`) vai como `timestamptz` e, contra coluna `timestamp`, é convertida no fuso da sessão. No Postgres local (fuso `Brazil/East`) isso deslocou a fila em 3 h. A Equipe IA manda as datas como `timestamp` em UTC (`equipeIa/sql.ts`). `ia/creditos.ts` usa o mesmo padrão antigo; em produção o fuso da sessão costuma ser UTC e a validade é medida em dias, então não mexi, mas fica anotado.

## Fase 3: executor único

- Migração `20261208120000_ciclo21_fase3_executor`: `execucoes_ml` (só acrescenta; corpo sem dado pessoal, resposta resumida sem segredo, chave idempotente `proposta:<id>` única).
- `modules/equipeIa/clienteMl.ts`: leitura e escrita do ML para a equipe. A escrita usa `fetch` direto, sem nova tentativa automática (tempo esgotado vira `TempoEsgotadoMlError`, que o executor trata relendo). O token vem de `MercadoLivreService.getValidToken`, dentro do app. Com `ML_PROVEDOR_FALSO=1` (ignorado se `VERCEL_ENV=production`) usa um ML em memória apoiado nas tabelas `perguntas_ml`/`conversas_ml`, que também simula a resposta que se perde no caminho.
- `modules/equipeIa/executor.ts`, `executar(propostaId)`:
  1. confere proposta, ação fora da lista proibida e executável, acesso da conta (servidor, admin, lista, assinatura, preço), equipe não pausada, agente ligado, nível (Observa nunca executa), permissão de quem aprovou (`permissaoAprovar` do agente) ou, sem aprovação, a política do nível Faz com limite;
  2. relê o ML: pergunta já respondida ou fechada, conversa bloqueada ou cuja última mensagem não é mais do comprador, ou proposta vencida, vira `EXPIRADA` com a explicação;
  3. a conta de margem entra com as ações de preço (Entrega B);
  4. troca o status por atualização condicional (`ABERTA` → `APROVADA`/`AJUSTADA`) e grava `ExecucaoMl` com chave única antes de chamar o ML;
  5. tempo esgotado: relê o ML antes de tentar de novo; se a nossa resposta já está lá, não reenvia;
  6. só diz "feito" depois de reler e achar a resposta (`CONFERIDA`); se o ML ainda não mostra, grava `SEM_CONFERENCIA` e diz isso.
- `EQUIPE_IA_ESCRITA` desligada (padrão): faz tudo menos o envio e grava `SIMULADA`, com o que teria sido enviado.
- `recusarProposta` com motivo, condicional e por conta. Resposta publicada não tem desfazer (`podeDesfazer`); desfazer de preço e texto de anúncio entra com a Entrega B.
- Varredura (`escritaUnicaMl.test.ts`): nenhum arquivo fora de `services/mercadoLivreService.ts` e do cliente da equipe faz `POST`/`PUT`/`PATCH`/`DELETE` na API do ML; no serviço antigo as quatro escritas são só OAuth e envio de estoque; só o executor chama os métodos de escrita do cliente da equipe.
- Testes de banco (`executor.banco.test.ts`, 9): aprovação dupla publica uma vez; tempo esgotado relê e não duplica; proposta velha expira; ação proibida recusada nos três níveis, com e sem aprovação; VENDAS aprova e LEITURA não; Sugere sem aprovação não sai; escrita desligada grava `SIMULADA`; recusa com motivo; outra conta não mexe.
- Bateria: tsc e lint limpos, 1.521 testes passando.

Achado corrigido fora do módulo: `conta/situacao.ts` (`criarAssinaturaDaConta`) quebrava com chave única quando duas requisições abriam ao mesmo tempo a situação de uma conta ainda sem assinatura. Agora relê a linha quando o `upsert` perde a corrida.

## Fase 4: Nina, atendimento

- **Entrada:** `processWebhookEvent` passou a tratar `questions` e `messages` (antes caíam no `default` e eram marcadas como processadas sem fazer nada). Só age se a equipe está disponível para a conta e a Nina está ligada. Pergunta e conversa viram cópia mínima (`perguntas_ml`, `conversas_ml`, sem nome, endereço, documento ou telefone) e trabalho na fila (chave `pergunta:<conta ML>:<id>`, idempotente); depois do aviso a fila roda ali mesmo (orçamento de 20 s). Ligar a Nina enfileira a busca das perguntas sem resposta dos últimos 7 dias; o cron da fila agenda uma conferência a cada 15 minutos por conta (sem evento na Sala, para não encher o feed). Pergunta respondida por fora encerra a proposta aberta.
- **Contexto por código** (`nina/contexto.ts`): título, atributos, descrição, variações, garantia, estoque vendável, frete e prazo de fabricação do anúncio (`GET /items/{id}` e `/description`), as 5 perguntas já respondidas mais parecidas do mesmo anúncio (palavras em comum), regras e aprendizados da loja. Nunca custo, margem, fornecedor ou dado de outro comprador.
- **Caminho** (`nina/rascunho.ts`):
  1. código manda direto para a pessoa: Procon/advogado/processo, saúde ou segurança, pedido de contato ou tentativa de mudar as regras, pedido de desconto, comprador irritado (palavras ou caixa alta), sem rascunho e sem crédito;
  2. regra local sem IA e sem crédito: modelos de texto da loja (`ConfiguracaoEquipeIa.modelosResposta`) e a pergunta de estoque, respondida com o número real;
  3. modelo rápido com saída estruturada `{ classe, resposta, fatosUsados, faltaInformacao, precisaPessoa, motivo }`, texto do comprador só por `embrulharDadosExternos`;
  4. conferência por código (`nina/conferencia.ts`): todo número tem que estar no anúncio, na pergunta ou nas regras; sem link, e-mail, telefone, rede social, convite para comprar por fora, desconto, brinde ou data de entrega; dentro do limite (2.000 na pergunta, 350 no pós-venda); `humanizarTexto`;
  5. conferência por modelo rápido só nas classes de risco (medida, compatibilidade, uso, voltagem);
  6. se a conferência falha, uma reescrita no modelo principal com os problemas apontados; falhou de novo, vai para a pessoa com o rascunho e o que a conferência achou.
- **Crédito e teto:** 1 crédito por resposta que usa IA (devolvido se a IA não chegou a ser usada); sem crédito, a pergunta vai para a fila da pessoa com o aviso. Cada chamada passa pela reserva do orçamento (`equipeIa/chamada.ts`) e grava `UsoIa` com agente, trabalho e custo em micro centavos.
- **Política** (`propostas.ts`): Sugere espera o ok e avisa quem pode aprovar (notificação `EQUIPE_IA`, uma a cada 30 minutos por pessoa, respeitando o horário de silêncio); Faz com limite manda direto ao executor o que passou em tudo. Decisões alimentam a regra dos 20 (oferta por notificação) e o rebaixamento (3 recusas seguidas ou 2 correções de fato em 24 h).
- **Pós-venda:** responde só a mensagem cuja autoria é o comprador do pedido (buscado em `/packs` e `/orders`), com o pedido e as últimas mensagens no contexto, até 350 caracteres; conversa bloqueada não é tocada. A Nina não inicia conversa.
- **Ensinar** (`aprendizados.ts`): regra curta guardada à mostra e editável; instrução que peça contato por fora, venda fora do ML ou troca de avaliação é recusada com a explicação. A tela entra na Fase 6.
- **Retenção:** o cron `ia-limpeza` apaga o texto do comprador depois de 90 dias (perguntas, conversas, reclamações, título e pergunta das propostas) e os eventos com mais de 90 dias.
- **Avaliação:** `npm run avaliar:equipe` com 120 perguntas inventadas sobre 8 anúncios (`equipeIa/avaliacao/casos.ts`), mede classe certa, encaminhamento, violações e números fora do contexto na saída crua do modelo, escaladas e custo; grava `docs/avaliacoes/equipe-AAAA-MM-DD.md`. Não roda no `npm test`. **Pendente:** rodar com a chave real (`ANTHROPIC_API_KEY` e os `IA_PRECO_*` no `.env` local; sem preço, o script usa os preços oficiais de 08/12/2026). Com o provedor falso ele só confere que roda.
- Testes: `nina.test.ts` (15: conferência, classes, injeção, regras locais, parecidas, aprendizado proibido), `nina.banco.test.ts` (9: pergunta comum com crédito e custo, regra local sem crédito, injeção vai para a pessoa, Faz com limite publica sozinha, sem crédito, agente desligado, respondida por fora, isolamento entre contas, regra dos 20 e rebaixamento), `avaliacao.test.ts` (3).
- Bateria: tsc e lint limpos, 1.548 testes passando.

Decisões: a Nina não inicia conversa de pós-venda nesta entrega (o plano só permite com motivo oficial e pessoa aprovando; fica para quando houver a tela própria). O limite de 2.000 caracteres da resposta não está na documentação do ML; fica numa constante (`LIMITE_RESPOSTA_PERGUNTA`) até a prova com a conta real.

## Fase 5: Kubo gerente, ordens e áudio

- Migração `20261208130000_ciclo21_fase5_kubo`: `ordens_equipe_ia` (texto do pedido, origem texto ou áudio, tela, resposta, quantos trabalhos, créditos) e `configuracoes_equipe_ia.resumoPorEmail`.
- `POST /api/equipe-ia/ordem` (SSE, `verifyUserAtivo`, papel `EQUIPE_IA_VER` com edição, 20 pedidos em 10 minutos por pessoa): `kubo/ordem.ts` segue o laço do assistente (streaming, `criarFiltroDeTextoHumano`, até 4 voltas) com as mesmas ferramentas de leitura filtradas por papel (`ferramentasDoPapel`, `executarFerramenta`, custo removido para quem não tem `VER_CUSTO`) e mais quatro ferramentas da equipe (`kubo/ferramentas.ts`): `criar_trabalho`, `pedir_esclarecimento`, `perguntas_em_aberto`, `fila_da_equipe`. O laço próprio existe porque o do assistente grava conversa e debita da Skubo IA; a Equipe tem créditos e teto próprios.
- `criar_trabalho` só cria trabalho na fila (no máximo 4 por pedido, recusa com a equipe pausada ou agente fora da equipe) e a política decide o resto; nada vai ao ML por esse caminho. Tipos da Entrega A: Nina responde as perguntas em aberto, Nina responde uma pergunta específica, Kubo monta o resumo do dia. O pedido do dono vai junto como instrução para a Nina.
- Pedido ambíguo: `pedir_esclarecimento` manda à tela uma pergunta curta com 2 a 4 opções e o laço para. Pedido proibido: o prompt lista a decisão 6 e manda oferecer o caminho.
- Cobrança: 5 créditos por pedido, devolvidos se a IA não chegou a responder; sem crédito, o Kubo avisa sem chamar a IA. Cada volta reserva no teto (tenta o principal e cai para o rápido; sem nenhum, responde só por código).
- Áudio: `POST /api/equipe-ia/transcrever` só com `EQUIPE_IA_AUDIO=1` (senão 404), reaproveita `transcreverAudio` com limite próprio de 120 s e 4 MB (o limite do corpo de uma função na Vercel é 4,5 MB) e grava `AGENTE_TRANSCRICAO` com o agente `kubo` e o custo em micro centavos pela tabela de preços. O áudio não é guardado. O pedido falado gasta o mesmo que o escrito.
- Resumo do dia (`kubo/resumo.ts`): agendado pelo cron da fila às 8h de São Paulo, uma vez por dia por loja ligada. Números por código (respondidas ontem, tempo mediano, o que espera, pedidos e faturamento pelo motor financeiro, a sobra só para quem vê custo), texto curto do modelo rápido sem crédito (cai no texto por código se a IA não responder), uma ação principal (a proposta que vence primeiro). Vai para a Sala (evento `RESUMO`), notificação e, se a loja ligou, e-mail `equipe-resumo`.
- Provedor falso cobre a ordem (cria os trabalhos, recusa reembolso, pede esclarecimento) e o resumo.
- Testes: `kubo.banco.test.ts` (6: ordem por áudio vira dois trabalhos e uma resposta com 5 créditos e custo do Kubo; ordem proibida; ordem ambígua; sem crédito; resumo; resumo sem custo para quem não vê custo). `transcricao.test.ts` atualizado para micro centavos.
- Bateria: tsc e lint limpos, 1.554 testes passando.

## Fase 6: Sala de comando e Aprovações

- Migração `20261208140000_ciclo21_fase6_sala`: `configuracoes_equipe_ia.corLoja` (ambiente "Cor da loja").
- **Rotas** (todas com `verifyUserAtivo` por `usuarioDaEquipe`, papel, zod e limite por pessoa; erros por `respostaErroEquipe`, que passa por `permissaoErrorResponse` e por isso entrou na varredura da trava de assinatura): `GET estado`, `GET eventos?desde=`, `GET acesso` (menu e Kubo), `GET propostas`, `GET propostas/[id]`, `POST propostas/[id]/aprovar` (texto ajustado, "usar sempre assim", "errou um fato"), `POST propostas/[id]/recusar` (motivo obrigatório), `POST propostas/[id]/perguntar` (1 crédito), `POST propostas/aprovar-varios` (só respostas com texto), `PATCH configuracao`, `POST agentes/[agente]`, `POST pausa`, `POST primeira-visita` (aceite dos termos, teste grátis de 60 créditos, liga a Nina em Sugere e roda a fila na hora), `POST demonstracao`, `GET/POST aprendizados`, `PATCH aprendizados/[id]`.
- `modules/equipeIa/sala.ts` monta a tela a partir do banco: estado de cada agente (trabalhando = trabalho `EM_ANDAMENTO` com trava válida; esperando = proposta aberta; erro = falha nas últimas 24 h sem conclusão depois; desligado; em pausa), créditos usados no ciclo (movimentos da Equipe), as três propostas mais urgentes, os últimos eventos, a faixa do dia e os passos da primeira visita. Proposta sem `VER_CUSTO` sai sem custo nem margem, inclusive na memória (`sala.test.ts`).
- **Cena** (`components/equipeIa/cena/`): `projetar` (isométrica, unidade de piso igual à do protótipo), `Caixa`, `Boneco`, `Estacao`, `Cena`, `paleta` (Dia, Noite, Menta e Cor da loja, com contraste conferido por código: a cor da loja é escurecida ou clareada até o letreiro ter 4,5:1). Letreiro com a logo sobre fundo branco e `contain` (`preserveAspectRatio="xMidYMid meet"`), ou a inicial do nome. A logo troca na hora (contexto de layout na mesma aba; nas outras, aviso pelo `localStorage` e leitura nova). Estado sempre com forma além da cor (círculo, losango, anel, traço, triângulo, barras) e legenda; animação só para quem está trabalhando, com `prefers-reduced-motion` desligando tudo. 6,7 KB comprimidos, sem biblioteca 3D nem imagem.
- **Tempo real** (`useSala`): consulta a cada 4 s com atividade nos últimos 2 minutos, 30 s sem atividade, parada com a aba oculta; continua da última sequência; evento que muda a sala recarrega o estado. O cartão que sai do Kubo para a mesa só aparece quando chega um evento de trabalho criado.
- **Tela** (`/equipe-ia`): cabeçalho com o resumo, créditos usados, Personalizar e Pausar; ao lado, primeira visita, Esperando você (aprovar e recusar com motivo em um toque) e Acontecendo agora; clique no agente abre o que ele faz, o nível (Faz com limite travado até a regra dos 20, Observa para quem depende do Ciclo 20), o que nunca faz e o dia; barra de pedido logo abaixo da cena; faixa do dia com respondidas, tempo mediano, decisões e trabalho poupado estimado com a conta em `OrigemDoValor`. Sem acesso, erro e sem crédito têm estado próprio. No celular: primeiros passos e aprovações primeiro, cena compacta, barra logo abaixo dela.
- **Aprovações** (`/equipe-ia/aprovacoes`): lista por prazo, detalhe com a pergunta, a resposta editável e o contador do limite, de onde veio cada fato, o que pode dar errado ("resposta publicada não tem desfazer"), aprovar, aprovar com o meu texto (com "usar sempre assim" e "errou um fato"), recusar com motivo, perguntar ao agente; aprovar várias respostas; `?proposta=` abre direto; aba Decididas.
- **Personalizar:** ambiente, cor da loja, nomes, tom, horário de silêncio, resumo por e-mail, enviar áudio sem conferir e as regras que a Nina segue (ensinar, ligar e desligar).
- **Menu:** seção Equipe IA no menu lateral (e na gaveta do celular) com Sala de comando, Aprovações (com o número que espera) e Planos e conexão, só quando a equipe está disponível para a conta. Submenu no topo das telas da equipe.
- **Um lugar só:** o painel do Kubo ganhou a aba Equipe (pedido por texto ou áudio, com a tela em que a pessoa está), visível só com a equipe disponível. A bolha do Kubo some nas telas da Equipe IA, onde a barra de pedido já está.
- **Áudio:** `Microfone` ganhou limite de tempo e checagem antes de ouvir; na Equipe, 120 s, e na primeira vez que o ditado do navegador vai ouvir aparece o aviso de que o áudio pode ir para o fabricante do navegador.
- Conferido no navegador (dev, provedores falsos, conta do seed): primeira visita completa (ligar a Nina gera o teste de 60 créditos, a busca das perguntas e duas propostas, uma pela regra de estoque e outra pela IA com 1 crédito), painel do agente, Aprovações, 1440 claro e escuro, 390.
- Testes: `cena.test.ts` (10), `sala.test.ts` (3). O vitest passou a transformar JSX (`oxc.jsx.runtime = automatic` em `vitest.config.mts`) para testar componentes com `renderToStaticMarkup`.
- Bateria: tsc e lint limpos, 1.567 testes passando.

Achados: (1) uma regra global de `styles/global.css` tira o clique de todo elemento com classe `absolute`; os rótulos clicáveis da cena ficam dentro de um invólucro posicionado. (2) Na primeira versão a barra de pedido flutuava no celular e empilhava com o aviso "Instale o Skubo" e a barra de baixo, o mesmo problema do relatório de QA de 08/12; o plano pede a barra "embaixo da cena", então ela fica no fluxo da página. (3) O ML falso passou a guardar respostas por conta e pergunta (dois testes em paralelo podiam gerar o mesmo id).

## Fase 7: cobrança, créditos e Planos

- Migração `20261208150000_ciclo21_fase7_creditos`: `StatusAssinaturaEquipe`; `OrigemLoteCreditoIa` ganha `PLANO`; `TipoPagamentoPlataforma` ganha `EQUIPE_IA`; `configuracoes_comerciais.equipeIa` (JSONB); tabelas `assinaturas_equipe_ia` e `pedidos_implantacao`; conversão dos lotes e das configurações (decisão 9).
- **Crédito em vez de pergunta:** 1 pergunta antiga = 5 créditos. Pesos do Skubo IA (`CHAT` e `ANALISE_CONTROLE`) passam a 5, teste do Skubo IA a 25 créditos, bônus de indicação a 25, saldo baixo a 15. "Perguntas" virou "créditos" nas telas de IA, admin, e-mails, automações, manual, FAQ, indicação e Kubo (cerca de 35 arquivos).
- **Oferta** (`ConfiguracaoComercial.equipeIa`, versionada como o resto da configuração comercial): Degustação incluída (30 créditos por mês), Essencial R$ 59 / 500, Profissional R$ 129 / 1.500, Escala R$ 297 / 4.000; gasto por trabalho (resposta 1, explicação 1, ordem ao Kubo 5, resumo 0); teto de custo = créditos × 4,5 centavos; teste de 7 dias com 60 créditos; implantação R$ 497.
- **Assinatura** (`modules/equipeIa/assinatura.ts`): checkout por preapproval do Mercado Pago com `external_reference = equipe-ia:<contaId>:<plano>`; o pagamento aprovado grava `PagamentoPlataforma` (`EQUIPE_IA`) e um lote `PLANO` com chave `equipe-plano:<pagamento>`, válido até o fim do ciclo (aviso repetido não dá crédito de novo); subir de plano vale na hora, com crédito proporcional ao resto do ciclo; descer fica para o próximo ciclo; cancelar mantém a equipe até o fim do período pago; estorno tira o que sobrou do lote.
- **Plano da conta** (`plano.ts`): assinatura vigente, senão teste, senão o plano incluído; o teto e o ciclo saem daqui para o orçamento da Fase 1.
- **Avisos:** `avisarUsoDeCreditos` em 80% e 100% (decisão 11). Sem crédito, a equipe para e as perguntas vão para Aprovações; nada é cobrado a mais.
- **Telas:** `/equipe-ia/planos` (plano atual com o fim do teste ou a renovação, os três planos, quanto cada trabalho gasta, pacotes avulsos e implantação); seção Equipe IA em `/planos` (decisão 6). No celular, as abas da equipe usam rótulos curtos ("Sala", "Aprovações", "Planos") e alvos de 44 px.
- Rotas: `GET planos`, `POST planos/assinar`, `POST planos/cancelar`, `POST implantacao`.
- Testes: `assinatura.banco.test.ts` (6: checkout e pagamento com o MP falso, aviso repetido, subir, descer, estorno, cancelar), `migracaoCreditos.banco.test.ts`; testes antigos de uso, transcrição, compra de créditos, consumo, acesso, indicação e webhook atualizados para os valores novos.
- Conferido no navegador: `/equipe-ia/planos` em 1440 claro e 390 escuro.
- Bateria: tsc e lint limpos, 237 arquivos e 1.574 testes passando.

Achados: (1) o servidor de desenvolvimento guarda o cliente Prisma em memória; depois de uma migração nova é preciso reiniciá-lo, senão `prisma.assinaturaEquipeIa` vem indefinido. (2) No teste grátis a tela mostrava o fim do mês como fim do teste; `PlanoDaConta.testeAte` agora leva a validade do lote do teste.

## Fase 8: admin da Equipe IA

Sem migração nova: tudo usa as tabelas das fases anteriores, a oferta versionada (`ConfiguracaoComercial.equipeIa`, que ganhou `custos` com valor padrão para versões antigas) e `ConfiguracaoPlataformaEquipeIa.agentes`.

- **Menu:** item Equipe IA no `AdminShell` (o menu rola até o item ativo). `/admin/equipe-ia` com 8 abas.
- **Visão geral** (`modules/admin/equipeIa/visaoGeral.ts`): receita (pagamentos `EQUIPE_IA` aprovados), custo de IA (`UsoIa` com agente, fora os testes do admin), taxas e imposto pelas premissas da oferta, sobra, por período (este mês, mês passado, 30 e 90 dias) e por plano; lojas acima de 80% do teto; falhas ao executar (reenviadas e devolvidas); funil (abriu a Sala, ligou, primeira aprovação, sete dias com trabalho, pagou); conversão e cancelamento do Skubo de quem usa a equipe contra quem não usa; interruptor "Desligar em todas as lojas".
- **Agentes** (`agentes.ts`): por agente, lojas ligadas, trabalhos, custo total e médio, aceitos sem mudar, ajustados, recusados e os motivos, mediana até concluir, parte no modelo principal, resultado por versão do prompt; liga e desliga global (o Kubo desligado recusa pedidos), nível máximo (limitado pela trava do Ciclo 20), modelo da tarefa principal; tabela de tarefas com modelo, versão do prompt e créditos; custo medido por tipo de trabalho contra o teto dos créditos cobrados.
- **Planos e gastos** (`PlanosAdmin.tsx` + `modules/equipeIa/simulador.ts`): preço, créditos, contas do ML e ativo de cada plano; teto por crédito, taxa, imposto, infraestrutura, uso típico e custo típico; gasto por trabalho; teste; implantação. A simulação roda na tela a cada tecla (sobra típica, com 100% de uso e no pior caso, em reais e em %) e também para os pacotes avulsos. A regra do pior caso está no próprio esquema da oferta (`ofertaEquipeIaSchema`), então vale para qualquer caminho de gravação: plano pago com pior caso negativo só salva com "aceito prejuízo" e motivo. Salvar cria uma versão nova da configuração comercial com motivo e `auditar()`.
- **Contas** (`contas.ts`): lista com situação, plano, créditos, custo do ciclo contra o teto, agentes e o que espera; ficha com pausar e retomar a equipe da loja (`pausadaPeloAdminEm`), dar créditos (reaproveita `executarAcaoConta`), mudar o teto (`tetoMicroManual`; vazio volta ao do plano), agentes, custo por tipo, trilha de trabalhos e execuções. Pergunta e mensagem do comprador ficam ocultas; "Ver texto" pede motivo e grava `EQUIPE_IA_VER_TEXTO_DO_COMPRADOR` na auditoria.
- **Execuções no ML** (`execucoes.ts` + `executor.tentarDeNovoExecucao`): filtro por situação, tipo e erro; resposta do ML resumida; tentar de novo (decisão 15). A chave de idempotência do executor passou a levar o número da tentativa (`proposta:<id>:<n>`) para permitir o reenvio sem perder a proteção contra aprovação dupla.
- **Testar** (`testar.ts`): conta, anúncio e pergunta; mostra resposta, classe, origem (regra, rápido, reescrita), chamadas com tokens e custo, conferência por código e do agente, fatos usados e o contexto que a Nina leu (sem as perguntas antigas de compradores, só a contagem).
- **Implantações** (`implantacoes.ts`): pedidos com contato, situação, responsável, chamada marcada e a lista do que fazer; o e-mail do pedido aponta para a aba.
- **Prontidão** (`prontidao.ts`): chaves (`EQUIPE_IA`, interruptor, liberação, escrita, provedores falsos, erro se ligados em produção), chave da Anthropic e preço dos modelos em uso, cotação, tetos da plataforma e do Kubo, cron da fila (CRON_SECRET, atrasados, último iniciado), áudio e transcrição, avisos do ML e permissões, dependências do Ciclo 20 e travas dos agentes; editor da tabela de preços (inclui a faixa de prompt longo) e de quem pode usar.
- **Rotas** em `/api/admin/equipe-ia/`: `visao-geral`, `plataforma` (PATCH), `agentes`, `planos` (GET, PUT), `contas`, `contas/[id]` (GET, POST), `contas/[id]/revelar` (POST), `execucoes`, `execucoes/[id]` (POST), `testar` (GET, POST, auditado com o custo), `implantacoes`, `implantacoes/[id]` (PATCH), `prontidao`, `precos` (PUT). Todas com `verifyAdminPlataforma`; toda mudança com `exigirMotivo` e `auditar()`.
- Conferido no navegador (dev, provedores falsos): as 8 abas em 1440 claro, Prontidão em 1440 escuro, todas sem rolagem lateral em 390; teste da Nina rodando; Essencial a R$ 15 fica vermelho (prejuízo de R$ 11,15 no pior caso) e o salvar trava até marcar "aceito prejuízo" com motivo.
- Testes: `simulador.test.ts` (9), `executor.banco.test.ts` (+4: reenvio técnico, recusa devolvida, conciliação, nada a reenviar), `equipeAdmin.banco.test.ts` (7: texto oculto e revelado só na conta certa, pausa trava o executor, teto manual, créditos, teste sem débito nem orçamento nem proposta, visão geral, recusa do prejuízo no servidor), `acesso.test.ts` (+1: todas as rotas novas respondem 403 para quem não é admin). `auditoriaObrigatoria.test.ts` cobre as rotas novas sem mudança.
- Bateria: tsc e lint limpos, 239 arquivos e 1.595 testes passando.

Achados: (1) o painel do admin (`PainelAdmin`) dentro de grade esticava a página no celular por causa da largura mínima das tabelas; ganhou `min-w-0`, o que corrige também outras telas do admin. (2) Custos menores que um centavo eram arredondados para zero na visão geral e na ficha; agora ficam fracionados e a tela mostra até quatro casas.

## Fase 9: testes e fechamento

**Testes que faltavam da lista do plano:**

- Disjuntor no banco (`disjuntor.banco.test.ts`): no teto diário da plataforma toda loja cai para só código, o e-mail dos admins sai uma vez só, chave própria segue.
- Isolamento entre contas em todas as rotas da loja (`api/equipe-ia/__tests__/isolamento.banco.test.ts`): leituras (`estado`, `eventos`, `propostas`, `aprendizados`, `planos`, `acesso`) não trazem nada da outra conta; aprovar, recusar, perguntar, aprovar várias e editar regra com id de outra conta não mudam nada nela; ligar, pausar e configurar mexem só na própria. Achado: aprovar ou recusar proposta de outra conta respondia 200/422 com "RECUSADA" (nada mudava na outra conta, mas a resposta mentia); agora responde 404 (`PropostaNaoEncontradaError`).
- Papel sem custo: VENDAS lê sala, propostas, detalhe e eventos sem custo nem margem (mesmo teste); no Kubo (`kubo.banco.test.ts`), VENDAS não recebe ferramenta de custo e o fluxo SSE não leva dinheiro.
- Agente desligado (`kubo.banco.test.ts`): achado, o Kubo criava trabalho para a Nina desligada (o trabalho só era cancelado depois); agora `criar_trabalho` recusa e o Kubo diz à pessoa onde ligar.
- Já cobertos nas fases anteriores: soma em micro centavos, reserva concorrente, degraus, fila com dois processadores e trabalho travado, aprovação dupla, tempo esgotado com releitura, proposta velha, ação proibida em todos os níveis, injeção na pergunta, migração de créditos rodando duas vezes, webhook repetido, varredura da escrita única e auditoria obrigatória (as rotas novas do admin entraram sozinhas na varredura).

**E2E `e2e/14-equipe-ia.spec.ts`** nas três telas (1440, 1366 e 390), com ML, IA, transcrição e Mercado Pago falsos: primeira visita até a resposta publicada; VENDAS aprova sem ver custo; pedido por áudio com microfone falso vira dois trabalhos e uma resposta; Nina desligada não recebe trabalho; logo trocada em Ajustes chega ao letreiro em outra aba; Essencial pelo Mercado Pago falso soma 500 créditos; loja sem crédito manda para a pessoa o que precisa de IA e a recusa pede motivo; admin no prejuízo trava o salvar; as três telas da equipe e cinco do admin sem rolagem lateral; movimento reduzido sem animação. 30 de 30.

- O seed ganhou, para a loja sem crédito, o teste grátis vencido e os créditos incluídos do mês já usados (senão a primeira chamada os concederia), e limpa assinatura, pedido de implantação e pagamento da Equipe ao refazer.
- O envio da logo depende do Vercel Blob, que não existe no e2e: o teste devolve a URL no envio e na leitura da configuração da outra aba; o resto (aviso entre abas, contexto, letreiro) é o real.
- `playwright.config.ts` liga a Equipe IA no servidor do e2e, com `IA_PROVEDOR_FALSO=1` por padrão e os preços `IA_PRECO_*`. Os specs 07 e 08 foram atualizados para créditos (pacote de 250, bônus de indicação de 25).

**Teste instável de antes do ciclo:** `agente/__tests__/limites.banco.test.ts` (Ciclo 18) apagava, no começo, todos os registros de uso do Kubo do banco de teste para medir o teto da plataforma. Rodando junto com `ajuda.banco.test.ts`, apagava o registro que aquele teste conferia e a bateria falhava ao acaso. Agora ele mede o gasto do mês que já existe e põe o teto acima disso, sem apagar nada dos outros; a bateria passou três vezes seguidas.

**Outros acertos desta fase:** o saldo do assistente avisa em 15 créditos (era 3, da época das perguntas) e o rótulo acessível diz créditos; `LIMIAR_SALDO_BAIXO` e `CREDITOS_POR_PERGUNTA` ficaram num módulo só (`ia/limiares.ts`), usado pelo servidor e pela tela; rótulos de créditos no admin de Créditos de IA.

**Bateria final:** tsc e lint limpos; vitest com `TESTE_BANCO_URL` 241 arquivos e 1.603 testes passando, três vezes seguidas; e2e inteiro no build de produção 96 passando, 0 falhando e 48 pulados de propósito (testes de um viewport só e o áudio do Kubo de configuração, que pede `AGENTE_AUDIO=1`), com `IA_CONTAS_LIBERADAS=e2e@skubo.test` como o spec 07 pede.

**Conferências finais:** `prisma migrate diff` das migrações contra o `schema.prisma` sem diferença; as seis migrações do ciclo só acrescentam, e nenhuma usa valor de enum criado no mesmo arquivo; nenhum comentário nos arquivos do ciclo. Achado: sem `ANTHROPIC_API_KEY`, `npm run avaliar:equipe` deixava toda chamada falhar em silêncio e gravava um relatório com 0 chamadas e cara de resultado. Agora recusa sem a chave (como o `avaliar:agente`) e nunca grava relatório se nenhuma chamada deu certo; com `IA_PROVEDOR_FALSO=1` o roteiro roda inteiro sem gravar. `npm run verificar:ciclo21` sem `.env.producao` diz o comando que falta.

**Documentação:** `CLAUDE.md` (comandos, fonte da verdade da Equipe IA, variáveis, ciclo atual), `env.example`, manual e `/ajuda/manual` (seção Equipe IA), 20 perguntas novas em `docs/ajuda/perguntas-frequentes.md` (a base do Kubo passou de 40 para 60), `docs/GUIA-DE-CONFIGURACAO.md` (seção 8.9, cron `equipe-ia-fila`, checklist).

### Custo por tipo de trabalho

O custo real só sai com `npm run avaliar:equipe` (modelo real, pendente). A estimativa abaixo usa o tamanho medido dos prompts e ferramentas, 3 caracteres por token (conservador para português e o tokenizador novo), os preços oficiais da Fase 0 e dólar a R$ 5,50.

| Trabalho | Créditos | Teto desses créditos | Estimado típico | Pior caso estimado |
|---|---|---|---|---|
| Resposta da Nina (rascunho no Haiku; conferência nas classes de risco) | 1 | 4,5 centavos | 0,2 centavo | 4,0 centavos (reescrita no Sonnet e duas conferências) |
| Pedido ao Kubo (Sonnet, 2 voltas; ferramentas e sistema em cache) | 5 | 22,5 centavos | 5 a 12 centavos | acima de 80% do teto da loja cai para o Haiku: 0,8 centavo |
| Explicação de uma proposta (Haiku) | 1 | 4,5 centavos | 0,06 centavo | 0,1 centavo |
| Resumo do dia (Haiku, números por código) | 0 | 0 | 0,06 centavo por dia por loja | 0,1 centavo |
| Pergunta resolvida pela regra da loja | 0 | 0 | 0 | 0 |

Nenhum plano fica no prejuízo pela estimativa: o pior caso do simulador já supõe todos os créditos no teto (4,5 centavos), e o teto é garantido por código (reserva antes da chamada). O ponto de atenção é o pedido ao Kubo com cache frio, que usa metade do teto dos 5 créditos; se o `avaliar:equipe` e o uso real mostrarem mais, a ação é subir o pedido para 6 créditos ou usar o Haiku como modelo da tarefa (Admin → Equipe IA → Agentes), sem mexer no preço.

### Pendências para a ida ao ar (para você marcar)

- [ ] Prova com a conta real: `npx vercel env pull .env.producao --environment production`, `npm run verificar:ciclo21`, `rm .env.producao`.
- [ ] Permissões do app no DevCenter do ML e tópicos `questions`, `messages`, `claims`, `claims_actions` assinados.
- [ ] Ciclo 20 no ar, ou Duda e Téo travados em Observa (estão, por código).
- [ ] Preços dos modelos conferidos na página oficial e cotação com folga (Admin → Equipe IA → Prontidão).
- [ ] Tetos da plataforma definidos (`EQUIPE_IA_TETO_DIARIO_CENTAVOS`, `EQUIPE_IA_TETO_MENSAL_CENTAVOS`) e limite de gasto no Console da Anthropic.
- [ ] `npm run avaliar:equipe` dentro da meta com o modelo real.
- [ ] Uma semana na sua loja com `EQUIPE_IA_ESCRITA=0`, comparando a resposta da Nina com a sua.
- [ ] Uma semana na sua loja em Sugere, com escrita ligada.
- [ ] 5 a 10 lojas convidadas antes de abrir para todas.
- [ ] Termos e privacidade revisados por advogado.
- [ ] Interruptor geral testado em produção.
- [ ] Plano da Vercel aceita cron a cada minuto (`equipe-ia-fila`).
