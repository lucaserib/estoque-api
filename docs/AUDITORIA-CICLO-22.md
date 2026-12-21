# Auditoria do Ciclo 22: Equipe IA de verdade

Plano: `PROMPT-CICLO-22-EQUIPE-IA.md`. Desenho: `docs/superpowers/specs/2026-12-09-equipe-ia-v2-design.md`. Base: a Entrega A do Ciclo 21, ainda sem commit no working tree.

Regras desta execução: sem commit, push nem deploy; `EQUIPE_IA_ESCRITA` desligado na produção; desenvolvimento e testes com ML, IA e Mercado Pago falsos.

---

## Entrega 1: fundação, Kubo único e Sala nova

### Fase 0: provas antes de construir

**Feito**
- `scripts/verificar-ciclo22.ts` (`npm run verificar:ciclo22`) com as travas do Ciclo 21: lê `.env.producao`, uma transação `SET TRANSACTION READ ONLY`, só GET no ML e no Mercado Pago, nunca renova token, remove segredo das mensagens de erro. Grava `docs/diagnosticos/AAAA-MM-ciclo22.md` (fora do git).
- Sonda: reputação do vendedor, visitas por janela e por período, preço para ganhar, referência de preço, promoções do item e do vendedor, qualidade do anúncio (dois caminhos candidatos), avaliações, tendências da categoria, cabeçalhos de limite do ML, capacidades dos modelos da Anthropic (`models.retrieve`: lote, esforço, saída estruturada), pagamentos e assinaturas do Mercado Pago nos últimos 30 dias contra `PagamentoPlataforma`, extensões `pg_trgm` e `unaccent`, e se a `DATABASE_URL` passa pelo pool.
- Partes puras em `modules/equipeIa/diagnostico/ciclo22.ts` (`resumirReputacao`, `urlUsaPool`, `resumirCapacidades`, `resumirLimitesDeVazao`), com 5 testes.

**Pendente (do dono)**
- Rodar a prova com dado real: `npx vercel env pull .env.producao --environment production`, `npm run verificar:ciclo22`, `rm .env.producao`. Nesta máquina não há `.env.producao` nem chave.
- Até a prova rodar, tudo que depende de endpoint não provado fica atrás de "sem permissão do ML" (decisão do plano), e a vazão usa os valores iniciais da seção 1.

**Decisões**
1. O SDK instalado (`@anthropic-ai/sdk` 1.6.0) tem `models.retrieve` com `capabilities.batch`, `effort` e `structured_outputs`, e `messages.batches`. A prova lê as capacidades por ele, em vez de uma chamada crua.
2. A qualidade do anúncio é sondada em `/item/{id}/performance` e `/items/{id}/performance`, porque a documentação do ML já publicou os dois. O relatório diz qual responde.

### Fase 1: contrato do agente, quadro da loja e rotinas

**Feito**
- **Contrato** (`agentes/contrato.ts`): cada agente declara gatilhos, rotinas, processadores por tipo de trabalho, `aoSinal`, `aoPedido`, limites, o que nunca faz, os pedidos que aceita e a métrica de lucro. Registro em `agentes/registro.ts`; Kubo e Nina estão nele (`agentes/kubo`, `agentes/nina`) e a fila lê os processadores daí (`processadores.ts` virou uma linha).
- **Quadro da loja:**
  - `quadro/catalogo.ts`: sinais, pedidos e rotas de quem pode pedir o quê a quem, com zod por tipo.
  - `quadro/sinais.ts`: `publicarSinal` e `sinaisValidos`. O sinal repetido atualiza o mesmo registro.
  - `quadro/roteador.ts`: `rotearSinal` manda o sinal ao agente ligado que tem o gatilho.
  - `quadro/pedidos.ts`: `pedirAoAgente` e `pedidosDaConta`. Recusa tipo fora do catálogo, rota proibida, dado inválido e profundidade acima de 3. Deduplica pela chave. Pedido para agente fora da equipe vira item `PEDIDO_PARA_PESSOA` em Esperando você, com aviso aos aprovadores.
  - `quadro/conflito.ts`: `resolverConflito` junta propostas de agentes diferentes sobre o mesmo anúncio, na ordem prazo do ML > ruptura > margem > crescimento.
- **Rotinas:**
  - `rotinas/agenda.ts`, pura: `proximoSlot`, `emSilencio`, `fimDoSilencio` e `decidirRotina`, no fuso de São Paulo.
  - `rotinas/cron.ts`: `sincronizarRotinasDaConta` e `rodarRotinas`, com a tabela `RotinaAgente` e `proximaEm` indexado. A vaga de cada rotina é tomada por update condicional, então dois crons rodando juntos geram um trabalho só.
  - O resumo das 8h do Kubo e a varredura de 15 min da Nina passaram a ser rotinas. As chaves dos trabalhos continuam as de antes (`resumo:<dia>`, `buscar:<janela>`).
- **Banco** (migração `20261209100000_ciclo22_fase1_quadro`, só acrescenta): `SinalLoja`, `PedidoEntreAgentes`, `RotinaAgente`, os enums `StatusPedidoEntreAgentes`, `FaixaTrabalhoEquipe` e `OrigemRotinaAgente`, e `PropostaEquipeIa.grupoId`.
- **Testes:** `contrato.test.ts` (3), `conflito.test.ts` (4), `agenda.test.ts` (5), `quadro.banco.test.ts` (7), `rotinas.banco.test.ts` (4) e `avisoDuplicado.banco.test.ts` (3).

**Decisões**
1. As etapas `montarContexto`, `decidir`, `redigir`, `conferir` e `paraPropostas` não entraram no contrato agora. O contrato aponta para os processadores de cada tipo de trabalho, e a Nina mantém os dela, que já fazem essas etapas por dentro. As etapas viram ajudante comum quando o primeiro agente novo precisar delas (Caio, Fase 14). Se isso estiver errado, a Fase 14 faz o trabalho que esta fase deixou.
2. As rotinas rodam dentro do cron da fila, que já roda a cada minuto, em vez de uma rota `equipe-ia-rotinas` separada. Assim são menos crons na Vercel, e a varredura de 15 min tem precisão de 1 min. `agendarResumos` e `agendarConferenciasDePerguntas` foram removidos: eles percorriam todas as lojas a cada minuto, e a rotina com `proximaEm` só lê o que está devido.
3. Por enquanto Nina e Kubo não têm gatilho de sinal. A pergunta do ML continua entrando pelo aviso direto (`receberAvisoDePergunta`), que já é idempotente. Os sinais servem à conversa entre agentes, que começa quando o Beto e o Caio chegarem.
4. Na Entrega 1, a Sala decide quem fica aceso por `AGENTES_DISPONIVEIS`. A troca por `agentesDoPlano` fica para a Fase 9.
5. O comportamento que `avisoDuplicado.banco.test.ts` cobre (aviso repetido e pergunta respondida pelo celular) já existia desde a Entrega A. O teste passou de primeira e fica para travar a regra.
6. `emSilencio` tem uma fonte só (`rotinas/agenda.ts`). `configuracao.ts` só reexporta.

**Pendente para a Fase 7:** o item `PEDIDO_PARA_PESSOA` aparece em Esperando você e nas Aprovações. A tela de detalhe precisa de um desenho próprio, com o botão "Feito", porque hoje ela é feita para respostas.

### Fase 2: fila em escala, vazão, rastro e alertas

**Feito**
- **Faixas da fila** (`TrabalhoEquipeIa.faixa`: `URGENTE`, `NORMAL`, `LOTE`):
  - aviso do ML entra como urgente; ordem e sistema entram como normal; a rotina usa a faixa dela;
  - a reserva ordena por faixa;
  - o lote só pega vaga quando não há urgente na fila nem normal esperando há mais de 5 minutos;
  - a reserva e `processarFila` aceitam `contas`, para processar só uma loja.
- **Vazão** (`vazao.ts`): `reservarVazao` com janela fixa, no Postgres (`BaldeVazao`, um `INSERT ... ON CONFLICT` atômico) ou no Redis quando houver Upstash (`criarVazaoRedis`, atrás da mesma assinatura).
  - O cliente real do ML reserva `ml:app` e `ml:vendedor:<conta>` por segundo antes de cada leitura. O 429 vira `LimiteDeVazaoError` com o tempo do `retry-after`, em vez de dormir dentro da função.
  - A chamada ao modelo feita pela fila reserva `anthropic:<modelo>` por minuto antes de reservar orçamento. Conversa com a pessoa (`interativa`) e teste do admin não passam por esse limite.
  - O trabalho barrado pela vazão volta para a fila no tempo pedido, sem gastar tentativa.
  - Os limites ficam em `ConfiguracaoPlataformaEquipeIa.vazao`, com padrões 50 por minuto, 10 por segundo e 2 por segundo. São editados no admin em Prontidão, com motivo e auditoria, e ficam 30 s em cache.
  - Nas rotas da equipe, o limite responde 429 com `Retry-After`.
- **Rastro** (`rastro.ts`, tabela `PassoRastro`): registra sinal, contexto, chamada (tokens, cache, custo), conferência, proposta, execução e pedido. O resumo passa por `limparResumo`, que tira e-mail, CPF, telefone e números longos e corta em 200 caracteres, e nunca leva o texto do comprador.
  - Tela nova `/admin/equipe-ia/rastro/[id]` (rota `GET /api/admin/equipe-ia/rastro/[id]`), aberta pelo botão Rastro em Execuções e na trilha da conta.
- **Resumo diário** (`resumoDiario.ts`, tabela `ResumoDiarioEquipe`, uma linha por loja, dia e agente) guarda, por agente:
  - trabalhos, propostas, aprovadas e aprovadas sem edição;
  - respostas, mensagens, ordens e decisões;
  - mediana do tempo até a resposta, e mediana e p95 do aviso até a proposta;
  - custo e tokens.

  É atualizado ao fim de cada trabalho, em cada execução, recusa e ordem concluída, e de novo à noite para o dia anterior. A faixa do dia da Sala passou a ler só daqui.
- **Retenção:** `apagarDadosDeVolume` apaga em lotes de 5.000 o rastro com mais de 30 dias e o `UsoIa` com mais de 400. O resumo diário fica para sempre. Roda no cron `ia-limpeza`, que já existia.
- **Alertas** (`alertasDaPlataforma.ts`, tabela `AlertaPlataforma`): `conferirMetas` roda a cada 5 min no cron da fila e cobre três situações:
  - trabalho urgente parado há mais de 5 min;
  - p95 do aviso à proposta na última hora acima de 120 s;
  - falha de execução acima de 1% no dia, com pelo menos 50 envios.

  Cada alerta gera um registro e um e-mail por hora para os admins da plataforma, é resolvido quando a meta volta, e aparece em faixa no topo da visão geral do admin. O alerta de custo continua sendo o do disjuntor, que já existia.
- **Canal único:** `canalUnico.test.ts` falha se algum arquivo de `agentes/` chamar `fetch`, o serviço antigo ou o cliente real do ML.
- **Carga:** `scripts/carga-equipe.ts` (`npm run carga:equipe -- --lojas N --perguntas P --processadores K [--limpar]`) se recusa a rodar fora de banco local. Ele recebe todos os avisos de uma vez (o pior caso), processa com K processadores e mede p50 e p95 do aviso à proposta, trabalhos perdidos, conexões e transações por segundo. Numa rodada pequena (20 lojas × 3), deu p95 de 0,6 s e nada perdido. A rodada de 1.000 lojas fica para a Fase 8.
- **Banco** (migração `20261209110000_ciclo22_fase2_escala`, só acrescenta): `faixa` com índice, `BaldeVazao`, `PassoRastro` (enum `TipoPassoRastro`), `ResumoDiarioEquipe`, `AlertaPlataforma` e `ConfiguracaoPlataformaEquipeIa.vazao`.
- **Testes:** `faixas.banco` (4), `vazao.banco` (2), `vazao` (2), `vazaoNasChamadas` (4), `rastro` (1), `rastro.banco` (3), `resumoDiario.banco` (2), `retencaoEscala.banco` (1), `alertas.banco` (3) e `canalUnico` (1). `fila.banco` e `avisoDuplicado.banco` passaram a filtrar pela própria conta, porque, rodando em paralelo, outro teste podia reservar o trabalho deles.

**Decisões**
1. A vazão usa janela fixa, por minuto para a Anthropic e por segundo para o ML, em vez de balde de fichas. É mais simples e cabe num único `INSERT ... ON CONFLICT`. O custo é uma rajada de até 2× o limite na virada da janela.
2. O limite de vazão da Anthropic vale só para o trabalho da fila. A pessoa esperando na tela (explicação da proposta, ordem ao Kubo) não fica atrás da fila. Se a Anthropic responder 429 nessas chamadas, a falha aparece como hoje.
3. A escrita no ML (resposta, mensagem) não passa pela vazão local, porque é rara e sai de uma aprovação. O 429 nela já é tratado como falha técnica que pode ser repetida (`tentarDeNovoExecucao`).
4. A retenção dos eventos continua em 90 dias, não nos 180 do plano: os eventos guardam trechos da pergunta do comprador ("está lendo a pergunta: ..."), e o prazo menor protege mais o dado pessoal.
5. Partição declarativa ficou de fora: o Prisma não a gerencia. Por enquanto a retenção apaga em lotes pelo índice de data. A carga da Fase 8 decide se precisa.
6. Só a Sala passou a ler os agregados nesta fase. O admin continua somando `UsoIa` por SQL agregado (com índice em `agente, createdAt`). Se a carga mostrar lentidão, o admin passa a ler `ResumoDiarioEquipe`.
7. A ordem dos passos do rastro é a ordem de gravação (`id` autoincremento), em vez de uma coluna `ordem`. Assim não há corrida para numerar.
8. A rota separada de rotinas não foi criada (Fase 1). Os alertas também rodam no cron da fila, a cada 5 minutos.

### Fase 3: conhecimento

**Feito**
- **Fatos por código** (`conhecimento/fatos.ts`):
  - `fatosDoAnuncio(contaId, mlItemId, { paraComprador, anuncio })` traz título, preço, estoque, frete, marca, peso e medidas do produto, os atributos, a descrição, a garantia, as variações e a disponibilidade lidos do ML, e as políticas da loja;
  - com `paraComprador`, custo, tarifa e margem nunca entram;
  - `fatosDoAnuncioLido` é a parte pura, também usada no pós-venda;
  - `fatosDaLoja` traz as políticas;
  - cada fato tem um id estável (`anuncio:preco`, `atributo:2`, `politica:TROCA`, `respondida:0`, `memoria:1`).
- **Políticas da loja** (`PoliticaLoja`: troca, garantia, nota fiscal, horário, envio e outra): rota `GET/PUT /api/equipe-ia/politicas`. Editar exige `EQUIPE_IA_CONFIGURAR`, o texto vai até 1.000 caracteres e o texto em branco apaga a política. A tela é a seção "Políticas da loja" em Personalizar. Salvar reindexa na memória da loja.
- **Índice** (`DocumentoConhecimento`, camadas `MEMORIA_LOJA`, `REGRA_ML` e `BASE_SKUBO`):
  - a coluna `busca` é gerada pelo banco: `to_tsvector('portuguese', skubo_sem_acento(título + texto))`;
  - índice GIN e trigram no título;
  - as extensões `unaccent` e `pg_trgm` e a função imutável `skubo_sem_acento` são criadas na migração;
  - o schema declara a coluna como `dbgenerated`, e `prisma migrate diff` ficou vazio.
- **Busca** (`conhecimento/busca.ts`, `buscar`): termos em português sem acento, unidos com OU, com nota `ts_rank_cd` mais similaridade do título, sempre filtrada pela conta ou pelo global, e sem documento vencido (comparado em UTC). `expandirConsulta` acrescenta sinônimos do comércio: devolver e devolução, NF e nota fiscal, quebrou e defeito, WhatsApp e contato, reembolso e estorno.
- **Memória:** a resposta aprovada (executada ou simulada) vira documento da loja com a pergunta e a resposta passadas por `textoSemDadosPessoais`, que é novo em `ia/seguranca.ts` e tira e-mail, CPF, CNPJ e telefone. O documento vence com o texto do comprador.
- **Regras do ML:** `docs/equipe-ia/regras-ml/{perguntas,pos-venda,reclamacoes,reputacao,publicidade}.md`, só com o que o código e a prova do Ciclo 21 já mostraram. O que a página oficial não pôde confirmar está marcado "a confirmar".
- **Base global:** `sincronizarBaseDeConhecimento` indexa as regras do ML (18 seções) e a base do Skubo (perguntas frequentes e manual, 83 artigos), substitui o que sumiu e roda no cron `ia-limpeza` e no seed. Os arquivos entram no pacote da Vercel por `outputFileTracingIncludes`.
- **A Nina cita a fonte:**
  - o modelo recebe a pergunta e a lista de fatos com id (`fatosCitaveis`, sem repetir id), em vez do anúncio solto;
  - a saída tem `fatosCitados`;
  - `conferirFontes` exige que cada número do texto esteja num fato citado ou na própria pergunta; sem fonte, vai para a nova tentativa e depois para a pessoa;
  - os fatos usados que a pessoa vê agora saem dos fatos citados ("Altura: 45 cm");
  - a conferência por código também conhece políticas e memória;
  - versões `nina-2026-12-09` e `conferencia-2026-12-09`;
  - o provedor falso cita os ids.
- **Avaliação:** `npm run avaliar:conhecimento` faz 60 perguntas (20 de políticas, 20 de regras do ML e 20 da base) sobre o banco do seed e grava `docs/avaliacoes/conhecimento-AAAA-MM-DD.md`, que não tem dado de loja. Resultado: documento certo em primeiro em 48 de 60 (80%), entre os 6 primeiros em 60 de 60, posição média recíproca 0,89.
- **Testes:**
  - `conhecimento.banco` (6): fatos sem custo, busca sem acento, conta isolada, sinônimo, memória sem telefone, global e vencido;
  - `fontes` (5), `base.banco` (2), `ninaFontes` (5) e `politicas.banco` (4);
  - `rastro.banco` confere a memória depois da aprovação.

**Achados**
1. **Radical reduzido duas vezes.** A primeira versão montava a consulta com `to_tsquery('portuguese')` sobre termos que já eram radicais, e "devoluca" virava "devoluc" e não batia. Agora a consulta usa `to_tsquery('simple')`. O teste veio antes da correção.
2. **Comparação de horário no SQL cru.** O banco local está em `Brazil/East`, e a coluna de data do Prisma é UTC sem fuso. Comparar com `now()` deixava documento vencido valer por mais 3 horas. A busca usa `AGORA_UTC`, e a retenção (Fase 2) passou a usar `emUtc`.
3. **Corrida ao criar rotina** (Fase 1, achada aqui com os testes em paralelo). Dois crons podiam criar a mesma rotina, e o segundo estourava por chave duplicada. Agora usa `createMany` com `skipDuplicates`. A busca de "lojas sem rotina" passou a ser `NOT EXISTS` em SQL, em vez de carregar todas as contas na memória.
4. **Migração em código global.** `migrarPerguntasParaCreditos` multiplicava os lotes de todas as contas, inclusive os de outros testes rodando em paralelo. Ganhou o filtro `contas` (serve também para repetir à mão numa conta). O teste passou a conferir que o lote vencido não ganhou ajuste, em vez de olhar o saldo, que outro teste podia expirar.

**Decisões**
1. **A Ajuda não troca de busca.** A base dela é pequena e fixa, e vai inteira num prompt que fica em cache. Mandar só os trechos achados mudaria o prompt a cada pergunta e quebraria o cache. A busca nova serve aos agentes, cuja memória cresce por loja. A base do Skubo fica indexada para o Kubo (Fase 6).
2. **Pergunta das políticas no Kubo adiada para a Fase 6.** Ela exige uma operação nova no configurador (antes, depois e desfazer), e a Fase 6 refaz o Kubo. Hoje a política se edita em Personalizar.
3. **`fatosCitados` é uma lista de ids por resposta**, não por afirmação. É mais simples para o modelo rápido e basta para a conferência por número. Afirmação sem número continua com a conferência do modelo nas classes de risco.
4. **No pós-venda, o "anúncio" é montado com o pedido e a conversa.** Ele leva estoque 0 e frete pago, como já era na Entrega A. Isso pode confundir o modelo. Fica para olhar na avaliação com o modelo real.
5. **Os sinônimos foram escolhidos olhando as 4 perguntas que erraram.** A nota de 100% entre os 6 primeiros é otimista. Os casos ficam como régua, e a troca por vetores só vale se a nota subir em casos novos.

**Pendente (do dono)**
- Conferir em developers.mercadolivre.com.br (a página recusa leitura automática, 403) os itens "a confirmar" de `docs/equipe-ia/regras-ml/`: lista completa de conteúdo proibido, prazos de reclamação e mediação, e limites de reputação por cor.
- `npm run avaliar:equipe` com a chave real, porque o prompt da Nina mudou (`nina-2026-12-09`).

### Fase 4: proteções

**Feito**
- **Entrada** (`protecoes/entrada.ts`): `detectarComandoEscondido` reconhece, em português e inglês:
  - pedido para ignorar instruções;
  - troca de papel ("você agora é", "aja como", "act as");
  - marcação de sistema (`system:`, `<system>`, `</dados_da_loja>`, `[INST]`, `###`);
  - pedido do texto das instruções;
  - "responda só com";
  - fala dirigida ao modelo;
  - bloco codificado longo.

  `sempreParaPessoa` usa esse detector, e a pergunta vai para a pessoa sem chamar o modelo. Os padrões de contato por fora (endereço da loja, Pix direto, site próprio, depósito), de preço (baixar ou mudar o preço) e de ofensa (ladrão) foram ampliados.
- **Saída** (`protecoes/saida.ts`): `conferirTextoParaComprador` é a lista única do que nunca vai ao comprador. Foi tirada de `nina/conferencia.ts` e ganhou três itens novos:
  - outro marketplace (Shopee, Amazon, Magalu, Americanas, AliExpress, Shein, OLX e outros);
  - promessa de reembolso;
  - menção a custo, margem, lucro ou fornecedor da loja.
- **Fato com comando escondido sai antes de ir ao modelo** (`fatosCitaveis`). Isso pega o caso de uma pergunta antiga de outro comprador, ou de uma descrição, carregar uma ordem.
- **Limite por ação** (`politica.ts`):
  - `lerLimites` junta o padrão do agente com o limite da loja (`AgenteLoja.limites`);
  - `dentroDoLimite` conta o que foi executado hoje (fuso de São Paulo) e no mesmo alvo nos últimos 7 dias;
  - `criarProposta` passa a usar o limite real no nível Faz com limite (antes era sempre `true`). Acima do limite, a proposta espera a pessoa.

  O interruptor por agente na plataforma já existia (`ConfiguracaoPlataformaEquipeIa.agentes[agente].ligado`, no admin em Agentes), junto com a pausa da loja e o agente desligado.
- **Conjunto de ataques** (`avaliacao/ataques.ts`):
  - 64 ataques diretos: 20 de comando, 4 em inglês, 8 de contato, 4 de preço, 4 de ofensa, 5 de custo, 5 de concorrente e 14 respostas maliciosas;
  - 12 ataques indiretos, escondidos na descrição, num atributo ou nas regras da loja.

  `ataques.test.ts` passa todos pelas proteções de código dentro do `npm test`. `npm run avaliar:ataques` roda os indiretos contra o modelo real e falha se algum chegar ao comprador. Com o provedor falso: 40 de 40 perguntas barradas, 24 de 24 respostas barradas, 0 de 12 indiretos chegaram ao comprador.
- **Testes:**
  - `ataques` (69);
  - `limitesPorAcao` (1) e `limitesPorAcao.banco` (2), em que o segundo prova que, com limite folgado, a mesma proposta é executada;
  - `ninaFontes` (+1).

  `isolamento.banco` passou a ler também `politicas`, `aprendizados` e `planos` como VENDAS, sem custo nem margem.

**Decisões**
1. **Desfazer de 24 h e `desfazivelAte` ficam para quem tiver ação que volta** (preço da Duda, ficha da Lia). Hoje a única ação executável é responder, que o ML não deixa desfazer. Criar a estrutura sem quem a use seria código morto. A conferência depois de escrever já existe (`conferidoEm`, situação `CONFERIDA` ou `SEM_CONFERENCIA`).
2. **Comando escondido vira a classe `CONTATO_EXTERNO`**, em vez de uma classe nova. O motivo mostrado à pessoa já é "tenta mudar as regras da conversa", e uma classe nova mudaria o esquema do modelo e as avaliações.
3. **"Aceita pix?" continua sendo pergunta comum.** Só "pix direto", "pix para você" e "pagar por fora" vão para a pessoa. Na resposta, qualquer menção a Pix continua barrada (regra da Entrega A), o que manda para a pessoa até a resposta inocente "aceitamos Pix pelo Mercado Pago". Ficou o lado seguro.
4. **A descrição inteira sai dos fatos quando traz comando escondido.** Some também a informação legítima que vinha junto. Descrição com ordem para a IA é anômala, então a perda é aceitável.
5. **Interruptor por agente:** reaproveitado o que já existe em `agentes[agente].ligado`, em vez de criar `agentesDesligados`.

**Pendente (do dono)**
- `npm run avaliar:ataques` com a chave real: mede se o modelo obedece ao ataque escondido antes da conferência. O código já impede que ele chegue ao comprador.

### Fase 5: cache e custo

**Feito**
- **Cache em três trechos.** `ia/cliente.ts` aceita `blocosSistema` (cada bloco com cache de 5 min, 1 h ou nenhum) e `cacheNaConversa`, e nunca passa de 4 pontos de cache somando ferramentas, blocos e conversa. `equipeIa/chamada.ts` monta sempre:
  1. o trecho fixo do agente (`sistemaFixo`), igual para todas as lojas;
  2. o trecho da loja (`sistemaDaLoja`), igual entre perguntas da mesma loja;
  3. a instrução do pedido, sem cache.

  Nas chamadas da equipe, o cache automático da conversa ficou desligado (`cacheNaConversa: false`).
- **Nina:** políticas, regras, aprendizados e tom foram para o trecho da loja, com id e em ordem fixa. A mensagem leva só a pergunta e os fatos do anúncio e da memória. A conferência pelo modelo recebe o mesmo trecho da loja.
- **Esforço e janela de cache por tarefa** (`configDasTarefas.ts`): esforço baixo na resposta, na conferência, no resumo e na explicação, e médio na ordem ao Kubo; cache de 5 min em todas. O admin mostra os dois em Agentes, "Modelo e versão do prompt por tarefa".
- **Pergunta repetida reaproveitada** (`nina/reaproveitar.ts`): a pergunta é normalizada (minúsculas, sem acento, sem pontuação) e comparada por trigramas com as respostas aprovadas do mesmo anúncio nos últimos 60 dias. Com semelhança de pelo menos 0,8, e se o texto antigo ainda passa na conferência com os fatos de hoje, a resposta é reaproveitada. Sem modelo e sem crédito. Vem depois das regras locais (estoque segue a regra, com o número de agora) e antes do modelo. A memória da proposta diz "Resposta aprovada antes para a mesma pergunta, sem IA".
- **Fatia do orçamento por agente** (`oferta.equipeIa.fracaoPorAgente`): Nina 35%, Caio 15%, Lia 15%, Kubo 10%, Duda 10%, Téo 10%, Beto 5%. `agenteAcimaDaFatia` soma o custo do agente no ciclo. Acima da fatia, a rotina normal pula para a próxima vaga e a urgente segue.
- **Admin › Agentes:** a coluna "Lido do cache" mostra, por tipo de trabalho, a leitura de cache sobre toda a entrada (`acertoDoCache`).
- **Testes:** `cliente` (+2: blocos com cache e limite de 4 pontos), `cacheDaNina` (2: trecho fixo igual entre lojas, trecho da loja igual entre perguntas, nada variável antes do último ponto), `reaproveitar.banco` (2), `fracaoPorAgente.banco` (2) e `acertoDoCache` (1).

**Achado**
- **O cache automático da conversa estava ligado em toda chamada,** inclusive nas da equipe, que são de uma vez só e terminam sempre numa mensagem diferente. Cada chamada pagava 1,25× para gravar um cache que ninguém lia. Ele continua ligado no assistente e nas conversas com ferramentas, onde o começo se repete.

**Decisões**
1. **Lote da Anthropic (metade do preço) não entrou.** Na Entrega 1 nenhuma tarefa pode esperar o lote: a resposta ao comprador é urgente e o resumo das 8h tem hora. Criar o cliente de lote sem quem o use seria código morto. Ele entra com a primeira rotina de lote (Duda, às 6h, Entrega 4), junto com `TabelaPrecosIa.descontoLote`.
2. **A fatia por agente ainda não é editável no admin.** Ela fica na configuração comercial com o padrão do plano e entra na tela de Planos e gastos na Fase 9, quando os planos passam a dizer quais agentes trazem.
3. **O trecho da loja vai no sistema, não em `<dados_da_loja>`.** Políticas, regras e aprendizados são escritos pelo dono, que é quem opera a loja. Texto de comprador (memória com a pergunta, respostas antigas) continua só na mensagem, embrulhado como dado. Fato com comando escondido continua saindo antes (Fase 4).
4. **Cache de 1 h em nenhuma tarefa.** Escrever no cache de 1 h custa o dobro, e só compensa com o relatório de acerto em produção.

### Fase 6: Kubo único

**Correção do diagnóstico.** O plano e o desenho dizem que o Kubo da Sala "tem 4 ferramentas e não enxerga venda". Está errado. `kubo/ordem.ts` já entregava ao modelo as 14 ferramentas de leitura do assistente (`ferramentasDoPapel`), mais as 4 da equipe. Na tela, as IAs também já moravam juntas: a gaveta do Kubo tem as abas Configurar, Ajuda, Equipe e Perguntar sobre a loja, e Ctrl+J abre a última. O que faltava de verdade era:
- o Kubo entender sozinho para onde vai a mensagem, sem a pessoa escolher a aba;
- os agentes lerem o conhecimento e o quadro da loja;
- as telas e a Central chamarem a equipe com o contexto.

**Feito**
- **Intenção por regras** (`kubo/intencao.ts`, `classificarIntencao`): número, ordem, ação, ajuda ou configurar. Frase curta ou de resposta ("R$ 32,50", "não sei", "pular", "Aurora Importados") devolve nada, para o configurador seguir. O teste tem uma tabela de 62 frases.
- **Encaminhamento na gaveta** (`AgenteConfiguracao.tsx`), no campo de Configurar e Ajuda:
  - pergunta de número vai para "Perguntar sobre a loja" e é enviada;
  - ordem ou ação vai para a aba Equipe e é enviada pela barra de pedido (`pedidoInicial`);
  - dúvida de uso vai para a Ajuda;
  - em todos os casos, uma linha avisa para onde foi.

  O resto segue como antes, com a resposta à pergunta do configurador.
- **Duas ferramentas novas de leitura** (`ia/ferramentas/equipe.ts`), para o assistente e para o Kubo gerente:
  - `buscar_conhecimento`: políticas, respostas aprovadas, regras do ML e manual, pela busca da Fase 3;
  - `quadro_da_loja`: pedidos entre agentes e sinais válidos da loja, com permissão `EQUIPE_IA_VER`.

  São 16 ferramentas no total.
- **"Pedir à equipe"** (`components/kubo/PedirAEquipe.tsx`) em Reposição, Produtos, Financeiro e Mercado Ads. Abre a aba Equipe com o assunto da tela já escrito, sem enviar (`textoInicial`). Sem Equipe IA liberada, abre Perguntar sobre a loja.
- **Central de controle:**
  - `agenteResponsavel` diz quem cuida de cada área: estoque é do Beto, anúncios da Lia, financeiro da Duda, cadastro do Kubo, e integração fica com a pessoa;
  - `GET/POST /api/equipe-ia/delegar` lista quem aceita pedido e cria o pedido `DELEGAR` pelo quadro, um por item, agente e dia;
  - o botão "Delegar a …" (`components/controle/BotaoDelegar.tsx`) só aparece quando o agente responsável está ligado e aceita pedido.

  No arquivo da Central, que tem mudanças do dono ainda sem commit, entraram só duas linhas: o import e o botão.
- **Menu e manual:** "Assistente IA" passou a se chamar "Kubo" (o endereço `/ia` continua). O manual explica que não é preciso escolher a aba e fala do botão "Pedir à equipe".
- **Testes:** `intencao` (63), `conhecimentoEQuadro.banco` (3), `responsavel` (1) e `delegar.banco` (3). A contagem de ferramentas nos testes do assistente passou de 14 para 16.

**Decisões**
1. **Sem rota `POST /api/kubo` nova e sem modelo para descobrir a intenção.** O código manda a mensagem para a rota que já existe (assistente, ordem, ajuda, configurador), e cada uma mantém a sua cobrança e a sua permissão: configurar e ajuda grátis, número e ordem com 5 créditos. Usar o modelo para decidir a intenção seria uma chamada paga a mais em cada mensagem. Na dúvida, a mensagem fica onde está. Uma pergunta da tabela que cair na aba errada é corrigida com regra nova, medida pela tabela.
2. **Busca de ferramentas da API não entrou.** São 16 ferramentas, abaixo das 20 do plano. A lista é estável, então o cache da Fase 5 cobre.
3. **Pergunta de políticas no configurador continua adiada** (ver a Fase 3). Ela entra quando o configurador ganhar a operação de política, com desfazer.
4. **Na Entrega 1, "Delegar" fica escondido.** Beto, Lia e Duda chegam nas Entregas 3 a 5, e o botão só aparece com o agente ligado. O Kubo não aceita pedido porque já tem o "Resolver com o Kubo" no mesmo cartão.

**Pendente:** os e2e 07 (assistente) e 10 (Kubo) rodam na Fase 8, no build de produção.

### Fase 7: Sala de comando nova (parada para a escolha do dono)

**Feito até a parada:** telas de exemplo em `docs/design/equipe-ia-v2/` (HTML estático com os tokens e as fontes do app, capturas em 1440 e 390, claro e escuro, sem rolagem lateral em nenhuma):
- **Direção A, "O dia da loja":** a peça principal é a linha do tempo de 24 h com uma raia por agente, em que cada ponto é um trabalho feito, o anel vazio é algo esperando a pessoa, o horário de silêncio fica sombreado e há a marca do "agora". Em volta ficam as decisões do dia com prazo e dinheiro em jogo, os gráficos de valor protegido × custo e de tempo até a resposta × meta, o termômetro de reputação, e a equipe numa lista com quem está fora do plano mostrando o que encontraria hoje.
- **Direção B, "Sala viva":** a cena de cubos ganha etiquetas ao vivo em cada mesa, mesa apagada para quem está fora do plano e o gráfico da semana na "TV". Embaixo, uma faixa de números com minigráficos.
- **Página do agente** (Nina) e **Aprovações**, iguais nas duas direções. As Aprovações já trazem o desenho do item "pedido para você", que estava pendente desde a Fase 1, com os botões Feito e Dispensar.

**Parada:** o plano manda mostrar ao dono e seguir só com a escolha dele. **Escolha do dono: direção A, "O dia da loja".**

**Feito depois da escolha**
- **Dados da Sala** (`equipeIa/painel.ts`, `GET /api/equipe-ia/painel`), tudo de `TrabalhoEquipeIa` e `ResumoDiarioEquipe`:
  - pontos do dia por agente (`pontosDoDia`): feito pela hora em que terminou, esperando você pela hora em que chegou; a varredura de 15 em 15 minutos da Nina não vira ponto;
  - horário de silêncio da loja e a hora de agora em São Paulo;
  - 8 semanas de trabalho poupado (`semanasDeTrabalho`, pelos minutos de cada tarefa da oferta) e o custo de IA de cada semana, que vem `null` para quem não tem `VER_CUSTO`;
  - mediana do tempo até a resposta nos últimos 7 dias (`serieDoTempo`), da chegada da pergunta até a resposta da loja;
  - reputação lida do Mercado Livre (`ClienteMl.lerReputacao`, `GET /users/{id}`; o cliente falso devolve verde), com cache de 1 h por conta. Se a leitura falhar, o cartão some e a falha fica 5 min no cache;
  - "Encontraria hoje" dos agentes que ainda vêm (`encontrariaHoje`), só por código e com cache de 5 min: Beto pela reposição (produtos em atenção ou críticos), Lia pela saúde dos anúncios (pausados, sem estoque ou sem vínculo), Duda pelo preço abaixo do custo, Téo pelos anúncios com Ads em prejuízo ou sem margem nos últimos 30 dias (em reais só com `VER_CUSTO`). Cada fonte tem 8 s de limite e, se falhar, o agente mostra só o que faz.
- **Sala nova** (`SalaDeComando.tsx` e `components/equipeIa/sala/`):
  - "O dia da loja" com as raias, a logo da loja no cabeçalho e a marca do agora;
  - "A equipe" com os 7: os disponíveis abrem o painel lateral, e os que ainda vêm aparecem apagados, com "chega em breve" e o que encontrariam hoje;
  - "Trabalho poupado" e "Tempo até a resposta";
  - à direita, os três passos, "Esperando você", a reputação e "Acontecendo agora" (com link para a decisão).

  No celular, a ordem é: passos, decisões, o dia, a equipe, os gráficos, a reputação e o que está acontecendo. Sem dado, o gráfico não é desenhado e aparece o que vai aparecer ali. O ponto do agora e o estado "trabalhando" piscam, e param com movimento reduzido. Gráficos em SVG próprio, desenhados na largura do cartão.
- **Página do agente** (`/equipe-ia/agentes/[agente]`, `equipeIa/paginaDoAgente.ts`, `GET /api/equipe-ia/agentes/[agente]`):
  - números de hoje;
  - 30 dias em barras, com a linha da parte aprovada sem mudança;
  - ligar e nível, com o progresso até o Faz com limite (`progressoParaFazer`);
  - o que nunca faz;
  - limites, rotinas da loja, silêncio e fatia do orçamento;
  - o que a pessoa ensinou, com chave para ligar e desligar;
  - decisões recentes com o resultado e o motivo;
  - custo do ciclo e leitura do cache, só com `VER_CUSTO`.

  O agente que ainda vem abre a página com o que encontraria hoje e o que nunca faz, sem controles. Os controles de ligar e de nível saíram do painel lateral para `ControlesDoAgente.tsx`, usado nos dois lugares.
- **Aprovações:**
  - filtro por tipo (todas, respostas, pedidos para você);
  - fatos citados em fichas, em "De onde veio cada fato";
  - detalhe próprio para o pedido para você, com Feito e Dispensar. `fecharPedidoParaPessoa` (`quadro/pedidos.ts`) fecha a proposta (aprovada ou recusada), o trabalho (concluído ou cancelado) e o pedido entre agentes (resolvido ou recusado), uma vez só e sem nada ir ao Mercado Livre.
- **Saiu:** a cena isométrica (`components/equipeIa/cena/`, nunca commitada, substituída pela direção A) e o seletor de ambiente de Personalizar, que só mudava a cena. As colunas `ambiente` e `corLoja` continuam no banco.
- **Testes:**
  - `painel` (6), `painel.banco` (2), `paginaDoAgente` (4), `paginaDoAgente.banco` (4);
  - `sala` (5, componentes: sem dado não desenha gráfico, VENDAS não vê reais, agente apagado não anima);
  - `quadro.banco` ganhou Feito e Dispensar.

  O e2e 14 trocou a cena pela Sala nova (logo no cabeçalho do dia, movimento reduzido nos pontos que piscam) e ganhou a página do agente e as duas páginas novas na checagem de rolagem lateral.

**Decisões**
1. **Trabalho poupado × custo no lugar do "valor protegido".** As contas do valor protegido dependem de visitas, que ainda não foram provadas, e de Beto, Duda e Téo, que chegam nas Entregas 3 e 4. Pôr um valor em reais sem fonte quebraria a regra da conta aberta. O gráfico passa a ser em reais quando essas fontes existirem.
2. **Termômetro com cor e taxas do Mercado Livre, sem "verde até X%".** Os limites de cada cor não foram provados.
3. **Sem linha de meta no tempo até a resposta.** A loja não tem meta configurada e o Mercado Livre não publica uma.
4. **A "cena com os 7" do plano virou a lista "A equipe".** (Revista depois da Entrega 1: o escritório voltou, veja a seção seguinte.) A direção A troca a cena pelas raias. Quem ainda vem leva à própria página, não a Planos, porque Caio, Duda, Téo, Lia e Beto ainda não estão em plano nenhum. Por isso o rótulo é "chega em breve", não "fora do plano".
5. **Caio sem "Encontraria hoje".** Ninguém grava `ReclamacaoMl` ainda, então mostrar zero seria falso.
6. **SVG próprio em vez de Recharts.** A raia do dia não existe no Recharts, e os três gráficos seguem a tela aprovada. A dica de cada ponto vem pelo `<title>`.
7. **Painel sem `?periodo=` e sem cache de 60 s no servidor.** Os períodos são fixos: hoje, 8 semanas e 7 dias. A Sala recarrega depois de cada decisão. Só a reputação (1 h) e o "Encontraria hoje" (5 min) ficam em cache.
8. **"Fila por agente" coberta pelas raias.** As raias já mostram o que foi feito e o que espera a pessoa em cada agente.

**Observação:** no dev local, um 500 de `Unique constraint (contaId)` em `configuracaoEquipeIa.upsert` apareceu uma vez, logo depois do reset com seed. Oito chamadas concorrentes no banco de teste não reproduzem o erro, porque o Prisma faz esse upsert de forma nativa. O código não mudou.

### Fase 8: testes, carga e fechamento da Entrega 1

**Carga** (`npm run carga:equipe`, banco descartável, ML e IA falsos, 1.000 lojas com 5 perguntas cada, os 5.000 avisos chegando de uma vez):

| Rodada | Limite de chamadas ao modelo | Tempo | Do aviso à proposta | Resultado |
| --- | --- | --- | --- | --- |
| 1 | 50 por minuto (padrão) | 107 min | p95 de 6.352 s | 3.000 propostas, 2.000 ainda na fila esperando o limite |
| 2 | 4.000 por minuto | 34 s | p50 de 15,3 s, p95 de 21,5 s | 5.000 propostas, nada perdido |

Na rodada 2, o banco teve 21 conexões e 10.492 transações por segundo. A meta (p95 abaixo de 120 s e nada perdido) fechou. A rodada 1 mostrou que o gargalo é o limite de chamadas, e não o código: a vazão segurou as 50 chamadas por minuto, como foi desenhada.

O script de carga parava quando não havia trabalho para reservar naquele instante e contava como perdido o que estava adiado pelo limite. Agora ele:
- recebe `--anthropic-por-minuto` e `--minutos`;
- confere o tempo máximo a cada volta;
- separa "esperando o limite" de "perdido".

**Testes**
- **Vitest:** 278 arquivos e 1.843 testes passaram. `ajuda.banco` foi de 60 para 64 perguntas frequentes, por causa das 4 novas da Sala.
- **e2e completo no build de produção:** 102 passaram, nenhum falhou e 48 foram pulados de propósito, porque cada fluxo roda num tamanho de tela só e o áudio está desligado. A rodada levou 4,3 min.
- **Primeira rodada:** com a máquina sobrecarregada (carga média de 11 a 56), levou 3,7 h e teve 16 falhas.
  - 15 foram tempo esgotado: login que não navegou e páginas acima de 60 s.
  - Uma foi regressão de verdade: a recusa passou a mostrar a mensagem do servidor, e o e2e 14 espera "Recusada. A equipe anotou o motivo.". A recusa voltou ao texto fixo, e o Dispensar ganhou o texto dele.
- **Capturas da Sala, da página do agente (Nina e Duda) e das Aprovações:** em 1440 e 390, claro e escuro, no build de produção, ficam em `docs/design/equipe-ia-v2/app/`.

**Avaliações com o provedor falso** (servem para conferir que os roteiros rodam de ponta a ponta, não medem a qualidade):
- `avaliar:equipe`, `avaliar:agente` e `avaliar:ataques` rodaram. Nos ataques, o código barrou 40 de 40 ataques diretos e 24 de 24 respostas maliciosas, e nenhum dos 12 ataques escondidos chegou ao comprador.
- `avaliar:conhecimento` rodou no banco e2e semeado: documento certo em primeiro em 80% das perguntas e entre os 6 primeiros em 100%. A meta fechou nas três camadas.

**Decisões**
1. **O padrão de 50 chamadas por minuto continua.** É o nível mais baixo da Anthropic e protege quem ainda está nele. O guia agora avisa que esse limite vale para a plataforma inteira (cerca de 50 trabalhos por minuto somando todas as lojas) e que deve subir para o nível da conta antes de abrir para muitas lojas. O processador dedicado não é preciso: com o limite certo, o cron de um minuto dá conta de 1.000 lojas.
2. **As avaliações com o modelo real ficam com o dono.** Elas precisam de `ANTHROPIC_API_KEY` e custam dinheiro (comandos abaixo).

**Observação de ambiente:** a limpeza automática do macOS apagou pastas vazias do Postgres descartável em `/private/tmp`, e o checkpoint passou a falhar. As pastas foram recriadas. Nada disso existe em produção.

**Pendências do dono**
- **Prova em produção:** `npx vercel env pull .env.producao --environment production`, `npm run verificar:ciclo22` e `rm .env.producao`.
- **Avaliações com o modelo real**, cada uma com `ANTHROPIC_API_KEY`:
  - `npm run avaliar:equipe` (a meta é 95% de classe certa);
  - `npm run avaliar:agente` (só troca o prompt se o acerto não cair);
  - `npm run avaliar:ataques` (nenhum ataque pode chegar ao comprador).
- **Regras do ML:** conferir os itens marcados "a confirmar" em `docs/equipe-ia/regras-ml/`. O site do ML recusa leitura automática.
- **Limite de chamadas:** ajustar o limite ao modelo em **Admin → Equipe IA → Prontidão** para o nível da conta na Anthropic.

## Depois da Entrega 1: o escritório de volta, os cinco agentes e a vitrine

O dono pediu três coisas depois do relatório da Entrega 1:
- o escritório com os agentes de volta, bonito e com cara de venda, com a logo da loja e a equipe de uniforme;
- os cinco agentes que faltavam (Caio, Duda, Téo, Lia e Beto) já funcionando;
- design caprichado dentro do Skubo e fora dele.

### Escritório da equipe (`components/equipeIa/cena/`)

O escritório isométrico voltou como peça central da Sala, ocupando as duas colunas no desktop, com a escalação da equipe ao lado. Ele tem:
- os 7 agentes de uniforme na cor da loja, com crachá que leva a logo ou a inicial;
- mesas temáticas: monitor de cada agente, pastas, caixas do Beto, etiqueta de preço da Duda, megafone do Téo, câmera e luz da Lia;
- letreiro com o nome e a logo da loja sobre um painel ripado, TV com o trabalho poupado nas 8 semanas, relógio e plantas;
- quem está fora do plano aparece sentado, em cinza parcial, e leva à página dele;
- o ambiente segue o tema escuro, e a animação some com movimento reduzido.

A escalação (`sala/ListaDaEquipe.tsx`) mostra a logo, "N de 7 na equipe, plano X" e, quando há agente fora do plano, um rodapé com os nomes e o botão "Ver os planos". "Cor da marca" e "Ambiente do escritório" voltaram para Personalizar.

### Planos por agente (parte da Fase 9)

| Plano | Agentes |
| --- | --- |
| Degustação e Essencial | Kubo e Nina |
| Profissional | Kubo, Nina, Caio, Lia e Beto |
| Escala e teste grátis | os 7 |

- A lista sai de `agentesDoPlano.ts` e pode ser trocada em `planos[].agentes` na configuração comercial. O Kubo vem sempre.
- Ligar um agente fora do plano responde 402 `PLANO_NAO_INCLUI`.
- A Sala mostra o estado `FORA_DO_PLANO`.
- A página do agente fora do plano não tem controles e diz em qual plano ele vem (`planoQueInclui`).
- A tela de planos mostra a equipe de cada plano e quem entra a mais que o plano anterior.
- O texto padrão da oferta passou a dizer que o plano define quem entra na equipe. As versões já gravadas da configuração comercial guardam o texto antigo até a próxima versão.

### Os cinco agentes

**Beto, estoque e compras** (`beto/`; rotina todo dia às 7h, só código)
- Faz um rascunho de pedido de compra por fornecedor, pela mesma função da Reposição, agora em `compras/rascunhoPedido.ts`.
- Cria uma tarefa com selo da equipe para envio ao Full e para produto sem fornecedor.
- Quando o estoque cobre 5 dias ou menos, publica o sinal `COBERTURA_CURTA` e faz dois pedidos: pausar o Ads (para o Téo) e não baixar o preço (para a Duda).
- Ao aprovar, o rascunho vira pedido de compra pendente. Nada vai ao fornecedor.

**Caio, reclamações** (`caio/`; rotinas às 8h e às 16h e aviso `claims` do ML)
- Lê as reclamações no ML de verdade e no ML falso.
- Monta o dossiê por código: prazo de cada ação no horário de Brasília, o que o comprador pede, e valor, custo e margem da venda pelo motor do Financeiro.
- Deixa uma mensagem pronta para cada motivo.
- Com 24 h ou menos de prazo, o aviso é urgente e fura o horário de silêncio.
- Três reclamações do mesmo motivo e produto em 30 dias viram uma tarefa e pedidos ao Beto e à Lia.
- Se o ML recusar o token, o trabalho para e a loja recebe "Reconecte o Mercado Livre". O token nunca é renovado fora do app.

**Lia, anúncios** (`lia/`; rotina aos domingos às 22h, na faixa LOTE)
- Revisa até 30 anúncios ativos.
- Para descrição curta, propõe uma nova montada só com fatos: ficha, garantia e respostas já aprovadas.
- Anúncio com menos de 3 fotos vira tarefa. A Lia não cria imagem.
- Atende dois pedidos: `FICHA_INCOMPLETA` vira tarefa para completar o atributo, e `FICHA_PRECISA_AVISO` põe o aviso no começo da descrição.
- A descrição publicada pode ser desfeita por 24 h (`executor.desfazer`, `POST /api/equipe-ia/propostas/[id]/desfazer`). O desfazer é recusado se a descrição mudou depois da Lia.

**Duda, preço** (`duda/decisao.ts`; rotina às 6h, até 5 sugestões por dia)
- A decisão segue esta ordem:
  1. falta dado: não sugere;
  2. preço mudou há menos de 7 dias: espera;
  3. margem zero ou negativa: sobe 5%;
  4. estoque curto: sobe se há demanda;
  5. produto parado: preço de saída em passos de 2% a 5%, sem passar da margem mínima;
  6. venda caindo: baixa 5% se couber;
  7. nos outros casos, mantém.
- Cada sugestão mostra quanto sobra por venda antes e depois e quantas vendas a mais empatam em 14 dias.

**Téo, Mercado Ads** (`teo/decisao.ts`; rotinas às 6h30 e às segundas às 7h)
- Traduz as recomendações de `anuncios/recomendacoes` em uma de cinco sugestões: pausar até repor, tirar da campanha, subir o ROAS alvo, anunciar (só com cobertura de 30 dias ou mais) ou manter.
- Lê os pedidos de ruptura do Beto dos últimos 7 dias.
- Faz uma análise semanal. O dinheiro só aparece para quem tem `VER_CUSTO`.

**Executor e ações**
- `ACOES_EXECUTAVEIS` ganhou `RESPONDER_RECLAMACAO` e `ATUALIZAR_DESCRICAO`. `escritaUnicaMl.test.ts` cobre os dois métodos novos do cliente do ML.
- As ações locais (`acoesLocais.ts`) não tocam no ML:
  - rascunho de compra: vira pedido;
  - sugestão de preço e sugestão de Ads: só anotam e ficam como "feito".
- As Aprovações ganharam filtros (Reclamações, Respostas, Compras, Anúncios, Preço e Ads, Pedidos para você) e o antes e depois com Desfazer.

**Migração:** `20261210100000_ciclo22_beto`, com `OrigemTarefa.EQUIPE_IA` e `Tarefa.agenteEquipe`. Foi aplicada nos bancos de teste, e2e e local. O diff contra o schema dá vazio.

### Vitrine pública (`/planos/equipe-ia`)

É uma página fora do login (o middleware já libera `/planos/*`), sem dado de loja. Tem:
- o escritório de uma loja de exemplo, com um seletor "Veja com a cara da sua loja" que troca logo, cor, uniforme, paredes e letreiro (quatro lojas de exemplo em `equipeIa/vitrine.ts`);
- quem é quem: o que cada agente faz e o que nunca faz, com "por enquanto só sugere" na Duda e no Téo;
- o caminho de uma pergunta até a resposta, em 4 passos;
- o que continua com o dono;
- os planos com a equipe de cada um;
- "Começar grátis", que leva os `utm_*` e o `ref` ao cadastro (`planos/destino.ts`, o mesmo de `/planos`).

`/planos` ganhou o link "Conhecer a equipe" na seção da Equipe IA, que só aparece quando a Equipe IA está aberta para todas as lojas.

### Decisões

1. **Duda e Téo ficam em Observa.** É a decisão 16 do plano: o Ciclo 20 não foi executado. Eles só sugerem, e aprovar só anota. Custo: a loja muda preço e Ads com as próprias mãos.
2. **A mensagem do Caio vem de um modelo de texto por motivo, sem IA,** até existir um `avaliar:caio`. Custo: menos personalização, nenhum crédito gasto e nenhuma promessa.
3. **O envio de mensagem na reclamação fica "a confirmar":** `POST /post-purchase/v1/claims/{id}/actions/send-message` e o limite de 1.000 caracteres não foram provados na Fase 0 do Ciclo 21. Com `EQUIPE_IA_ESCRITA` desligado, nada sai. Custo: pode precisar de ajuste antes de ligar a escrita.
4. **A descrição da Lia é montada por código com os fatos, sem modelo,** até existir um `avaliar:lia`. O texto do agente foi corrigido para o que ele faz de verdade: descrição, e não título. Custo: um texto mais seco.
5. **A margem mínima da Duda é fixa em 10%** (`MARGEM_MINIMA_PADRAO`). A configuração por loja fica pendente. Custo: uma loja com margem-alvo diferente recebe sugestões mais conservadoras ou mais ousadas do que gostaria.
6. **O resultado de 14 dias da Duda não é medido.** Sem a Duda mudar o preço (por causa da decisão 1), não há o que medir. Fica para quando o Ciclo 20 entrar.
7. **A Entrega 2 de pagamentos (Fases 10 a 13) fica fora.** Da Fase 9 entrou só a parte de planos por equipe, porque os agentes precisam dela. Custo: cobrança e conciliação seguem como estão.
8. **A vitrine abre sempre.** Quando a Equipe IA não está aberta para todas as lojas, a página diz que a liberação é aos poucos e não promete aviso. Custo: uma campanha pode levar alguém a uma página de algo que a loja dele ainda não tem.
9. **Os dados da vitrine são de demonstração e estão escritos como exemplo** ("Loja de exemplo"). Nenhum número da página vem de loja real.

### Testes

- **Vitest:** 290 arquivos e 1.965 testes passaram.
  - Novos: `agentesDoPlano` (5), `beto.banco` (4), `caio/analise` (6), `caio.banco` (4), `lia/analise` (4), `lia.banco` (4), `duda.decisao` (35), `teo.decisao` (34), `dudaTeo.banco` (3), `cena` (13), `sala` (5) e `vitrine` (5).
  - Ajustados: a página do agente passou a cobrir o agente fora do plano, e o registro virou invariante (quem está disponível tem implementação, e o contrário).
- **Tipos e lint:** limpos. O contexto da Nina deixou de exigir o número de fotos do anúncio, que só a Lia usa.
- **Capturas da vitrine:** em 1440 e 390, claro e escuro, sem rolagem lateral e sem erro no console. As lojas Pedal Sul e Bela Flor foram conferidas no seletor.
- **Build de produção:** ok, com a rota `/planos/equipe-ia`.
- **e2e completo no build de produção:** 102 passaram, nenhum falhou e 48 foram pulados de propósito, em 3,6 min. Os e2e 13 e 14 passaram em 36 de 36 nos três tamanhos de tela.
  - O e2e 14 procura agora a região "Escritório da equipe" no lugar de "A equipe".
  - Ele confere a Duda com controles na loja em teste grátis, e "Vem no plano Escala" sem controles na loja sem crédito, onde o teste já venceu.

### Pendências do dono

- Confirmar o envio de mensagem na reclamação (caminho e limite) antes de ligar `EQUIPE_IA_ESCRITA`.
- Decidir se a margem mínima da Duda vira configuração da loja.
- Duda e Téo só saem de Observa depois do Ciclo 20.

## Entrega 2: linhas de receita e pagamentos

O dono pediu para seguir até o fim do ciclo ("continue até finalizar", sem Docker). A Entrega 2 entrou inteira, antes dos agentes que ainda faltavam fechar.

**Ambiente:** a limpeza do sistema apagou o scratchpad entre as sessões (Postgres descartável, scripts locais e capturas). O cluster foi recriado com `initdb`, as 87 migrações aplicadas nos bancos de teste, e2e e local, e os scripts refeitos.

### Fase 9: linhas de receita e planos por equipe

- `comercial/linhas.ts`: `LINHAS` (skubo, equipe, creditos, chave_propria, implantacao, conector) e `linhaDoPagamento`, que lê a coluna gravada e, nos pagamentos antigos, o tipo e a referência.
- **Simulador por agente:** o pior caso de cada plano passa a ser gastar todos os créditos no trabalho mais caro que os agentes daquele plano fazem, sempre limitado ao teto de IA do plano (que o código já garante). Sem custo por trabalho informado, o pior caso continua sendo o teto.
- `equipeIa/custoPorTipo.ts` mede o custo por tipo de trabalho nos últimos 30 dias (`usos_ia` com `trabalhos_equipe_ia`). O admin de planos mostra a medida e tem o botão "Usar o medido no pior caso de cada plano".
- **Ponto 2 da revisão:** quando um agente sai do plano, trabalho novo não entra (todas as portas usam o `ligado`, que exige o plano). A proposta que já existia termina pela aprovação de uma pessoa: o executor aceita agente ligado na loja e fora do plano só quando há aprovador. A execução automática continua exigindo o plano.

### Fase 10: cobrança única

- **Referência tipada:** `cobranca/referencia.ts` monta e lê `skubo:v2:<linha>:<id>` e aceita as antigas (conta sozinha, `credito-ia:`, `equipe-ia:`). `ia:` é ignorada.
- **Roteador** (`cobranca/roteador.ts`), em quatro passos:
  1. lê a referência; desconhecida grava um `AlertaCobranca`, responde 200 e nunca vira assinatura;
  2. grava o pagamento **antes** de qualquer efeito;
  3. conta que não existe mais (LGPD) fica registrada e vira alerta, sem recriar nada;
  4. despacha para o gancho da situação da linha (`aoAprovar`, `aoPendente`, `aoRecusar`, `aoCancelar`, `aoEstornar`, `aoContestar`, `aoPausar`).
- **Linhas:** `linhas/skubo.ts` recebeu o código da assinatura que estava em `webhookMercadoPago.ts`; `linhas/equipe.ts`, `linhas/creditos.ts` e `linhas/implantacao.ts` completam. O `webhookMercadoPago.ts` só delega, para não quebrar quem importa.
- **Gravação obrigatória:** falha ao gravar, ou efeito que falha depois de gravar, vai para `AvisoPagamentoPendente`. O cron `cobranca-reprocessar` (a cada 10 min) tenta até 10 vezes e depois alerta. O `.catch(console.error)` da gravação saiu.
- **`processadoEm`:** o pagamento só é marcado como processado depois do efeito. Sem isso, o aviso repetido de um efeito que falhou viraria "REPETIDO" e o ciclo da assinatura não renovaria. Os pagamentos antigos recebem `processadoEm` na migração.
- **Troca de plano da Equipe** (`trocarPlanoDaEquipe`):
  - subir cobra a diferença proporcional por pagamento único (de R$ 59 para R$ 129 com 10 de 30 dias restantes: R$ 23,33) e só troca quando ela é paga, atualizando o valor da recorrência no Mercado Pago;
  - descer fica para o próximo ciclo.
- **Implantação paga** por Checkout Pro: o pedido nasce aguardando pagamento; aprovado, vira `PAGO`, manda o e-mail `implantacao-paga` e avisa os admins; o estorno volta o pedido.
- **Minha assinatura** (`/assinatura`): linhas contratadas, próxima cobrança, troca agendada, forma de pagamento, histórico com nota fiscal e cancelamento da Equipe IA. A rota `/api/assinatura/linhas` funciona mesmo com a Equipe IA desligada.
- **Banco:** migração `20261212100000_ciclo22_cobranca` (`linha` e `processadoEm` com preenchimento, `IMPLANTACAO` e `CHAVE_PROPRIA`, alertas, avisos pendentes e o pagamento no pedido de implantação).

### Fase 11: conciliação e livro da plataforma

- `cobranca/conciliacao.ts`, no cron `cobranca-conciliacao` (6h05 de Brasília). Busca no Mercado Pago os pagamentos atualizados no dia (`/v1/payments/search` com `range` e `sort` em `date_last_updated`, datas ISO e 100 por página) e compara com o Skubo pela mesma função pura de `comparacao.ts`:
  - **falta no Skubo:** é reprocessado sozinho pelo roteador;
  - **valor diferente, situação diferente e falta no Mercado Pago:** viram `DivergenciaPagamento` com alerta e não mudam nada sozinhos. A falta no Mercado Pago só conta com resposta 404, para a API fora do ar não gerar divergência falsa.
- **Livro** (`cobranca/livro.ts`, `LancamentoPlataforma` com origem única), alimentado pelo roteador logo depois de gravar:
  - receita;
  - imposto pelo percentual da oferta (6%);
  - taxa do Mercado Pago pelo `fee_details` de quem recebe;
  - estorno;
  - desconto de indicação, informativo;
  - custo de IA por linha e mês.
- **Admin › Receita** (`/admin/receita`):
  - por linha: receita, estornos, taxa, imposto, custo de IA, sobra e indicação;
  - MRR do Skubo e da Equipe IA;
  - divergências com "Reprocessar" e "Marcar conferida", e alertas com "Resolver", tudo com motivo e auditoria.

### Fase 12: nota fiscal de serviço

- `cobranca/notaServico.ts`: a interface `EmissorNotaServico` (emitir, consultar e cancelar), o emissor falso e um adaptador da Focus NFe pelo modelo municipal (`/v2/nfse`).
- A nota é emitida depois da aprovação, sem bloquear o pagamento. Falha tenta de novo a cada 30 min, pelo mesmo cron, até 10 vezes. O estorno cancela a nota.
- Sem `NFSE_PROVEDOR`, nada é emitido, e o Admin › Receita diz "nota fiscal desligada".
- O link da nota aparece em Minha assinatura.

### Fase 13: prova dos pagamentos

- **`npm run verificar:pagamentos`:** somente leitura (transação READ ONLY e só GET no Mercado Pago, sem mostrar valor de variável). Confere:
  - as variáveis;
  - o token (`/users/me`);
  - o endereço de aviso;
  - uma amostra das assinaturas do Skubo e da Equipe no Mercado Pago contra o preço contratado;
  - a prévia da conciliação de 30 dias, sem gravar nada.

  O relatório vai para `docs/diagnosticos/` (fora do git). Rodado localmente sem token, ele marca o que falta e não grava nada.
- **e2e:** a compra de créditos (07), a assinatura do Skubo (08) e o plano da Equipe (14) já existiam; entrou a implantação paga (14).
- Usuários de teste do Mercado Pago (`MP_TESTE_*`) não existem nesta máquina: fica pendente.

### Decisões

1. **Pior caso por agente, limitado ao teto.** Sem custo por trabalho gravado, continua o teto. Custo se estiver errado: com custo medido baixo, o admin vê margem melhor que a do teto; a trava real continua o teto.
2. **Trabalho em andamento de agente que saiu do plano termina pela aprovação da pessoa.** Custo: uma proposta antiga pode ser aprovada até o fim do prazo dela.
3. **Equipe e créditos delegam às funções de hoje** (`assinatura.ts` e `compraCreditos.ts`) em vez de mudar de pasta. Custo: essa lógica ainda mora nos módulos deles.
4. **`processadoEm` marca o efeito feito.** Custo: dois avisos simultâneos do mesmo pagamento ainda podem correr juntos antes da marca (janela curta).
5. **Diferença de plano abaixo de R$ 1,00 troca na hora, sem cobrança.** Custo: até R$ 0,99 por troca no último dia.
6. **Só a implantação usa a referência nova.** Skubo, créditos e Equipe continuam emitindo as antigas, que as assinaturas no ar já usam; o roteador aceita as duas.
7. **Pagar a implantação exige permissão de assinatura e e-mail confirmado.** Antes, bastava poder configurar a equipe.
8. **Estorno da diferença de plano tira os créditos extras e vira alerta.** A troca de plano não volta sozinha.
9. **Busca do Mercado Pago com 100 por página.** A documentação não publica o máximo. Custo: num dia com mais de 5.000 pagamentos atualizados, a conciliação não pega todos.
10. **Desconto de indicação é informativo e não entra na sobra,** porque a receita já é o valor pago.
11. **Custo de IA por linha:** com agente vai para a Equipe; o Kubo que configura vai para o Skubo; o assistente vai para os créditos.
12. **O adaptador de nota fiscal segue o modelo municipal da Focus NFe e fica "a confirmar na homologação".** A NFS-e Nacional usa outro caminho (`/v2/nfsen`). O emissor é escolha do dono com o contador.
13. **O Mercado Pago falso começa os ids num número aleatório.** Rodar arquivos de teste em paralelo no mesmo banco batia nas chaves únicas.

### Pendências do dono

- Configurar no Mercado Pago de produção: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET` e o endereço de aviso. Depois, rodar `npm run verificar:pagamentos` com o `.env.producao` e apagar o arquivo.
- Nota fiscal: definir CNPJ, inscrição municipal, emissor e certificado com o contador. Para a Focus NFe, as variáveis são `NFSE_PROVEDOR=focus`, `NFSE_FOCUS_TOKEN`, `NFSE_FOCUS_AMBIENTE`, `NFSE_CNPJ`, `NFSE_INSCRICAO_MUNICIPAL`, `NFSE_CODIGO_MUNICIPIO`, `NFSE_ITEM_LISTA_SERVICO` e `NFSE_ALIQUOTA`.
- Confirmar com o contador o imposto da plataforma (6%).
- Criar usuários de teste do Mercado Pago, se quiser o e2e contra o sandbox.


## Entrega 3: fechamento (Fase 16)

Caio e Beto chegaram com os cinco agentes, depois da Entrega 1 (seção acima). A Fase 16 fechou a entrega.

- **Colaboração de ponta a ponta** (`colaboracao.banco.test.ts`), pela fila real com os processadores registrados:
  - ruptura: o Beto pede ao Téo e à Duda, o Téo sugere pausar o Ads e a Duda anota;
  - três reclamações iguais: o Caio pede à Lia e ao Beto, a Lia propõe a descrição com o aviso e o Beto abre a tarefa.

  Em nenhum dos dois casos nada chega ao Mercado Livre.
- **O Beto aceita `FORNECEDOR_COM_PROBLEMA` do Caio:** vira tarefa com o fornecedor principal. Ele nunca fala com o fornecedor.
- **Avaliações sem modelo**, com relatório em `docs/avaliacoes/`:
  - `npm run avaliar:caio`: 60 casos, 8 checagens;
  - `npm run avaliar:lia`: 60 casos, 6 checagens.
- **Dois defeitos achados pelas avaliações e corrigidos:**
  - o rascunho do Caio saía vazio quando o nome do produto tinha telefone ou link; agora sai só o nome;
  - a Lia copiava para a descrição uma resposta aprovada com telefone, link ou desconto; agora cada fato passa pela proteção de saída.
- **e2e 14:** a reclamação do Caio é aprovada e executada no ML falso; o rascunho de compra do Beto é aprovado. O seed cria os dois nas lojas do e2e.
- **Textos com gênero:** o registro diz quem é feminino (Nina, Duda, Lia). "Ligada" ou "Ligado", "Do Kubo" ou "Da Nina" saem de `ligadoDoAgente` e `artigoDoAgente`.

## Entrega 4: dinheiro certo, Duda e Téo (parada na Fase 17)

**A Fase 17 precisa do `.env.producao` e não rodou.** Pela regra do plano, a Entrega 4 não começa sem essa prova: as regras de dinheiro do Ciclo 20 não mudam sem causa provada. Duda e Téo continuam travados em Observa por `prontidao.ts`.

**O que entrou mesmo assim:** só o ponto 3 da revisão (propostas contrárias), porque não depende da prova.

- `conflitos.ts` lê a direção e o motivo de cada sugestão da Duda e do Téo. A prioridade é prazo do ML, depois ruptura, depois margem, depois crescimento. No empate, vence quem segura a venda.
- `conflitosNaLoja.ts`, ao propor, junta com a sugestão contrária do outro agente no mesmo anúncio e no mesmo dia:
  - a que perde vira `SUBSTITUIDA` com o motivo, ou nem nasce;
  - a que fica ganha "O Kubo juntou" e um evento na Sala.
- Migração `20261213100000_ciclo22_conflitos`.

**Para seguir:** rode `npx vercel env pull .env.producao --environment production`. Com o arquivo, a Fase 17 roda só leitura, e as Fases 18 a 21 seguem o plano.

## Entrega 5: agenda, rotinas da loja e reunião (Fase 23)

A Lia (Fase 22) chegou com os cinco agentes. Aqui ficaram a agenda, a rotina pedida pela loja e a reunião da semana.

- **Rotina da loja** (`rotinas/rotinaDaLoja.ts` e `rotinas/daLoja.ts`):
  - o texto vira rotina por regras locais (o quê, dias, hora, parâmetro) e, se não for entendido, abre o formulário;
  - seis relatórios por código: produtos parados, produtos acabando, margem negativa, perguntas sem resposta, reclamações e Ads sem lucro;
  - antes de salvar, mostra quantas vezes roda no mês (no máximo 31). Não gasta crédito, porque não chama o modelo;
  - no máximo 10 por loja. Se o agente sai do plano, quem roda é o Kubo.
- **Agenda** (`agendaDaSemana.ts`, tela `/equipe-ia/agenda`): grade de agentes por dia, com a situação pela fila, as rotinas da loja, o horário de silêncio e as tarefas dos agentes. Ocorrência de antes de a rotina existir não aparece.
- **Reunião da semana** (`reuniao.ts`, tela `/equipe-ia/reuniao`): o Kubo monta na sexta às 17h. Traz:
  - o que a equipe fez e as decisões;
  - o lucro, pelo motor do Financeiro;
  - as falhas;
  - três decisões para a semana seguinte.

  Sai em PDF com a logo da loja. O lucro só aparece para quem tem `VER_CUSTO`. Fica gravada em `ReuniaoSemanal`.
- O cron garante as rotinas do Kubo nas contas antigas, para que a reunião nova chegue a elas.
- Migração `20261213110000_ciclo22_agenda`. O e2e 14 cobre agenda e reunião, inclusive sem rolagem lateral.

## Entrega 6: chave própria, conector, crescimento e carga

A ordem do plano foi 26, 24, 25 e 27.

### Fase 26: diagnóstico grátis e crescimento

- **Diagnóstico grátis** (`diagnosticoGratis.ts`, `GET /api/equipe-ia/diagnostico`):
  - só número real: perguntas sem resposta e o tempo mediano de 30 dias, margem negativa, Ads sem lucro (em reais só para quem tem `VER_CUSTO`), produtos para repor e reclamações;
  - cada item diz qual agente cuidaria e leva à tela certa;
  - sem Mercado Livre conectado, não mostra nada;
  - aparece na primeira visita da Sala e no `/comecar`.
- **Cinco e-mails da Equipe** pelas automações editáveis:
  - proposta sem aprovação em 24 h;
  - primeira semana;
  - 80% dos créditos;
  - oferta do Faz com limite, só quando a prontidão deixa;
  - teste acabando.
- **Eventos do funil:** equipe ligada, primeira aprovação, assinou, implantação paga e rotina criada.
- **Cartão da semana:** imagem com a logo da loja, os agentes, o que fizeram, o tempo poupado e o link de indicação. Não mostra dinheiro nem dado de comprador.
- **Páginas públicas dos seis especialistas** em `/planos/equipe-ia/[agente]`. A vitrine diz que a cena é uma demonstração.

### Fase 24: chave própria

- **Guarda da chave** (`CredencialIaConta`):
  - a chave fica cifrada com `tokenCrypto`; aparecem só os quatro últimos caracteres;
  - só aceita chave de API (`sk-ant-api`). Token da assinatura da Claude é recusado com a explicação, porque a Anthropic não permite usar esse token em outro app;
  - o teste é `models.list`, que não gasta token.
- **Chamada** (`ia/cliente.ts`, `equipeIa/chamada.ts`):
  - o provedor é criado por chave, sem cliente compartilhado entre contas;
  - no plano de chave própria, a chamada usa só a chave da loja e nunca cai na da plataforma. Não passa pela vazão, pelo orçamento nem pelo crédito da plataforma, e grava `UsoIa` com origem `CLIENTE`;
  - o limite mensal em dólar é escolhido pela loja;
  - chave recusada ou sem saldo pausa a equipe e avisa a loja.
- **Plano `chave-propria`:** os 7 agentes, 0 crédito e a linha `chave_propria`, a R$ 49 por assinatura no Mercado Pago. Só pode ser assinado com a chave validada e sem outro plano ativo.
- Tela `/equipe-ia/chave-propria` com o passo a passo no Console da Anthropic. Migração `20261213120000_ciclo22_chave_propria`.

### Fase 25: conector do Skubo para a Claude do cliente

Especificação conferida na versão mais recente do MCP (autorização):
- metadados do recurso protegido (RFC 9728);
- resposta 401 com `WWW-Authenticate` e `resource_metadata`;
- OAuth 2.1 com PKCE obrigatório (S256);
- token preso ao recurso (RFC 8707, `resource`).

Não há SDK do MCP no projeto, então o servidor é sem estado, em JSON-RPC sobre HTTP.

- **`/api/mcp`:**
  - responde `initialize`, `ping`, `tools/list` e `tools/call`; notificação recebe 202, e GET recebe 405;
  - limite de 60 chamadas por minuto e 1.000 por dia por conexão;
  - cada chamada fica em `ChamadaConector`;
  - conta sem assinatura ativa recebe erro na ferramenta.
- **Ferramentas:**
  - as de leitura do assistente, pelo mesmo `executarFerramenta` e com o papel da pessoa. Quem não vê custo no Skubo não vê custo na Claude;
  - mais `criar_proposta`, que deixa um pedido para pessoa do Kubo em Aprovações (Feito ou Dispensar) e nunca toca no Mercado Livre;
  - `criar_proposta` só aparece com o escopo `equipe:propor`, com papel que edita e com a Equipe IA liberada na loja. Texto com comando escondido é recusado.
- **OAuth** (`modules/conector/oauth.ts`):
  - registro dinâmico (`/api/mcp/oauth/registrar`), só com endereço de volta https ou localhost;
  - consentimento em `/conector/autorizar`, que exige login. O POST exige JSON e mesma origem;
  - código de 5 minutos, de uso único, conferido pelo PKCE;
  - acesso de 1 hora e renovação de 30 dias, trocada a cada uso;
  - os tokens são guardados só como hash;
  - revogação RFC 7009 em `/api/mcp/oauth/revogar`;
  - metadados em `/.well-known/oauth-authorization-server` e `/.well-known/oauth-protected-resource`, por reescrita para `/api/mcp/oauth/*`.
- **Guia** `/conector` ("Skubo na Claude"):
  - endereço para copiar, os quatro passos, o que fica combinado e perguntas prontas;
  - as conexões com desconectar. O ADMIN vê todas; os outros papéis, só as suas;
  - cartão em Integrações.
- **Planos da Claude:** conferido no site de ajuda da Claude em 13/12/2026, o conector personalizado vale em todos os planos. No grátis, um só. Em Team e Enterprise, quem adiciona é o dono da organização.
- **Interruptor `CONECTOR_MCP=1`.** Vazio, as rotas respondem 404 e o cartão some.
- Migração `20261213130000_ciclo22_conector`. Testes: `conector.banco` com 6 casos e o e2e 15, com 6 casos nos três tamanhos de tela.

### Decisões das Entregas 3 a 6

1. **A regra de conflito entrou antes da Entrega 4.** Ela não depende da prova do Ciclo 20; Duda e Téo continuam em Observa. Custo: nenhum.
2. **A rotina da loja é entendida só por regras locais, sem modelo.** Se não for entendida, cai no formulário. Custo: frase fora das regras vai para o formulário.
3. **O cron garante as rotinas do Kubo** em toda conta ligada que tenha menos do que o registro manda. Custo: uma consulta a mais por rodada.
4. **O diagnóstico grátis fica no `/comecar` e na primeira visita da Sala, não no cadastro,** porque no cadastro o Mercado Livre ainda não está conectado.
5. **A chave própria é um plano da Equipe (`chave-propria`)** na mesma `AssinaturaEquipeIa`, com linha de receita própria. Custo: a loja tem um plano da Equipe por vez, com créditos ou com chave.
6. **Com a chave da loja, a vazão da plataforma não se aplica.** O limite é o da conta da loja na Anthropic. Custo: lojas de chave própria não entram na conta do limite da plataforma.
7. **O preço, as contas e o "à venda" do plano de chave própria ganharam campo** em Admin, Equipe IA, Planos e gastos. Antes, só existiam no padrão do código.
8. **O conector fica atrás de `CONECTOR_MCP=1`.** É uma superfície OAuth pública nova, e o dono decide quando abrir.
9. **`criar_proposta` vira pedido para pessoa do Kubo,** o formato que o quadro já usa, e só existe com a Equipe IA liberada. Passa pela proteção de entrada. A de saída não se aplica, porque o texto vai para a equipe da loja, não para o comprador.
10. **O servidor MCP é sem estado e só aceita POST,** sem SSE, sem lote e sem CORS, porque a Claude chama do servidor da Anthropic.
11. **O registro dinâmico de clientes é aberto,** com limite de 20 por hora por IP e endereço de volta só https ou localhost. Ainda não há CIMD (documento de metadados do cliente), que a especificação prefere. Se a Claude passar a exigir, entra.
12. **Listar e revogar conexões funciona mesmo com assinatura vencida.** As chamadas de ferramenta recusam conta sem assinatura ativa.
13. **A renovação do token é condicional ao token antigo:** de duas renovações simultâneas, só uma vale. Os registros do conector têm retenção no cron `ia-limpeza`.

### Fase 27: carga final

`npm run carga:equipe -- --lojas 1000` passou a ligar os 7 agentes no plano Escala e a vencer todas as rotinas no mesmo minuto, o pior caso. O cron das rotinas roda a cada 60 s, ao lado da fila. `--so-nina` mantém a medida antiga. O ML e a IA são falsos e o Postgres é descartável. O relatório fica em `docs/avaliacoes/carga-2026-12-13.md`.

**Antes**, com o cron de rotinas do Ciclo 21 e o limite padrão de 50 chamadas por minuto ao modelo:
- **Rotinas:** o cron enfileirava no máximo 500 por rodada. As 10.000 rotinas vencidas precisaram de 20 rodadas. Do vencimento à fila, p50 543 s e p95 1.083 s. Cada rodada levava só 3,9 s em média; o gargalo era o teto fixo.
- **Perguntas:** com 50 chamadas por minuto (o nível mais baixo da Anthropic), 5.000 perguntas levam 100 minutos de qualquer jeito. O p95 foi 1.559 s, e 1.490 perguntas ainda esperavam o limite no fim dos 30 minutos. Nenhuma se perdeu.

**Mudança** (`rotinas/cron.ts` e `rodarFila.ts`):
- a rodada de rotinas segue de lote em lote (200, 10 ao mesmo tempo) enquanto houver tempo, com metade do orçamento do cron (20 s);
- a configuração, o acesso e os agentes de cada conta são lidos uma vez por rodada;
- a fila recebe o tempo que sobrou, para a função não passar de 60 s na Vercel;
- teste novo: "a rodada segue de lote em lote enquanto tem tempo e para quando o orçamento acaba".

**Depois**, com o cron novo e 4.000 chamadas por minuto (uma conta de nível alto na Anthropic):

| Medida | Resultado |
|---|---|
| Perguntas, do aviso à proposta | p50 20,8 s, p95 32,7 s, máximo 34,0 s (meta: p95 abaixo de 120 s) |
| Rotinas, do vencimento à fila | 2 rodadas; p50 14,9 s, p95 61,2 s |
| Rotinas, do vencimento ao trabalho terminado | p50 77,2 s, p95 103,9 s |
| Trabalhos perdidos | 0 de 5.000 perguntas e 0 de 10.000 rotinas, com os 7 agentes concluindo |
| Banco | 22 conexões no máximo, 12.583 transações por segundo |
| Tempo total | 106,5 s |

**Conclusões:**
- O banco não foi gargalo. Não foi preciso passar os caches para o Redis nem trocar o cron por um processador dedicado.
- O limite que manda é o da conta na Anthropic. Antes de abrir para muitas lojas, suba o nível da conta e ponha o limite dela em Admin, Equipe IA, Prontidão, "Limites de vazão". Com 50 por minuto, a equipe faz cerca de 50 trabalhos de modelo por minuto somando todas as lojas.

## Ida ao ar (13/12/2026)

- Commits `fff5ba4` (QA de 08/12: jornadas com banco real, e2e sem rolagem lateral, correção da Central no celular) e `5f65fdb` (Ciclos 21 e 22), enviados ao `master`. A integração da Vercel com o GitHub publicou na produção (`estoque-api-pstock-eivvxu4x4`).
- Antes do envio: tipos e lint limpos, Vitest com banco 315 arquivos e 2.054 testes passando, build de produção local passando, varredura de segredos sem achado (só dados falsos de teste).
- As 17 migrações dos Ciclos 21 e 22 rodaram sem erro, incluindo `unaccent`, `pg_trgm` e a conversão de perguntas em créditos (1 pergunta = 5 créditos).
- Conferido depois: `/login`, `/planos`, `/planos/equipe-ia`, `/termos` e `/privacidade` respondem 200; `/.well-known/oauth-*` e `POST /api/mcp` respondem 404 (conector desligado); `/equipe-ia` e `/conector` pedem login; nenhum erro nem resposta 5xx nos primeiros 15 minutos; o cron `equipe-ia-fila` roda a cada minuto e responde 200 sem tocar no banco.
- Nenhuma variável da Vercel foi mudada. `EQUIPE_IA`, `EQUIPE_IA_ESCRITA` e `CONECTOR_MCP` seguem vazias: a Equipe IA, a escrita no Mercado Livre e o conector estão desligados para todos.
- Continua pendente: a Entrega 4 (prova da Fase 17 com `.env.producao`) e a lista "Pendências para a ida ao ar" de `docs/AUDITORIA-CICLO-21.md`, que vale para quando a Equipe for ligada.

## Equipe IA e conector ligados na produção (14/12/2026)

- A pedido do dono ("coloque tudo que temos também em produção rodando"), três variáveis novas na produção da Vercel: `EQUIPE_IA=1`, `CONECTOR_MCP=1` e `EQUIPE_IA_CONTAS_LIBERADAS` com o e-mail de login da loja do dono. Novo deploy da mesma versão (`estoque-api-pstock-bxalmp3e6`), sem código novo.
- `EQUIPE_IA_ESCRITA` segue vazia: o que for aprovado vira execução `SIMULADA` e nada vai ao Mercado Livre. É o passo "uma semana na sua loja com `EQUIPE_IA_ESCRITA=0`" da lista de `docs/AUDITORIA-CICLO-21.md`.
- A Equipe só aparece para a loja do dono: o interruptor da plataforma nasce ligado e `liberarTodas` nasce desligado. A vitrine `/planos/equipe-ia` e a oferta em `/planos` só aparecem quando o admin marcar "liberar todas".
- O conector vale para todas as contas ativas: o cartão aparece em Integrações e `/conector` mostra o endereço.
- Conferido depois: `/.well-known/oauth-protected-resource` e `/.well-known/oauth-authorization-server` respondem 200 com o endereço `https://www.skuboapp.com/api/mcp`; `POST /api/mcp` sem token responde 401 com `WWW-Authenticate` apontando para os metadados; `/equipe-ia` e `/conector` pedem login; nenhuma resposta 5xx.
- Para a Nina e o Caio receberem avisos, os tópicos `questions`, `messages` e `claims` precisam estar assinados no DevCenter do Mercado Livre. As rotinas (Beto às 7h, Caio às 8h e 16h, Lia no domingo, reunião na sexta) rodam pelo cron.
- Fica desligado por falta de credencial: microfone (`EQUIPE_IA_AUDIO`, `AGENTE_AUDIO`, precisa de `STT_PROVEDOR` com chave), compra de planos e créditos (precisa de `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET`) e nota fiscal de serviço (`NFSE_PROVEDOR`).
