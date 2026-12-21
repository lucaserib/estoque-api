# Auditoria do Ciclo 25: Ciclos 23 e 24 em produção

Plano em `PROMPT-CICLO-25-PUBLICAR.md` (fora do git). O prompt descreve a situação de 20/12/2026, 20h45. Até ele chegar, várias coisas já tinham mudado a pedido do dono, e vale o que foi medido em 21/12/2026.

## Situação medida em 21/12/2026

| Item do prompt (20/12, 20h45) | Medido em 21/12 |
| --- | --- |
| Nada publicado, `master` em `7371efe` | `b6db8bd` (rotinas) e `ce126ed` (Ciclos 23 e 24) já estavam em `origin/master` e em produção |
| Banco de produção fora desde 19/12 | Produção passou para um banco Neon Free novo pela Vercel (`skubo-producao`, us-east-1), vazio. O banco antigo (`estoque-api`, Neon Free pela Vercel) continua bloqueado pela cota, com todos os dados |
| Crons a cada 1, 5 e 10 minutos | Já nos minutos 0 e 30 (`b6db8bd`), por escolha do dono |
| Árvore com 227 arquivos | Limpa, fora `PROMPT-CICLO-23-ESCRITORIO-VIVO.md` e `prints/`, deixados de fora de propósito |

O que aconteceu entre 20/12, 20h45 e a chegada do prompt, tudo pedido ou escolhido pelo dono:
- **Login do Google:** `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` de produção passaram para o client da conta Google do domínio. Desenvolvimento e Preview ficaram com o antigo.
- **Banco:** o dono escolheu ficar no plano Free e subir já, com banco vazio. Por isso:
  - foi criado o recurso `skubo-producao` (Neon Free, pela integração da Vercel);
  - a `DATABASE_URL` de produção passou a ser a dele;
  - as 92 migrações rodaram nele, saindo de 0 para 136 tabelas e nenhum dado. Isso contraria a regra "nunca rode migração contra a produção", que só chegou depois: era o banco novo, vazio, e foi o próprio deploy que precisou dele assim;
  - Preview e Desenvolvimento seguem no banco antigo.
- **Rotinas:** a fila da Equipe IA, a de e-mail e a de cobrança passaram para os minutos 0 e 30, e o ciclo de vida para o minuto 0 (`b6db8bd`). Estava na opção que o dono escolheu para caber no Free.
- **Publicação:** os Ciclos 23 e 24 foram num commit só (`ce126ed`), feito com `git add -A` e tirando depois o prompt e `prints/`. As regras "commits separados" e "nunca `git add -A`" chegaram depois. O histórico publicado não foi reescrito.
- **Mercado Livre:** a conexão falhava na tela do ML, e o retorno nunca chegava ao Skubo. Com autorização do dono, `ML_REDIRECT_URI` de produção passou para `https://www.skuboapp.com/configuracoes`. O deploy refez o commit que já estava em produção (`ce126ed`), não um commit antigo, só para a variável valer.

## Etapa 0: banco

- Conexão ao banco de produção atual com `SET TRANSACTION READ ONLY` e `SELECT 1`: responde.
- Na última hora, todas as rotinas devolveram 200, incluindo `/api/cron/equipe-ia-fila`, `/api/cron/email-fila` e `/api/cron/cobranca-reprocessar`, duas vezes por hora.

## Etapa 1: conferência

O conteúdo das auditorias dos Ciclos 23 e 24 está em `ce126ed`. Antes daquele commit:
- `npx tsc --noEmit` ok e `npm run lint` sem avisos;
- `npm test` com 1.859 testes;
- e2e completo com 132 passando e 0 falhando;
- `npx next build` ok;
- capturas conferidas em `docs/design/coerencia-visual/prints/`.

## Etapa 2: pontas do Ciclo 24

- **Rótulos em frase comum:** 178 linhas trocadas em 42 arquivos, em botões e em títulos de cartão, modal, aba e coluna. Exemplos: "Novo pedido", "Criar novo pedido", "Novo fornecedor", "Novo armazém", "Pedidos pendentes", "Registrar nova saída", "Confirmar recebimento", "Estoque local".
  - O levantamento foi por script, depois conferido. Pegou texto entre aspas, texto de JSX em linha própria, texto antes de um contador ("Pedidos pendentes (3)") e texto logo depois de um ícone.
  - Ficaram como estão: nomes próprios (Mercado Livre, Bling, Kubo, Equipe IA, Skubo, SKU, EAN, ID); nomes de tela ("Integrações", "Financeiro", "Aprovações", "Dashboard", "Lista e Calendário"); os regimes "Lucro Real" e "Lucro Presumido"; exemplos de nome ("Minha Loja", "Nubank", "Depósito Central"); e "Centro de Distribuição", que é chave de um mapa em Configurar minha loja.
  - Os rótulos que a API, o Excel e o PDF usam como valor ou chave estão em arquivos `.ts` e não mudaram.
  - Nenhum teste nem e2e citava os textos antigos.
- **e2e `13-sem-rolagem-lateral`:**
  - ganhou um bloco em 768 × 1024 (telas principais, de entrada e do admin), que roda uma vez, dentro do projeto de 1440;
  - Pedidos de compra (`/gestao-pedidos`) entrou na lista de telas principais. Era uma das duas telas que rolavam em 768 e não estava no teste.
- **Defeito antigo achado pelo e2e novo:**
  - em Pedidos de compra, o botão "Criar novo pedido" do estado vazio levava para `/gestao-pedidos/novo`, uma página que não existe (404), desde março de 2025;
  - no desktop, o pré-carregamento desse link nunca terminava, e por isso o teste esperava a rede parar até estourar o tempo. No celular o botão fica abaixo da dobra e não é pré-carregado;
  - para quem começa com o banco vazio, era a primeira coisa que aparecia nessa tela;
  - agora o botão abre o formulário de novo pedido que a própria tela já tinha (`PedidosTable` recebe `aoCriarPedido`), e o e2e `16-pedidos-de-compra` prova isso. Ele falhou antes da correção.
- **Central de controle em 768:**
  - o bloco novo de 768 achou a Central rolando de lado (1.056 px numa tela de 768): cada item virava linha a partir de 640 px, e o grupo de botões, sem encolher, passava de 600 px;
  - agora o item fica empilhado, com os botões quebrando linha como no celular, até 1280 px, e em linha daí para cima, como antes;
  - as capturas do Ciclo 24 não pegaram isso porque não tinham a Central em 768.
- **Prova da Etapa 2:**
  - `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 1.859 testes e `npx next build` ok;
  - e2e `05`, `07`, `08` e `12`: todos passando;
  - `06`, `09`, `13` (com o bloco de 768) e `16`: 26 passaram, 0 falharam.

## Etapa 3: higiene

- `.gitignore` ganhou `prints/` e `PROMPT-CICLO-23-ESCRITORIO-VIVO.md`. Os prompts dos Ciclos 23, 24 e 25 e `docs/design/` já estavam ignorados.

## Etapa 4: por que o banco caiu

### As rotinas

| Rotina | Antes | Agora | Abre o banco em toda execução |
| --- | --- | --- | --- |
| `equipe-ia-fila` | a cada minuto | minutos 0 e 30 | sim (sai cedo só com `EQUIPE_IA` desligada no servidor) |
| `email-fila` | a cada 5 minutos | minutos 0 e 30 | sim (lê campanhas e fila antes de saber se há provedor de e-mail) |
| `cobranca-reprocessar` | a cada 10 minutos | minutos 0 e 30 | sim |
| `ciclo-de-vida` | minuto 15 de cada hora | minuto 0 de cada hora | sim |
| `ia-resumo-semanal` | a cada 10 minutos, 11h e 12h UTC, segunda | igual | sim |
| `bling-refresh`, `bling-sync`, `catalogo-diario`, `ml-webhook-retry`, `cadastro-incompleto`, `financeiro-diario`, `ia-limpeza`, `indicacoes`, `ia-creditos-expiracao`, `reajustes`, `assinaturas-recompensas`, `tarefas-diario`, `cobranca-conciliacao` | uma vez por dia cada | igual | sim |

São 18 rotinas. Fora elas, acordam o banco o uso das telas e os avisos (webhooks) do Mercado Livre e do Bling.

### A conta

O plano Free do Neon dá 100 CU-horas por mês por projeto e desliga o banco depois de 5 minutos sem conexão. No tamanho mínimo, 0,25 CU, 100 CU-horas são 400 horas ligado.

- **Antes:** a fila da Equipe IA rodava a cada minuto, então o banco nunca chegava aos 5 minutos parado. Ficava ligado 24 horas por dia, 6 CU-horas por dia, e a cota acabava por volta do 17º dia do mês. O banco antigo caiu em 19/12.
- **Agora:**
  - as rotinas frequentes acordam o banco duas vezes por hora, por uns 6 minutos cada vez, o que dá umas 4,8 horas por dia;
  - as diárias fora desses minutos somam menos de meia hora;
  - total: cerca de 36 a 40 CU-horas por mês, só de rotina.
- **O que pode estourar a cota:** o uso real. Cada aviso do Mercado Livre ou do Bling e cada acesso às telas acordam o banco por pelo menos 5 minutos. Com uma loja vendendo o dia todo, os avisos do ML podem manter o banco ligado por boa parte do horário comercial, e a soma volta para perto de 100.

### Saídas

| Saída | Custo | Efeito |
| --- | --- | --- |
| Manter o Free com as rotinas espaçadas (já aplicado) | zero | cabe enquanto o uso for baixo; volta a estourar quando a loja tiver movimento o dia todo |
| Fila da Equipe IA e fila de e-mail saírem antes de abrir conexão quando não há o que fazer | zero, uma mudança pequena de código | nenhum enquanto a Equipe IA estiver ligada: ver a correção abaixo |
| Plano pago do Neon (Launch, cobrado na fatura da Vercel) | cerca de US$ 0,11 por CU-hora mais armazenamento; no uso de agora, poucos dólares por mês | acaba o risco de bloqueio, e o custo acompanha o uso |

**Correção (21/12, à tarde):** a saída antecipada das filas foi conferida antes de ser aplicada e não economiza nada hoje. Com `EQUIPE_IA=1` e a loja do dono liberada, a fila da Equipe IA precisa do banco para saber se há rotina vencida, reserva a liberar ou trabalho na fila, e roda nos mesmos minutos 0 e 30 que a fila de e-mail e o reprocessamento de cobrança. O banco acorda de qualquer jeito, e as outras rotinas daquele minuto cabem na mesma janela. Ela só passaria a valer com a Equipe IA desligada para todo mundo. Por isso não foi aplicada.

As diárias também já caem quase todas nos minutos 0 e 30; só `catalogo-diario` (6h45) e `ia-creditos-expiracao` (3h10) acordam o banco à parte, umas duas janelas de 5 minutos por dia, perto de 1,5 CU-hora por mês.

**Recomendação:**
1. Olhar o uso de CU-horas na aba Storage da Vercel na metade de cada mês.
2. Subir para o Launch quando a loja estiver com o Mercado Livre e o Bling ligados e vendendo todo dia. Com as rotinas espaçadas, a conta fica pequena, e é o único jeito de não depender da sorte do mês.

Nada disso foi aplicado: a decisão é do dono.

## Etapas 5 e 6: publicação e prova

**Commits em `master`, em ordem:**
- `b6db8bd` chore: rotinas frequentes nos minutos 0 e 30 (20/12);
- `ce126ed` feat: Sala aberta (Ciclo 23) e coerência visual (Ciclo 24) (20/12);
- `f9049fc` chore: `.gitignore`;
- `923853f` fix: rótulos em frase comum, Central sem rolar de lado em 768 e novo pedido no estado vazio;
- `4fa4abd` docs: este registro e o `CLAUDE.md`.

**Deploy:** o push de `4fa4abd` gerou `dpl_CLRUmExfji3qMyBaAGQaVMwLpVvA`, pronto às 9h15 de 21/12/2026 e servindo www.skuboapp.com.

**Prova em produção:**
1. O deploy ativo é o do commit enviado (a Vercel acha o deploy de produção pelo `githubCommitSha` de `4fa4abd`).
2. `/login` traz "Entrar no Skubo" e não traz "1.284" nem "Controle de estoque multicanal".
3. As páginas respondem assim:
   - `/register`, `/esqueci-senha`, `/planos` e `/termos` respondem 200 com o rodapé legal novo, e as três últimas já vêm com o título novo no HTML do servidor;
   - o título do cadastro é desenhado no navegador, dentro de um `Suspense`;
   - uma rota que não existe, sem sessão, responde 307 para `/login`, como manda o middleware.
4. **Registros depois do deploy:** em 20 minutos, nenhum erro no deploy novo. Na rodada das 9h30, `equipe-ia-fila`, `email-fila` e `cobranca-reprocessar` responderam 200, e `ia-resumo-semanal` também, às 9h20 e às 9h30. Na rodada das 12h30 as três responderam 200 de novo.
5. `EQUIPE_IA` e `EQUIPE_IA_CONTAS_LIBERADAS` existem em produção (conferidos só pelo nome).

## O que ficou para o próximo ciclo

- **`window.confirm`:** ainda está em 21 arquivos. Trocar pelo diálogo do kit muda comportamento, e os e2e de Usuários e do Conector dependem dele.
- **Regra antiga do `global.css`:** `z-index` 10 e `pointer-events` em todo controle e em toda classe `absolute`.
- **Banco antigo:** quando a cota renovar, decidir se os dados dele vêm para o banco novo. Hoje a produção começou vazia.
- **Preview e Desenvolvimento:** ainda usam o banco antigo, o client do Google antigo e o endereço de retorno do ML antigo.
- **Telas sem configuração em produção:** e-mail (Resend), imagens (Blob) e cobrança (Mercado Pago).
