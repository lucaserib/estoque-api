# Auditoria do Ciclo 27: data limite e quadro de reposição

Plano em `PROMPT-CICLO-27-DATA-LIMITE.md` (fora do git). O pedido do dono, nas palavras dele: "Tenho 300 produtos em estoque. Vai faltar dia X e demora pra marcar a coleta ou envio caso seja Full. Preciso que o agente leia esse cenário e fale qual dia limite que tenho que enviar o produto pra não ficar sem." E depois: "pode recomendar que marquemos e que tenha um quadro de coisas que estamos fazendo pra ele também organizar".

O ciclo entrega três coisas: a conta da data limite, um quadro que o Beto mantém e o acompanhamento de cada envio até o estoque chegar.

## Antes de começar

- Árvore limpa no `master` (`539aefe`), fora o prompt do Ciclo 26 e a linha do `.gitignore` do prompt do 27.
- O Ciclo 26 (revisão geral) não rodou: `docs/AUDITORIA-CICLO-26.md` não existe. O dono foi avisado de que a data limite depende de vínculo, estoque e venda certos, que é o que o 26 conserta, e escolheu seguir com o 27 agora.
  - Consequência: na loja dele, a data só sai certa para produto com vínculo, estoque e venda certos. Produto sem venda registrada aparece como "sem data limite".
  - As etapas do 26 que mexem no Beto (gatilhos, "0 sugestões") e na Reposição (calcular uma vez por pedido) partem do código deste ciclo.
- O ramo `ciclo-24-oferta` (teste com cartão) continua sem publicar. Ele também tem migração: quem entrar depois precisa juntar o `schema.prisma`.

## Decisões padrão aplicadas

Nenhuma foi mudada pelo dono.

1. Prazos de partida por loja: 2 dias de agenda, 1 de transporte, 3 de recebimento, 2 de folga. Editáveis em Ajustes.
2. Cobertura alvo no Full: 30 dias de venda, no lugar dos 3 de antes. A quantidade sugerida de envio na Reposição mudou por isso.
3. A loja despacha de segunda a sábado. Data de despacho em dia sem despacho recua para o dia de despacho anterior.
4. Dias corridos, sem feriados.
5. Um envio junta vários produtos: o cartão é o envio.
6. O quadro é da loja: o Beto cria, mantém os cartões dele e não mexe em cartão criado por pessoa.

## Decisões tomadas no caminho

- **Kit no Full.** O anúncio "kit com N" é um produto-kit com estoque próprio no Full. A data do envio é do kit, com a venda direta dele pelo Full. O galpão cede em kits o que os componentes deixam montar. Se faltar, a data de compra vai para o componente.
- **Dois anúncios do mesmo estoque do galpão** (unidade e kit com 2, por exemplo): quem precisa despachar antes leva primeiro. A sobra do galpão não é contada duas vezes.
- **Dois anúncios com o mesmo `inventory_id`** (clássico e premium do mesmo produto) dividem o estoque do Full. Antes o estoque era somado duas vezes. Agora conta uma.
- **Venda pelo Full de produto que não tem mais anúncio ativo no Full** conta como venda do galpão.
- **Chegada com data.** Pedido de compra em aberto conta na data prevista. Sem data prevista, conta em hoje mais o prazo do fornecedor. Pedido atrasado conta como chegando hoje, e o Beto continua abrindo a tarefa de cobrar o fornecedor.
- **Reserva do galpão.** Com pedido de compra a caminho, o galpão guarda o que ele vende até essa chegada. Sem pedido, guarda o prazo do fornecedor em dias de venda. Em cima disso, o estoque de segurança do produto.
- **Quando o cartão nasce.** Só com limite em até 7 dias (situação diferente de "em dia") e data firme. Produto em dia ou com data aproximada entra em "também vale incluir" do envio da mesma conta do ML quando o limite cai nos 10 dias seguintes à janela.
- **Data aproximada nunca abre cartão sozinha** nem deixa a situação pior que "esta semana". A tela diz o motivo.
- **Produto com envio já agendado, a caminho ou sendo recebido não ganha outro cartão.** Se a carga chega tarde, o aviso sai no cartão que já existe.
- **Envio cancelado pela pessoa** (botão ou cartão arquivado) silencia os produtos dele por 3 dias. Depois disso, se ainda precisarem ir ao Full, o Beto abre outro cartão.
- **Mover o cartão para Marcado ou A caminho sem a data é recusado pelo servidor** (422, `ENVIO_PRECISA_DATA`). A tela abre o diálogo antes de mover.
- **Modo de envio.** Na coleta, a data agendada é o dia em que o Mercado Livre busca a carga: o estoque fica disponível em agendada + transporte + recebimento. Na entrega própria, é o dia da entrega no centro: disponível em agendada + recebimento. As datas limite não mudam com o modo.
- **Comentário do Beto.** `ComentarioTarefa` ganhou `agenteEquipe`. O comentário do Beto não tem autor pessoa.
- **Prazo vencendo na Sala.** Envio com limite em até 2 dias vira um pedido para a pessoa (`PEDIDO_PARA_PESSOA`, o mesmo tipo que já existia), que aparece em "Esperando você" e leva o Beto ao balcão pela regra que a cena já tinha. Nada em `src/components/equipeIa/cena/` foi tocado. Agendar, despachar ou cancelar o envio fecha o pedido sozinho.
- **Compra.** O cartão "Comprar até dd/mm de Fornecedor" é um por fornecedor. O rascunho de pedido de compra continua saindo como proposta do Beto, igual a antes.
- **Agenda da Equipe.** A lista de tarefas dos agentes passou a esconder tarefa arquivada. Antes, cartão arquivado aparecia como aberto.
- **Compra que vence nesta semana vira sugestão.** Antes a sugestão de compra só nascia no ponto de pedido (venda × prazo do fornecedor + segurança). Com a folga, a data de compra chega uns dias antes disso, e a tela dizia "comprar até amanhã" com a coluna Comprar vazia. Agora, com data de compra firme em até 7 dias, a quantidade sugerida aparece e o produto entra em "atenção". Com isso o rascunho de pedido de compra do Beto sai junto com o cartão de compra.
- **Tabela da Reposição.** Para a coluna "Agir até" caber em 1440 sem a tabela rolar por dentro, "Status" e "Tipo" viraram selos na célula do produto e a coluna "Custo total" saiu: o valor já aparece embaixo de "Comprar", e o aviso "Custo não definido" foi para lá. Abaixo de 1280 de largura a lista vira cartões.
- **"Dias rest." da linha** mostra a ruptura do lado que acaba primeiro (Full ou galpão), não mais a ruptura do estoque total.

## O que mudou, por etapa

### Etapa 1: a conta

- Módulo puro em `src/modules/reposicao/dominio/` (`dias.ts`, `dataLimite.ts`): recebe `agora`, trabalha em dia do calendário de São Paulo, sem banco e sem relógio dentro.
- Venda por dia separada (`vendaDiaFull` e `vendaDiaGalpao`), com a mesma fórmula de antes (70% dos últimos 30 dias, 30% do período anterior).
- Projeção dia a dia por até 120 dias, com as chegadas na data de cada uma.
- `calcularReposicaoConta(contaId, agora)` devolve em cada sugestão `prazo` (a data limite), `vendaDiaFull`, `vendaDiaGalpao`, a conta do ML e os estoques de anúncio.
- Correções de passagem:
  - `dataRupturaPrevista` não usa mais `Date.now()` e respeita a data das chegadas;
  - `coberturaDiasFull` divide o estoque do Full pela venda do Full;
  - `fullReleaseDays` deixou de ser o alvo de cobertura do Full (continua somando no prazo do fornecedor);
  - o número que a tela chamava de "em trânsito" do Full passou a se chamar "em transferência entre armazéns do ML".
- A rota `GET /api/replenishment/suggestions/[produtoId]`, usada pelos dois diálogos de detalhe (Reposição e Produtos), fazia uma conta à parte: alvo de 3 dias no Full, uma chamada ao Mercado Livre por anúncio e renovação do token fora da trava. Foi reescrita para devolver os números de `calcularReposicaoConta`, no mesmo formato de resposta. Não chama mais o Mercado Livre.

### Etapa 2: envio e prazos guardados

- Migração `20261222100000_ciclo27_data_limite`, só aditiva: 3 tipos, 13 colunas em `configuracoes_gerais`, 1 em `mercado_livre_accounts`, 1 em `comentarios_tarefa` e 4 tabelas (`envios_full`, `envios_full_itens`, `envios_full_eventos`, `compras_planejadas`). Nenhum `DROP` nem `RENAME`.
- Prazos por loja em `ConfiguracaoGeral` (`reposicao*`), lidos por `prazosEfetivos`. Tela em Ajustes, seção "Reposição e envios ao Full", com uma frase por campo e o exemplo que muda enquanto se digita.
- `EnvioFull` guarda os prazos usados na conta e o retrato de cada item (`prazosUsados`), para explicar a mudança de data e comparar com o real.

### Etapa 3: o quadro

- Quadro "Reposição e envios" criado pelo Beto na primeira vez que há o que fazer, com Para fazer, Marcado, A caminho e Chegou. É um quadro comum de `src/modules/operacao/`.
- No limite de quadros, ou com o quadro arquivado, os cartões vão para o quadro padrão com a etiqueta "Reposição". O Beto não recria o quadro.
- O significado da coluna sai da posição dela (`papelDaColuna`): a primeira coluna em andamento é Marcado, as outras são A caminho. Por isso funciona também no quadro padrão (Fazendo e Aguardando).
- A tarefa diária "Enviar ao Full: N produtos" foi aposentada. As abertas são arquivadas com um comentário apontando para o quadro.
- Rotina das 7h (`rodarRotinaDeReposicao`, chamada por `processarEstoque`): confere recebimentos, refaz os envios planejados, confere os agendados, sincroniza as compras, ordena "Para fazer" pela data, aposenta a tarefa diária, abre o pedido de prazo vencendo e avisa no sino.

### Etapa 4: acompanhar até chegar

Ver "O que a API do Mercado Livre permitiu", abaixo.

### Etapa 5: aprender os prazos

- Com 3 envios fechados, o Beto usa a mediana dos últimos 5 para "do despacho ao estoque liberado" e para "dias para conseguir agenda".
- O aprendido nunca cai abaixo de 1 dia nem muda mais de 2 dias de uma vez.
- Ajustes mostra o valor aprendido, de quantos envios veio e a trava "usar só o digitado".

### Etapa 6: onde aparece

- Reposição: coluna "Agir até" com data, ação, situação e consequência; filtro por situação; linha do tempo no detalhe.
- Página do envio em `/reposicao/envios/[id]`.
- Sala: bloco "Prazos" no painel do Beto e o prazo de até 2 dias em "Esperando você".
- Sino: "N prazos de reposição vencem até amanhã", uma vez por dia, com link para o quadro.
- Kubo: `sugestao_reposicao` devolve as datas limite, a situação e a frase pronta, e aceita o nome ou SKU do produto.
- Manual (`docs/MANUAL-DO-USUARIO.md` e `/ajuda/manual`) e cinco perguntas novas na ajuda.

## Casos de teste da Etapa 1

Todos com `agora` = 22/12/2026 (terça), em `src/modules/reposicao/__tests__/dataLimite.test.ts`.

| Caso | Entrada | Resultado |
| --- | --- | --- |
| O exemplo do dono | 300 no Full, 12 por dia no Full, prazos padrão, despacho todos os dias | ruptura 16/01/2027, disponível até 14/01, despachar até 10/01, agendar até 08/01. Passa |
| Mesmo caso, sem despacho no domingo | despacho de segunda a sábado | 10/01 é domingo: despachar até 09/01, agendar até 07/01. Passa |
| Full curto, galpão cheio | 40 no Full, 260 no galpão, 12 por dia no Full | ruptura no Full em 25/12, `ATRASADO`, 3 dias sem estoque, 32 unidades perdidas, volta em 28/12. Passa |
| Galpão não cobre | 300 no Full, 0 no galpão | comprar até 31/12, antes do agendar até 07/01. Passa |
| Chegada no meio | 100 no galpão, 10 por dia, pedido de 50 previsto para 28/12 | ruptura passa de 01/01 para 06/01. Passa |
| Pouca venda | 3 unidades em 30 dias | data aproximada, situação "esta semana", com o motivo. Passa |
| Sem venda | zero | sem data limite. Passa |

Além desses: venda fracionada, estoque para mais de 120 dias, múltiplo de caixa, reserva do galpão, envio agendado contando como chegada, kit no Full, dois anúncios do mesmo estoque do galpão, compra atrasada e a linha do tempo. O mesmo exemplo do dono é provado com banco em `reposicaoEQuadro.banco.test.ts` (150 no Full, 12 por dia: agendar até 26/12, 330 unidades).

## Defeitos antigos achados no caminho

- **Detalhes da Reposição derrubava a tela.** O diálogo lia a resposta de `/api/produtos/[id]` no formato errado (`{ success, produto }` tratado como o produto) e quebrava em `produto.estoques.reduce` assim que o produto carregava. Aparecia "Essa tela não carregou". O e2e novo pegou; agora o diálogo lê `data.produto`.
- **Conta à parte no detalhe.** A rota `suggestions/[produtoId]` (ver Etapa 1) chamava o Mercado Livre por anúncio a cada abertura do detalhe e renovava o token sem a trava.
- **Estoque do Full em dobro** quando dois anúncios dividem o mesmo `inventory_id`.
- **Tarefa arquivada na Agenda da Equipe** aparecia como aberta.

## O que a API do Mercado Livre permitiu

- **Documentação.** As páginas de Fulfillment em `developers.mercadolivre.com.br` e `global-selling.mercadolibre.com` respondem 403 a leitura automática. O que deu para confirmar pela busca: a consulta `GET /stock/fulfillment/operations/search` existe, aceita `seller_id`, `inventory_id`, `type`, `date_from` e `date_to`, tem janela máxima de 60 dias e padrão de 15, o tipo de recebimento é `INBOUND_RECEPTION`, existe modo por `scroll` e a operação traz `external_references` com `inbound_id`. O exemplo completo da resposta não pôde ser lido.
- **Diagnóstico com a conta real.** Não rodou. Ele precisa de `.env.producao`, que não existe nesta máquina. O script está pronto: `npm run verificar:ciclo27` (só leitura, só formato e contagens, relatório em `docs/diagnosticos/`, que o git ignora).
- **Caminho que ficou.** Sem o diagnóstico, o fechamento do envio é pelo aumento do estoque no Full depois do despacho: `recebido = estoque de agora + vendido pelo Full desde o despacho − estoque no despacho`, lido do retrato que a sincronização já grava. Não faz nenhuma chamada ao Mercado Livre.
- **Leitor de operações.** Está escrito e testado com o provedor falso (`ClienteMl.listarRecebimentosDoFull`, `lerOperacaoDeRecebimento`), desligado por padrão. Liga com `REPOSICAO_OPERACOES_ML=1`, depois que o diagnóstico confirmar o formato. Ligado, faz uma consulta por conta do ML por dia, desde a última conferida, só quando há envio agendado, a caminho ou sendo recebido.
- **Criar ou agendar o envio pelo sistema.** Não foi feito: para vendedor do Brasil a API só consulta.

## Consultas a mais da rotina diária

Medido no teste com banco (`reposicaoEQuadro.banco.test.ts`), contando só os comandos de leitura e escrita:

| O quê | Consultas ao banco | Chamadas ao Mercado Livre |
| --- | --- | --- |
| `calcularReposicaoConta` | 19 (eram 18: uma a mais, a dos envios a caminho) | 0 |
| Rotina num dia sem novidade, com um envio e uma compra abertos | 29 | 0 |
| Rotina numa loja sem nada para fazer | 14 | 0 |
| Com `REPOSICAO_OPERACOES_ML=1` e envio a caminho | as mesmas, mais 1 gravação por conta do ML | 1 por conta do ML por dia |

- Nenhuma rotina agendada nova em `vercel.json`. Tudo roda dentro da rotina das 7h do Beto e quando a pessoa mexe num cartão.
- O teste falha se a rotina de um dia sem novidade passar de 40 consultas, ou de 18 numa loja sem nada.

## Fica de fora

- Criar o envio ou agendar pelo sistema.
- Calendário de feriados e horário de corte de coleta.
- Sazonalidade e previsão de venda além da média de hoje.
- Prazos diferentes por centro de distribuição.
- Aviso por WhatsApp.
- Produto com anúncio no Full em duas contas do ML: a conta do envio é a do primeiro anúncio.
- Estoque devolvido pelo comprador que volta ao Full entre o despacho e o recebimento conta como recebido pelo caminho do saldo. O leitor de operações resolve isso quando for ligado.

## Prova

| O quê | Resultado |
| --- | --- |
| `npx tsc --noEmit` | sem erro |
| `npm run lint` | sem aviso nem erro |
| `npm test` (com `TESTE_BANCO_URL` num Postgres local descartável) | 325 arquivos, 2.232 testes, 0 falhas |
| `npm run test:e2e` (três tamanhos de tela) | 163 passaram, 0 falharam, 56 pulados |
| `npx next build` | compilou |

- Testes novos: os casos da Etapa 1 (`dataLimite.test.ts`), agrupamento, colunas, recebimento, aprendizado e textos (`quadroEEnvios.test.ts`), e o fluxo com banco (`reposicaoEQuadro.banco.test.ts`): quadro e cartões, rotina duas vezes sem duplicar cartão, comentário nem aviso, sincronia entre cartão e envio nos dois sentidos, data tardia, pergunta do despacho, recebimento pelo saldo e pelas operações, aprendizado, compra e quadro arquivado. O teste do Beto prova o pedido de prazo em "Esperando você" e o Beto no estado de espera.
- E2E novo, `19-data-limite`, nas contas `e2e-prazos-<projeto>@skubo.test`: a Reposição mostra "Agir até" com a data por extenso e a consequência; o detalhe traz a linha do tempo; o quadro existe com o cartão do envio e o da compra; mover para "Marcado" pede a data e desistir deixa o cartão onde estava; data tardia gera o aviso no quadro e na página do envio; remarcar a tempo tira o aviso e "Despachei" leva o cartão para "A caminho"; o exemplo de Ajustes muda enquanto se digita; nenhuma tela nova rola de lado em 375, 768 e 1440.
- Capturas das telas novas, claro e escuro, em 375 e 1440, em `docs/design/ciclo-27/` (30 imagens, fora do git).
- O bloco "Prazos" no painel do Beto foi conferido na Sala de verdade, com o app compilado e a Equipe IA ligada para uma das contas de exemplo: dois prazos (a compra para amanhã, marcada como urgente, e o envio) e o link "Abrir o quadro". Não entrou no e2e porque as contas de exemplo da data limite não têm a Equipe IA liberada na configuração do Playwright.
- Sem prova: a conta com dado da loja real e o diagnóstico das operações do Mercado Livre.

## Ida a produção (24/12/2026)

Com o sim do Lucas.

- **Antes do envio:** produção no ar; nas 4 horas anteriores, as rotinas que usam o banco (`equipe-ia-fila`, `email-fila`, `cobranca-reprocessar`) responderam 200 em todas as rodadas e não houve resposta 5xx. As rotas novas respondiam 404.
- **Prova refeita no dia, na árvore dos commits:** `tsc` e lint limpos; as 93 migrações aplicadas num banco vazio, terminando na `20261222100000_ciclo27_data_limite`; 325 arquivos e 2.232 testes sem falha; build compilado; e2e com 163 passaram, 0 falharam e 56 pulados. O Postgres descartável da máquina de trabalho tinha sido apagado pelo limpador do macOS e foi recriado para essa prova.
- **Commits por caminho:** `47aa2e4` (ignorar os prompts dos Ciclos 26 e 27), `fbe26f0` (o ciclo), `ac21761` (e2e e seed) e `19f56d0` (docs). `git push origin master` sem força, `539aefe..19f56d0`.
- **Deploy:** pronto às 01h43, servindo `www.skuboapp.com`. No log do build, `Applying migration 20261222100000_ciclo27_data_limite` e "All migrations have been successfully applied".
- **Em produção depois do deploy:** `/api/reposicao/prazos`, `/api/reposicao/prazos-abertos` e `/api/reposicao/envios/[id]` passaram de 404 para 401 (existem e pedem login); `/login` e `/planos` respondem 200; `/reposicao` sem sessão vai para o login. Nos 12 minutos seguintes, nenhum erro novo e nenhuma resposta 5xx.
- **Falta provar:** "Agir até" na tela com a sessão do dono (o navegador usado na prova não estava logado na produção, e entrar com a senha ou com o Google do dono não é passo que o agente faça) e a primeira rotina das 7h do Beto com a loja real.
- **Achado fora do ciclo:** já antes deste lançamento, o processamento dos avisos de anúncio do Mercado Livre falhava em produção porque a resposta do Mercado Livre chega em HTML no lugar de JSON (mais de 150 erros em 24 horas, em `/api/mercadolivre/webhook` e na rotina `ml-webhook-retry`). Não foi mexido aqui. Enquanto durar, o retrato do estoque no Full depende da sincronização, e é desse retrato que o Beto tira a chegada do envio.
