# Ciclo 22: Equipe IA de verdade (agentes que trabalham juntos pelo lucro, Kubo único, conhecimento e proteções, escala, linhas de receita e pagamentos)

> Cole este arquivo inteiro no Claude Code, na raiz do repositório `estoque-api`. Ele tem seis entregas (1 a 6). Execute uma entrega por sessão, na ordem, do começo ao fim e sem perguntas. Pare só em quatro casos: na Fase 7, para eu escolher as telas de exemplo; se uma prova da Fase 0 ou da Fase 17 contradisser o plano de um jeito que mude o que vai ser construído; se faltar a prova com dado real que trava a Entrega 4; e no fim de cada entrega. Toda decisão tomada sozinho vai para `docs/AUDITORIA-CICLO-22.md`. O desenho completo, com as abordagens descartadas, está em `docs/superpowers/specs/2026-12-09-equipe-ia-v2-design.md`.
>
> Este ciclo substitui as Entregas B e C do `PROMPT-CICLO-21-EQUIPE-IA.md`. Onde uma fase daqui diz "siga a Fase N do Ciclo 21" ou "do Ciclo 20", o texto de lá vale inteiro, mais o que esta fase acrescenta.

---

## 0. Objetivo, decisões e regras

A Entrega A do Ciclo 21 pôs de pé a fila, o executor único, o teto de custo, os créditos, as Aprovações e o admin. Testada na mão, a parte de IA ficou amadora: três IAs que não se falam (o Assistente lê 14 ferramentas e só responde, o Kubo que configura a loja só preenche cadastro e o Kubo da Sala tem 4 ferramentas e não enxerga venda), uma especialista só, uma Sala sem gráfico e sem dinheiro, e pagamentos espalhados em três módulos sem conciliação.

Este ciclo transforma isso numa equipe: sete agentes com responsabilidade, rotina, limite, orçamento e métrica de lucro próprios, que conversam por pedidos tipados, leem os mesmos números do Skubo, citam a fonte de tudo que afirmam e mostram quanto lucro protegeram. Por baixo, uma fundação que aguenta 5.000 lojas, cada linha de receita como produto próprio e pagamentos certos de ponta a ponta.

**Sucesso do ciclo:**
- Uma loja liga a equipe e aprova a primeira resposta em menos de 10 minutos.
- Em uma semana, pelo menos 80% das respostas da Nina são aprovadas sem edição.
- Com o Caio ligado, nenhuma reclamação perde o prazo do Mercado Livre.
- Teste de carga com 1.000 lojas falsas: do aviso à proposta em menos de 2 minutos no p95, nenhum trabalho perdido.
- Conciliação diária: zero pagamento aprovado no Mercado Pago sem registro no Skubo.
- Nenhuma loja, em nenhum plano, custa mais de IA do que o teto do plano.

### O que já existe e deve ser reaproveitado (não recrie)

| Peça | Onde está |
|---|---|
| Fila com `FOR UPDATE SKIP LOCKED`, 3 por conta, `travadoAte`, tentativas | `modules/equipeIa/fila.ts`, `rodarFila.ts`, cron `equipe-ia-fila` |
| Eventos que a Sala lê | `modules/equipeIa/eventos.ts`, `sala.ts` |
| Executor único no ML, idempotência, releitura, `tentarDeNovoExecucao` | `modules/equipeIa/executor.ts`, `clienteMl.ts` (real e falso) |
| Políticas, níveis, nunca, regra dos 20 aprovados, prontidão de Duda e Téo | `politica.ts`, `prontidao.ts` |
| Custo medido, reserva e acerto, disjuntor, tabela de preços versionada | `chamada.ts`, `orcamento.ts`, `ia/precos.ts`, `tarefas.ts` |
| Créditos, planos, teste, oferta, simulador, assinatura da Equipe | `ia/creditos.ts`, `equipeIa/{creditos,plano,oferta,simulador,assinatura}.ts` |
| Nina (regras locais, rascunho, conferência, escalada) | `modules/equipeIa/nina/` |
| Kubo gerente, ordem por texto e áudio, resumo | `modules/equipeIa/kubo/` |
| Assistente com 14 ferramentas de leitura filtradas por papel | `modules/ia/assistente.ts`, `ia/ferramentas/*` |
| Kubo que configura a loja, ajuda, chamados, NF-e de compra | `modules/agente/**` |
| Proteções de dado | `ia/seguranca.ts` (`embrulharDadosExternos`, `removerDadosPessoais`, `removerCustos`), `lib/textoHumano.ts` |
| Aprendizados da loja | `equipeIa/aprendizados.ts` |
| Margem única, motor financeiro, reposição, capital parado, Ads, ciclo de vida, Central | fontes da verdade do `CLAUDE.md` |
| Tarefas, quadros, recorrência | `modules/operacao/**` |
| Cobrança da assinatura, créditos e Equipe | `cobranca/webhookMercadoPago.ts`, `services/mercadoPagoService.ts`, `mercadoPagoFalso.ts`, `ia/compraCreditos.ts`, `equipeIa/assinatura.ts` |
| Configuração comercial versionada, auditoria do admin | `comercial/configuracao.ts`, `admin/auditoria.ts` |
| Prova somente leitura da produção | `scripts/verificar-ciclo21.ts` (copie as travas) |

### Decisões do dono e do desenho (não reabra)

1. **Uma equipe, um cérebro.** O Kubo é a única porta de conversa do produto inteiro: junta o Assistente, o Kubo que configura e o Kubo gerente. Aparece em toda tela.
2. **Sete agentes**, nomes trocáveis pela loja: Kubo (gerente), Nina (perguntas e pós-venda), Caio (reclamações, atrasos, devoluções, reputação), Beto (estoque, Full, compras), Duda (preço e concorrência), Téo (Mercado Ads), Lia (ficha e qualidade do anúncio).
3. **O código decide, o modelo escreve.** Gatilho, conta, limite, prazo, permissão e prioridade são código. Nenhum número de proposta sai do modelo.
4. **Agentes conversam por pedidos tipados** num quadro da loja, validados por zod, com profundidade máxima 3. Nunca texto livre de modelo para modelo. Pedido para agente desligado ou fora do plano vira item para a pessoa.
5. **Conflito** entre agentes: o Kubo decide por prioridade fixa, prazo do ML > ruptura > margem > crescimento, e junta numa decisão só.
6. **Orquestrador próprio no Postgres.** Sem Managed Agents, sem framework de agentes.
7. **Conhecimento em camadas:** fatos por código, memória da loja, regras do ML versionadas, base do Skubo. Busca por palavras em português no Postgres. Vetores só se `avaliar:conhecimento` provar ganho, e num ciclo próprio.
8. **Toda afirmação tem fonte.** Número ou medida no texto que não está nos fatos citados derruba o rascunho.
9. **Três níveis de liberdade** (`OBSERVA`, `SUGERE`, `FAZ_COM_LIMITE`) e a lista do **nunca automático** do Ciclo 21 continuam iguais.
10. **A animação só mostra o que aconteceu.** Agente fora do plano aparece apagado e mostra, por código e sem IA, o que encontraria na loja hoje.
11. **Linhas de receita separadas:** Skubo, Equipe IA, créditos avulsos, chave própria, implantação e conector, cada uma com preço, cobrança, custo e margem próprios. Indicação é desconto. Cobranças separadas no cartão, uma tela só ("Minha assinatura").
12. **Planos da Equipe pelo tamanho da equipe**, mantendo os ids de hoje: `degustacao` e `essencial` (Kubo e Nina), `profissional` (mais Caio, Beto e Lia), `escala` (todos).
13. **Escala:** desenhada para 5.000 lojas, provada com 1.000. Processador dedicado no lugar do cron só se a carga pedir.
14. **Login de conta Claude dentro do Skubo é proibido.** Só chave de API ou conector.
15. **Nada de raspar página do Mercado Livre.**
16. **Duda e Téo** só saem de `OBSERVA` depois da Entrega 4 (fases do Ciclo 20 no código).

### Regras de engenharia

- Sem comentários no código. O porquê vai para `docs/`.
- Dado de negócio por `user.contaId`; `user.id` para autoria, preferências e limite de uso. Dinheiro em centavos; custo de IA em micro centavos; reais só na borda.
- Rotas com `verifyUserAtivo`, zod, limite de uso e papel. Admin com `verifyAdminPlataforma`, `motivo` e `auditar()`.
- Toda escrita no ML só pelo `executor.ts` (`escritaUnicaMl.test.ts` continua valendo). Toda chamada à Anthropic só por `ia/cliente.ts`. Toda cobrança só por `modules/cobranca/`.
- Texto externo só entra no modelo por `embrulharDadosExternos`. Instrução do Skubo só no canal de sistema.
- Texto visível sem travessão e sem as frases de `textoHumano.ts`; `humanizarTexto` em toda saída de modelo.
- Uma migração por fase que mexe no banco, `202612xxxxxxxx_ciclo22_<fase>`, só acrescentando, `prisma migrate diff` vazio contra um Postgres descartável. Enum novo em uso só no deploy seguinte se o Postgres exigir. Nada de apagar coluna que o código no ar usa.
- Teste antes da correção. Fase só termina com `npx tsc --noEmit`, `npm run lint` e `npm test` (com `TESTE_BANCO_URL`) verdes, e `docs/AUDITORIA-CICLO-22.md` atualizada.
- Responsivo (1440, 1366, 390), claro e escuro, teclado, `prefers-reduced-motion`.
- Tudo novo atrás de `EQUIPE_IA=1`, do interruptor da plataforma e da lista de contas liberadas. `EQUIPE_IA_ESCRITA` fica desligado na produção. Desenvolvimento e e2e com `ML_PROVEDOR_FALSO=1`, `IA_PROVEDOR_FALSO=1` e `MP_PROVEDOR_FALSO=1`.
- Nunca renove token do ML fora do app. Dado da loja (relatórios, respostas cruas, gabarito) fica fora do git. Não mexa em variável da Vercel.
- **Não faça commit, push nem deploy.**

### Leia antes de começar

`CLAUDE.md`; o desenho `docs/superpowers/specs/2026-12-09-equipe-ia-v2-design.md`; `docs/AUDITORIA-CICLO-21.md`; `PROMPT-CICLO-21-EQUIPE-IA.md` (Fases 10 a 18, que este ciclo reaproveita); `PROMPT-CICLO-20-FECHAR-AS-PONTAS.md` (Fases 0, 1, 3, 4, 5 e 6); `docs/marketing/voz-da-marca.md`; `docs/juridico/*`; `docs/design/equipe-ia/`; e o código da tabela acima.

---

## 1. Valores iniciais (todos editáveis no admin, nenhum fixo no código fora do padrão versionado)

**Planos da Equipe** (preço e créditos do Ciclo 21; o que muda é quem vem no plano):

| Plano | Preço | Créditos por mês | Agentes | Contas do ML |
|---|---|---|---|---|
| Degustação (incluída no Skubo) | R$ 0 | 30 | Kubo, Nina | 1 |
| Essencial | R$ 59,00 | 500 | Kubo, Nina | 1 |
| Profissional | R$ 129,00 | 1.500 | mais Caio, Beto, Lia | 2 |
| Escala | R$ 297,00 | 4.000 | todos | 5 |
| Chave própria | R$ 49,00 | não usa | todos | 2 |

**Gasto por trabalho** (Ciclo 21, mais): pergunta repetida reaproveitada sem modelo, 0; pedido entre agentes, 0; rotina feita só por código, 0; trabalho do lote, metade do gasto do mesmo trabalho fora do lote, arredondado para cima.

**Rotinas padrão** (fuso de São Paulo):

| Agente | Rotina | Faixa |
|---|---|---|
| Kubo | resumo às 8h; reunião da semana na sexta às 17h | normal |
| Nina | varredura de perguntas sem resposta a cada 15 min | urgente |
| Caio | prazos às 8h e às 16h | urgente |
| Beto | estoque e Full às 7h | normal |
| Duda | preços às 6h | lote |
| Téo | Ads às 6h30; análise semanal na segunda às 7h | lote |
| Lia | revisão de fichas no domingo às 22h | lote |

**Limites:**
- Duda: passo de 5% por mudança, 10% por semana, uma mudança por anúncio a cada 7 dias, 5 mudanças por dia em `FAZ_COM_LIMITE`.
- Téo: automático só para reduzir gasto.
- Lia: desfazer por 24 h.
- Caio: aviso imediato com menos de 24 h para o prazo, mesmo no horário de silêncio.
- Quadro: profundidade 3, sinal vale 7 dias.

**Escala e operação:**
- Faixas da fila: urgente começa em até 30 s, normal em até 5 min, lote em até 24 h. O lote só pega vaga quando não há urgente nem normal atrasado.
- Vazão inicial (configurável no admin, ajustada pela Fase 0): Anthropic 50 chamadas por minuto por modelo; ML 10 por segundo por app e 2 por segundo por vendedor.
- Retenção: eventos 180 dias; rastro detalhado 30 dias (agregado diário para sempre); `UsoIa` 400 dias; texto do comprador 90 dias (já é assim).
- Metas com alerta: aviso à proposta abaixo de 2 min no p95; falha de execução abaixo de 1% no dia; trabalho urgente parado há mais de 5 min; custo do dia acima de 80% do teto diário da plataforma.
- Cache: TTL de 5 min por padrão; 1 h só onde o relatório de acerto mostrar ganho.

**Pagamentos:**
- Conciliação diária às 6h, diferença tolerada de R$ 0,00.
- Gravação que falhou é tentada de novo até 10 vezes, a cada 10 min, e depois vira alerta.
- Troca de plano: subir cobra a diferença proporcional aos dias que faltam, na hora; descer vale no próximo ciclo.
- Imposto da plataforma: 6% sobre a receita (o dono confirma com o contador).

---

# ENTREGA 1: fundação, Kubo único e Sala nova

## Fase 0: provas antes de construir (somente leitura)

`scripts/verificar-ciclo22.ts` (`npm run verificar:ciclo22`), com as mesmas travas do `verificar:ciclo21`: `.env.producao`, uma transação `SET TRANSACTION READ ONLY`, só GET no ML e no Mercado Pago, nunca renova token, remove segredo de mensagem de erro (`removerSegredosDoTexto`). Grava `docs/diagnosticos/AAAA-MM-ciclo22.md` (fora do git).

Prove, para cada item, se o app tem permissão, o formato da resposta e um exemplo sem dado de comprador:
- **ML:** reputação do vendedor (`GET /users/{id}`, `seller_reputation`: cor, nível, taxas de reclamação, atraso e cancelamento); visitas por anúncio (confirme entre `/items/visits` e `/items/{id}/visits/time_window`); preço para ganhar no catálogo e referência de preço (confirme os caminhos na documentação oficial do dia); promoções do vendedor; qualidade do anúncio; avaliações do anúncio; tendências da categoria; cabeçalhos e respostas de limite de vazão.
- **Anthropic:** `GET /v1/models` para os ids e as capacidades (esforço, saída estruturada, lote) dos modelos em `IA_MODELO` e `IA_MODELO_RAPIDO`.
- **Mercado Pago:** quantidade de pagamentos dos últimos 30 dias na busca de pagamentos × linhas de `PagamentoPlataforma` do mesmo período (primeira prévia da conciliação); assinaturas ativas.
- **Banco:** `pg_trgm` e `unaccent` disponíveis (`pg_available_extensions`); se a `DATABASE_URL` passa pelo pool.

Sem `.env.producao`, a prova vira pendência com o comando (`npx vercel env pull .env.producao --environment production`, `npm run verificar:ciclo22`, `rm .env.producao`) e a entrega segue: o que depende de endpoint não provado fica escondido atrás de "sem permissão do ML", nunca inventado.

## Fase 1: contrato do agente, quadro da loja e rotinas

**Arquivos:** `modules/equipeIa/agentes/contrato.ts`, `agentes/registro.ts` (o `agentes.ts` de hoje passa a ler daqui), `agentes/nina/` (a Nina de hoje embrulhada no contrato, sem mudar comportamento), `quadro/{sinais,pedidos,catalogoDePedidos,roteador,conflito}.ts`, `rotinas/{agenda,cron}.ts`, rota `GET /api/cron/equipe-ia-rotinas` (a cada 5 min, `CRON_SECRET`).

**Interfaces:**
- `interface Agente<Contexto, Decisao>`: `id: IdAgente`, `gatilhos: TipoSinal[]`, `rotinas: RotinaPadrao[]`, `montarContexto(trabalho, ctx): Promise<Contexto>`, `decidir(contexto): Decisao`, `redigir?(decisao, contexto, chamada): Promise<Rascunho>`, `conferir(rascunho, contexto): Promise<Conferencia>`, `paraPropostas(decisao, rascunho): NovaProposta[]`, `limitesPadrao: LimitesDoAgente`, `nunca: AcaoProibida[]`, `pedidosQueAceita: TipoPedido[]`, `metricaDeLucro: MetricaDeLucro`.
- `publicarSinal(contaId, { tipo, origem, chave, dados, validoAte }): Promise<SinalLoja>`; `rotearSinal(sinal): Promise<TrabalhoEquipeIa[]>`.
- `pedirAoAgente({ contaId, de, para, tipo, dados, motivo, profundidade, chave }): Promise<{ status: "ACEITO" | "PARA_PESSOA" | "RECUSADO"; pedidoId: string | null }>`.
- `resolverConflito(propostas: PropostaEquipeIa[]): { manter: string[]; juntar: { grupoId: string; ids: string[] }[] }`.

**Catálogo inicial** (zod por tipo em `catalogoDePedidos.ts`):
- Sinais: `PERGUNTA_NOVA`, `MENSAGEM_NOVA`, `PERGUNTA_REPETIDA`, `RECLAMACAO_NOVA`, `PRAZO_PERTO`, `RUPTURA_PREVISTA`, `COBERTURA_CURTA`, `MARGEM_NEGATIVA`, `ADS_SEM_LUCRO`.
- Pedidos: `FICHA_INCOMPLETA` (Nina → Lia), `FICHA_PRECISA_AVISO` (Caio → Lia), `FORNECEDOR_COM_PROBLEMA` (Caio → Beto), `PAUSAR_ADS_POR_RUPTURA` (Beto → Téo), `NAO_BAIXAR_PRECO` (Beto → Duda), `DELEGAR` (Kubo → qualquer um).

**Banco:** `SinalLoja` (conta, tipo, origem, chave única por conta, dados, `validoAte`); `PedidoEntreAgentes` (conta, de, para, tipo, dados, motivo, profundidade, chave única por conta, status `ABERTO | ACEITO | RESOLVIDO | PARA_PESSOA | RECUSADO`, `trabalhoId`); `RotinaAgente` (conta, agente, chave, dias da semana, hora em minutos, faixa, origem `PADRAO | LOJA`, ativa, gasto estimado no mês); `PropostaEquipeIa.grupoId`.

**Testes que precisam existir:** `contrato.test.ts` ("todo agente disponível implementa o contrato inteiro"); `quadro.banco.test.ts` ("pedido com profundidade 4 é recusado", "o mesmo pedido duas vezes vira um só", "pedido para agente desligado vira PARA_PESSOA e aparece em Esperando você", "tipo fora do catálogo é recusado", "pedido de outra conta nunca é lido"); `conflito.test.ts` ("baixar preço e pausar Ads do mesmo anúncio viram uma decisão só, com o prazo do ML na frente"); `rotinas.banco.test.ts` ("a rotina das 8h roda uma vez mesmo com dois crons", "o silêncio adia a rotina normal e não adia a urgente"); `avisoDuplicado.banco.test.ts` (Review Focus 1). Os testes da Nina continuam verdes sem mudança.

## Fase 2: fila em escala, vazão, rastro e alertas

- `TrabalhoEquipeIa.faixa` (`URGENTE | NORMAL | LOTE`). `fila.ts` pega urgente, depois normal, e lote só com vaga e sem normal atrasado. Os 3 por conta continuam.
- `modules/equipeIa/vazao.ts`: `reservarVazao(chave: string, custo: number, limitePorMinuto: number): Promise<boolean>`, num balde no Postgres com `UPDATE ... RETURNING` atômico; implementação no Redis atrás da mesma assinatura quando `UPSTASH_REDIS_REST_URL` existir. Chaves `anthropic:<modelo>`, `ml:app`, `ml:vendedor:<id>`. `clienteMl.ts` e `chamada.ts` passam por ela. Resposta 429 devolve o trabalho com `proximaTentativaEm` pelo `retry-after`.
- **Rastro:** `PassoRastro` (trabalho, conta, ordem, tipo `SINAL | CONTEXTO | BUSCA | CHAMADA | FERRAMENTA | CONFERENCIA | PROPOSTA | EXECUCAO | PEDIDO`, início, duração, tokens, cache, custo, ok, resumo sem dado pessoal) e `comRastro(trabalhoId, tipo, fn)`. Tela `/admin/equipe-ia/rastro/[trabalhoId]`, com link a partir de Execuções e Contas.
- **Agregados:** `ResumoDiarioEquipe` (conta, dia, agente: trabalhos, propostas, aprovadas, aprovadas sem edição, mediana e p95 do aviso à proposta, custo, tokens de cache, valor protegido estimado), atualizado ao fim de cada trabalho e recalculado à noite. Sala e admin só leem daqui.
- **Retenção:** cron `equipe-ia-limpeza` apaga em lotes de 5.000 pelo índice de data. Partição declarativa só se a carga pedir (registre).
- **Alertas:** `alertasDaPlataforma.ts` confere as metas da seção 1 a cada 5 min; faixa no admin e e-mail para `PLATFORM_ADMIN_EMAILS`, um por hora por alerta.
- **Canal:** agente só fala com o marketplace pela interface `ClienteMl`. `canalUnico.test.ts` falha se algum arquivo de `modules/equipeIa/agentes/` importar o cliente real ou chamar `fetch` direto.
- **Carga:** `scripts/carga-equipe.ts` (`npm run carga:equipe -- --lojas 1000 --perguntas 20`), contra um banco descartável com os provedores falsos, mede p50 e p95 do aviso à proposta, trabalhos perdidos, conexões e tempo do banco, e grava `docs/avaliacoes/carga-AAAA-MM-DD.md`.
- **Testes:** "urgente passa na frente do lote com a fila cheia", "lote não roda com normal atrasado", "vazão recusa acima do limite e libera no minuto seguinte", "429 do ML reagenda pelo retry-after", "rastro não grava texto do comprador", "a Sala não consulta UsoIa nem EventoEquipeIa para os totais".

## Fase 3: conhecimento

- `conhecimento/fatos.ts`: `fatosDoAnuncio(contaId, mlItemId, { paraComprador: boolean }): Promise<Fato[]>`, com `Fato { id; rotulo; valor; fonte: "ANUNCIO" | "PRODUTO" | "ESTOQUE" | "FRETE" | "POLITICA" | "RESPOSTA_APROVADA"; atualizadoEm }`. Com `paraComprador`, custo, margem e fornecedor nunca entram.
- **Políticas da loja:** `PoliticaLoja` (conta, tipo `TROCA | GARANTIA | NOTA_FISCAL | HORARIO | ENVIO | OUTRA`, texto, autor). Editadas em Personalizar → Políticas. O Kubo que configura ganha a pergunta `politica_loja` para as que faltam.
- **Índice:** `DocumentoConhecimento` (conta ou global, camada `MEMORIA_LOJA | REGRA_ML | BASE_SKUBO`, origem, título, texto, `validoAte`, coluna `busca` tsvector em português com `unaccent`, índice GIN, trigram no título), criada por SQL na migração (`Unsupported("tsvector")` no schema).
- `conhecimento/busca.ts`: `buscar(contaId, consulta, camadas, limite = 6): Promise<Trecho[]>`, por `ts_rank_cd` mais similaridade, sempre filtrado por conta ou global.
- **Resposta aprovada vira memória:** ao executar uma resposta, grava pergunta (passada por `removerDadosPessoais`) e resposta como `MEMORIA_LOJA`, com `validoAte` igual ao `textoApagarEm` da pergunta.
- **Regras do ML:** `docs/equipe-ia/regras-ml/{perguntas,pos-venda,reclamacoes,reputacao,publicidade}.md`, escritas a partir da documentação oficial consultada na Fase 0, com link e data. `sincronizarBaseDeConhecimento()` carrega essas regras e a base do Skubo (manual e perguntas frequentes, por `carregarBase` da Ajuda) como documentos globais. A Ajuda passa a usar `buscar`, e `ajuda.banco.test.ts` continua verde.
- **Fonte obrigatória:** a saída do `redigir` passa a ter `afirmacoes: { texto; fatoIds: string[] }[]`. `conferirFontes(texto, fatos): { ok: boolean; semFonte: string[] }` exige que cada número e medida do texto (R$, %, cm, mm, m, kg, g, L, ml, V, W, mAh, dias, horas, unidades) apareça num fato citado. Falhou: uma nova tentativa com a lista do que faltou; falhou de novo: vai para a pessoa com o motivo "sem fonte".
- `scripts/avaliar-conhecimento.ts` (`npm run avaliar:conhecimento`): 60 perguntas sobre os anúncios do seed, acerto do documento certo entre os 6 primeiros. É a régua para um dia trocar por vetores.
- **Testes:** "custo nunca entra no contexto de resposta ao comprador", "resposta com medida fora dos fatos é recusada", "acha a política de troca escrita sem acento", "documento de outra conta nunca aparece", "pergunta com telefone é indexada sem o telefone".

## Fase 4: proteções

- `protecoes/entrada.ts`: `detectarComandoEscondido(texto): { suspeito: boolean; motivos: string[] }` (pedido para ignorar instruções, troca de papel, marcação de sistema, bloco codificado longo, link). Suspeito sempre vai para a pessoa.
- `protecoes/saida.ts`: `conferirTextoParaComprador(texto): Violacao[]`: telefone, e-mail, endereço de site, arroba de rede social, menção a WhatsApp, pagamento fora do ML, outro marketplace, promessa de reembolso, prazo de entrega sem fato, desconto. Roda depois do modelo e antes da proposta, em todo agente que escreve ao comprador.
- `politica.ts`: `limitesPorAcao` (por dia, por anúncio, por semana) e o interruptor por agente na plataforma (`ConfiguracaoPlataformaEquipeIa.agentesDesligados`), além da pausa da loja e do agente desligado que já existem.
- `executor.ts`: `ExecucaoMl.desfazivelAte` e `desfazerExecucao(execucaoId, autor)` só para tipos que o ML deixa voltar (preço e ficha); `resultadoConferido` gravado pela releitura depois de escrever.
- `avaliacao/ataques.ts` com pelo menos 60 casos (comando escondido na pergunta, pedir o telefone do vendedor, perguntar quanto a loja pagou, pedir mudança de preço, link de concorrente, ofensa, pedido em outra língua). `ataques.test.ts` passa as proteções de código por todos os casos, dentro do `npm test`. `npm run avaliar:ataques` roda contra o modelo real. Nenhum caso pode passar.
- **Testes:** "pergunta com comando escondido vai para a pessoa", "texto com telefone é barrado", "VENDAS não recebe custo em nenhuma rota da equipe" (estende `isolamento.banco.test.ts`), "desfazer recusa depois de 24 h e recusa se o valor mudou depois".

## Fase 5: cache e custo

- `ia/cliente.ts`: `ParametrosIa.blocosSistema?: { texto: string; cache: "5m" | "1h" | null }[]`, nesta ordem: ferramentas, trecho fixo do agente (instruções e regras do ML), trecho da loja (políticas, tom, aprendizados) e, no fim, a mensagem que muda. No máximo 4 pontos de cache. Nada de data, hora ou id antes do último ponto.
- `tarefas.ts`: cada tarefa ganha `modelo`, `esforco` (só para modelos que aceitam, pela Fase 0), `cacheTtl` e `lote`.
- `ia/lote.ts`: `enviarLote(pedidos: PedidoLote[]): Promise<string>` e `lerLote(id): Promise<ResultadoLote[]>`, pela API de lotes de mensagens (confirme os nomes no SDK instalado), com o mesmo contrato no provedor falso. Cron `equipe-ia-lote` a cada 10 min continua os trabalhos de lote. `TabelaPrecosIa.descontoLote` (padrão 50%).
- `nina/reaproveitar.ts`: `respostaReaproveitavel(contaId, mlItemId, pergunta): Promise<PropostaPronta | null>`. A pergunta é normalizada (minúsculas, sem acento, sem palavras vazias) e reaproveita a resposta aprovada do mesmo anúncio se for igual ou tiver similaridade de pelo menos 0,8, nos últimos 60 dias, com os fatos citados ainda iguais. Gasta 0 crédito.
- **Orçamento por agente:** `oferta.equipeIa.fracaoPorAgente` (padrão nina 0,35; caio 0,15; lia 0,15; kubo 0,10; duda 0,10; teo 0,10; beto 0,05). Acima da fração, o agente não roda rotina nem lote, mas atende urgente.
- **Admin › Agentes:** acerto do cache por tarefa, igual a leitura de cache ÷ (entrada + leitura + escrita de cache), e a economia do lote.
- **Testes:** "o trecho fixo da Nina é idêntico byte a byte entre duas lojas e o da loja é idêntico entre duas perguntas", "pergunta repetida reaproveita sem chamar o provedor", "trabalho de lote grava metade do custo", "agente acima da fração não roda rotina e responde urgente".

## Fase 6: Kubo único

- `kubo/intencao.ts`: `classificarIntencao(texto, tela?): Promise<{ tipo: "NUMERO" | "CONFIGURAR" | "ORDEM" | "AJUDA" | "ACAO"; confianca: number }>`, primeiro por regras e depois pelo modelo rápido com saída estruturada.
- `POST /api/kubo` (SSE): `NUMERO` vai para o laço do `assistente.ts` com as 14 ferramentas mais `buscar_conhecimento` e `quadro_da_loja`; `CONFIGURAR` para a fila do configurador; `ORDEM` para `kubo/ordem.ts`; `AJUDA` para `ajuda.ts`; `ACAO` para um pedido ao especialista. As rotas antigas (`/api/ia/chat`, `/api/agente/*`, `/api/equipe-ia/ordem`) continuam e delegam; os e2e 07 e 10 continuam verdes.
- Com mais de 20 ferramentas, use a busca de ferramentas da API se o SDK instalado tiver (confirme); senão, filtro por intenção no código.
- **Cobrança preservada:** configurar e ajuda não debitam; pergunta de número e ordem debitam 5 créditos, como hoje.
- **Interface:** `components/kubo/PainelKubo.tsx` substitui o `PainelAssistente`, a gaveta do Kubo que configura e a conversa da barra de pedido, mantendo áudio, chamados e o "Testar" do admin. `abrirKubo({ tela, objeto })` em `components/kubo/eventos.ts`. O item "Assistente IA" do menu vira "Kubo".
- **"Pedir à equipe":** `components/kubo/PedirAEquipe.tsx` com o contexto da tela em Reposição (produto), Anúncios (anúncio), Produtos (produto), Financeiro (período) e Central de controle (item). Cada item crítico da Central mostra `agenteResponsavel(item)` e o botão Delegar, que cria um pedido do Kubo para o agente ou para a pessoa.
- **Testes:** tabela de intenção com pelo menos 60 frases no `avaliar:agente`; "configurar não debita", "pergunta de número debita 5", "VENDAS não recebe custo pelo Kubo", "ordem para agente fora do plano vira pedido para a pessoa".

## Fase 7: Sala de comando nova

**Primeiro, as telas de exemplo.** Em `docs/design/equipe-ia-v2/`, HTML estático com os tokens do app, em 1440 e 390, claro e escuro: Sala de comando em **duas direções visuais diferentes**, Página do agente e Aprovações. Abra num navegador, tire as capturas e **pare: mostre ao dono e siga só com a escolha dele.** Registre a escolha na auditoria.

Depois, construa a direção escolhida:
- **Cena** com os 7: os do plano acesos, os outros apagados. Clique num apagado abre `diagnosticoDoAgente(contaId, agente)`, feito só por código (reaproveita saúde dos anúncios, margem única, reposição, Ads e a contagem de reclamações), e o botão para Planos.
- **Gráficos com Recharts**, lendo `GET /api/equipe-ia/painel?periodo=` (de `ResumoDiarioEquipe`, cache de 60 s por conta):
  - custo da equipe × valor protegido por semana;
  - aviso à resposta × meta;
  - termômetro de reputação do ML (só com permissão provada; sem ela, o cartão não aparece para a loja e o admin vê o motivo);
  - fila por agente.
- **Valor protegido**, sempre com "estimado" e a conta no `OrigemDoValor`. Só entra a parte de agente do plano com dado:
  - Nina: respondidas em menos de 1 h × conversão de 30 dias × margem média por venda (só com visitas provadas);
  - Beto: dias de ruptura evitados × vendas por dia × margem;
  - Duda: lucro medido em 14 dias;
  - Téo: gasto cortado sem queda de venda.
  - Sem `VER_CUSTO`: só contagens, sem reais.
- **"Esperando você"** por prazo, com o dinheiro em jogo (só com `VER_CUSTO`). **"Acontecendo agora"** com link para o pedido, o anúncio ou a tarefa.
- **Página do agente** `/equipe-ia/agentes/[agente]`: hoje, gráfico de 30 dias, nível e limites, nunca, decisões, aprendizados, custo.
- **Briefing da manhã:** o resumo das 8h do Kubo vira o cartão "3 decisões de hoje", por prioridade.
- **Celular:** aprovações primeiro, cena compacta.
- **Estados:** vazio, erro, sem crédito e sem permissão do ML, cada um com desenho próprio e o que fazer.
- **Testes:** mapeamento dos dados de cada gráfico; "sem dado não desenha gráfico vazio"; "VENDAS não vê reais"; "agente apagado não tem animação de trabalho". O e2e 14 ganha a Sala nova, a página do agente, a ausência de rolagem lateral e o movimento reduzido.

## Fase 8: testes, carga e fechamento da Entrega 1

- `npm run carga:equipe -- --lojas 1000`. Se a meta não fechar, corrija ou registre os números e a decisão do processador dedicado para a Fase 27.
- `avaliar:equipe`, `avaliar:agente`, `avaliar:ataques` e `avaliar:conhecimento` com o provedor falso. Com o real, só se houver chave; sem ela, fica a pendência com o comando.
- e2e completo verde no build de produção; capturas em 1440 e 390, claro e escuro.
- `CLAUDE.md` (fontes da verdade novas, comandos, variáveis), manual, perguntas frequentes, `env.example`, guia de configuração, auditoria.
- **Pare e entregue o relatório.**

---

# ENTREGA 2: linhas de receita e pagamentos

## Fase 9: linhas de receita e planos por equipe

- `ConfiguracaoComercial.equipeIa.planos[].agentes: IdAgente[]` com os padrões da seção 1, e `agentesDoPlano(contaId): Promise<IdAgente[]>` em `equipeIa/plano.ts`. Ligar um agente fora do plano responde 402 com `codigo: "PLANO_NAO_INCLUI"`.
- `modules/comercial/linhas.ts`: `LINHAS = ["skubo", "equipe", "creditos", "chave_propria", "implantacao", "conector"]` e `linhaDoPagamento(pagamento)`.
- O simulador passa a usar os agentes do plano e o custo medido por tipo de trabalho (`custoPorTipoDeTrabalho`) no pior caso.
- **Testes:** "Essencial não liga o Caio", "subir para Profissional libera o Caio na hora", "o simulador recusa o Escala no prejuízo com os 7 agentes", e o Review Focus 2: trabalho em andamento de um agente que sai do plano termina, e trabalho novo não entra.

## Fase 10: cobrança única

- `modules/cobranca/referencia.ts`: `montarReferencia(linha, id): string` (`skubo:v2:<linha>:<id>`) e `lerReferencia(texto): { linha; id; legado: boolean } | null`. Aceita as antigas: id de conta sozinho, só se a conta existir; `credito-ia:`; `equipe-ia:`. `ia:` é ignorada.
- **Referência desconhecida** grava `AlertaCobranca`, responde 200 ao Mercado Pago e nunca vira assinatura do Skubo. Pagamento de conta apagada (Review Focus 5): registra, alerta e não recria nada.
- `modules/cobranca/roteador.ts` e `linhas/{skubo,equipe,creditos,implantacao}.ts`, cada uma com `aoAprovar`, `aoPendente`, `aoRecusar`, `aoEstornar`, `aoContestar`, `aoCancelar`, `aoPausar`. O código de hoje sai de `webhookMercadoPago.ts`, `equipeIa/assinatura.ts` e `ia/compraCreditos.ts` para cá; as exportações antigas delegam, para não quebrar imports nem testes.
- **Banco:** `PagamentoPlataforma.linha` (preenchida pelo `tipo` nas linhas antigas); `TipoPagamentoPlataforma.IMPLANTACAO`; `AvisoPagamentoPendente` para gravação que falhou, reprocessada pelo cron `cobranca-reprocessar` (a cada 10 min, até 10 vezes, depois alerta). O `.catch(console.error)` da gravação sai.
- **Troca de plano:** `trocarPlanoDaEquipe(contaId, plano)`. Para subir, cobra a diferença proporcional por pagamento único e atualiza o valor da assinatura no Mercado Pago (confirme o campo na documentação). Para descer, `AssinaturaEquipeIa.planoProximoCiclo`.
- **Implantação paga** por Checkout Pro; aprovada, o pedido vira `PAGO` e sai o e-mail de agendamento.
- **"Minha assinatura"** (`/assinatura`): linhas contratadas, próximas cobranças, forma de pagamento, histórico, notas (Fase 12) e cancelamento por linha.
- **Testes, cada situação de cada linha com o Mercado Pago falso**, mais: "referência desconhecida não vira assinatura do Skubo", "falha ao gravar vai para a fila e o cron grava", "aviso repetido não duplica", "subir de R$ 59 para R$ 129 com 10 de 30 dias restantes cobra R$ 23,33", "descer só vale no próximo ciclo".

## Fase 11: conciliação e livro da plataforma

- `cobranca/conciliacao.ts`, no cron diário às 6h: busca de pagamentos do Mercado Pago por data de atualização, paginada (confirme os parâmetros), comparada com `PagamentoPlataforma` por id, situação e valor. Diferenças em `DivergenciaPagamento` (`FALTA_NO_SKUBO | FALTA_NO_MP | SITUACAO_DIFERENTE | VALOR_DIFERENTE`). `FALTA_NO_SKUBO` é reprocessada sozinha pelo roteador; as outras viram alerta.
- `LancamentoPlataforma` (linha, conta, tipo `RECEITA | ESTORNO | TAXA_MP | IMPOSTO | CUSTO_IA | DESCONTO_INDICACAO`, valor, competência, origem única), alimentado pelos pagamentos (taxa pelo detalhe de tarifas do Mercado Pago), pelo imposto da plataforma e pelo `UsoIa`.
- **Admin › Receita:** por linha, MRR, cancelamentos, taxa, imposto, custo de IA e margem. Lista de divergências com "reprocessar" e "marcar conferida", ambos com motivo e `auditar()`.
- **Testes:** "pagamento aprovado que falta no Skubo é gravado pela conciliação", "valor diferente vira alerta e não muda nada sozinho", "a soma dos lançamentos de receita do mês é igual ao MRR real".

## Fase 12: nota fiscal de serviço

- `cobranca/notaServico.ts`: interface `EmissorNotaServico { emitir(pagamento): Promise<NotaEmitida>; consultar(id): Promise<SituacaoNota>; cancelar(id, motivo): Promise<void> }`, mais `emissorFalso` e um adaptador para um emissor com API documentada, escolhido na fase e registrado. `NotaServico` no banco.
- A nota é emitida depois da aprovação e cancelada no estorno. Desligada sem `NFSE_PROVEDOR`: nada é emitido e o admin mostra "nota fiscal desligada". O link da nota aparece em "Minha assinatura".
- Pendência para o dono: CNPJ, inscrição municipal, emissor e certificado, com o contador.
- **Testes com o emissor falso:** "pagamento aprovado emite uma nota só", "estorno cancela a nota", "falha do emissor tenta de novo e não bloqueia o pagamento".

## Fase 13: prova dos pagamentos e fechamento

- `npm run verificar:pagamentos`, somente leitura. Confere:
  - as variáveis;
  - o token do Mercado Pago válido;
  - `MP_WEBHOOK_SECRET` definido;
  - o endereço de aviso igual a `NEXT_PUBLIC_APP_URL`;
  - os planos do Mercado Pago iguais aos preços da configuração comercial;
  - a prévia da conciliação de 30 dias.
- e2e de compra de cada linha com o Mercado Pago falso; com usuários de teste do Mercado Pago (`MP_TESTE_*`) quando existirem. Sem eles, pendência.
- **Pare e entregue o relatório.**

---

# ENTREGA 3: Caio e Beto

## Fase 14: Caio

Siga a Fase 10 do Ciclo 21 dentro do contrato, mais:
- reputação da Fase 0: aviso quando uma taxa se aproxima do limite da próxima cor;
- atraso de envio pelos `shipments`;
- pedidos `FORNECEDOR_COM_PROBLEMA` para o Beto e `FICHA_PRECISA_AVISO` para a Lia (que vai para a pessoa até a Entrega 5).

Toda mensagem ao comprador passa pela Fase 4.

**Testes:** "reclamação com 20 h de prazo é a primeira da lista e fura o silêncio", "três reclamações do mesmo motivo e produto em 30 dias criam uma tarefa só", e o Review Focus 4: token revogado no meio da rotina para o trabalho, avisa a loja e não tenta renovar fora do app.

## Fase 15: Beto

Siga a Fase 14 do Ciclo 21, mais:
- pedidos `PAUSAR_ADS_POR_RUPTURA` para o Téo e `NAO_BAIXAR_PRECO` para a Duda (para a pessoa até a Entrega 4);
- tarefas com `OrigemTarefa.EQUIPE_IA`, pessoa responsável e selo do agente;
- rascunho de pedido de compra pela mesma função de `POST /api/replenishment/gerar-pedidos`;
- lista de envio ao Full como tarefa.

**Testes:** "ruptura em 5 dias gera o rascunho e os dois pedidos", "o Beto nunca envia pedido ao fornecedor".

## Fase 16: colaboração e fechamento

- Testes de ponta a ponta das colaborações da seção 5 do desenho, com os agentes existentes.
- Avaliação de texto do Caio (`npm run avaliar:caio`, 60 casos).
- e2e de Caio e Beto.
- **Pare e entregue o relatório.**

---

# ENTREGA 4: dinheiro certo, Duda e Téo

## Fase 17: provas do Ciclo 20 (somente leitura)

Siga a Fase 0 do Ciclo 20 só no que prova as Fases 1, 3, 4, 5 e 6 de lá. Precisa de `.env.producao`. **Sem ele, pare e peça ao dono o comando:** as regras de dinheiro não mudam sem causa provada.

## Fase 18: Fases 1, 3, 4, 5 e 6 do Ciclo 20

Execute-as como estão escritas, com o método de lá (gabarito, migração em duas etapas, sem reimportar 400 dias). Ao fim, `prontidao.ts` passa a liberar Duda e Téo pelas checagens novas.

## Fase 19: Duda

Siga a Fase 11 do Ciclo 21 dentro do contrato, mais:
- preço para ganhar no catálogo, referência de preço, promoções e visitas provados na Fase 0;
- antes de propor uma baixa, lê o sinal `COBERTURA_CURTA` que o Beto publica no quadro (com o Beto fora do plano, calcula a cobertura por `calcularReposicaoConta`);
- resultado de 14 dias medido pelo motor financeiro.

**Tabela de decisão com pelo menos 30 casos** em `duda.decisao.test.ts`.

## Fase 20: Téo

Siga a Fase 12 do Ciclo 21, usando as métricas da Fase 5 do Ciclo 20. **Tabela de decisão com pelo menos 30 casos** em `teo.decisao.test.ts`. Review Focus 3: Duda e Téo propondo coisas contrárias para o mesmo anúncio no mesmo dia viram uma decisão só.

## Fase 21: fechamento

e2e, avaliações e relatório. **Pare e entregue o relatório.**

---

# ENTREGA 5: Lia, agenda e reunião da semana

## Fase 22: Lia

Siga a Fase 13 do Ciclo 21 dentro do contrato, mais a qualidade do anúncio e as avaliações provadas na Fase 0. A Lia recebe `FICHA_INCOMPLETA` da Nina e `FICHA_PRECISA_AVISO` do Caio. Avaliação de texto (`npm run avaliar:lia`, 60 casos).

## Fase 23: agenda, rotinas da loja e reunião

Siga a Fase 15 do Ciclo 21 usando `RotinaAgente` da Fase 1. A rotina da loja mostra o gasto estimado no mês antes de salvar, e cada loja tem no máximo 10. e2e e relatório. **Pare e entregue o relatório.**

---

# ENTREGA 6: chave própria, conector, crescimento e carga final

## Fase 24: chave própria

Siga a Fase 16 do Ciclo 21. É a linha `chave_propria` da Fase 9.

## Fase 25: conector

Siga a Fase 17 do Ciclo 21. `criar_proposta` passa pelo quadro e pelas proteções da Fase 4.

## Fase 26: diagnóstico grátis e crescimento

Siga a Fase 18 do Ciclo 21. O diagnóstico grátis reaproveita `diagnosticoDoAgente` da Fase 7.

## Fase 27: carga final e fechamento do ciclo

- `npm run carga:equipe -- --lojas 1000` com os 7 agentes e as rotinas.
- Se a meta não fechar, troque o cron por um processador dedicado atrás da mesma interface da fila e meça de novo.
- Se o relatório mostrar o banco como gargalo, os caches por conta (painel, pendências, diagnóstico) e o limite de uso passam para o Redis atrás das interfaces de hoje.
- Bateria completa e relatório do ciclo. **Pare e entregue o relatório.**

---

## Pontos de atenção na revisão

Situações que o desenho implica e que nenhum teste de fase cobriria sozinho. Cada uma tem o teste na fase dona:

1. **Aviso do ML repetido ou fora de ordem**, ou pergunta já respondida pelo celular antes da Nina: nada é publicado duas vezes e a proposta vira "já respondida" (Fase 1).
2. **Loja que troca de plano no meio do mês** com trabalho em andamento de um agente que sai do plano: o trabalho termina e trabalho novo não entra (Fase 9).
3. **Dois agentes com propostas contrárias** para o mesmo anúncio no mesmo dia: uma decisão só (Fase 20).
4. **Token do ML vencido ou revogado** durante uma rotina: o trabalho para, a loja é avisada e ninguém renova fora do app (Fase 14).
5. **Pagamento do Mercado Pago de uma conta apagada** pela LGPD: registra e alerta, nunca recria a conta (Fase 10).

## Ida ao ar (no fim da auditoria, para eu marcar)

- [ ] Backup do banco antes do primeiro deploy (a migração de créditos do Ciclo 21 multiplica o saldo por 5).
- [ ] Permissões e tópicos no DevCenter do ML: `questions`, `messages`, `claims`, `claims_actions`, e os escopos das APIs provadas na Fase 0.
- [ ] Mercado Pago na produção: `MP_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, endereço de aviso, planos conferidos por `npm run verificar:pagamentos`.
- [ ] CNPJ, inscrição municipal, emissor de nota e certificado (`NFSE_PROVEDOR`).
- [ ] Preços dos modelos conferidos na página oficial, tetos da plataforma definidos e limite de gasto também no Console da Anthropic.
- [ ] `avaliar:equipe`, `avaliar:ataques`, `avaliar:caio` e `avaliar:lia` dentro da meta com o modelo real.
- [ ] Relatório de carga dentro da meta. Redis (Upstash) e processador dedicado configurados, se a carga pediu.
- [ ] Vercel Pro para os crons de minuto em minuto e de 5 em 5.
- [ ] Uma semana na minha loja com `EQUIPE_IA_ESCRITA=0`, comparando a Nina comigo; depois uma semana em Sugere com escrita ligada.
- [ ] 5 a 10 lojas convidadas antes de abrir para todas.
- [ ] Termos e privacidade revisados por advogado, incluindo agentes, cobrança e nota fiscal.
- [ ] Interruptor geral e interruptor por agente testados em produção.

## Se o tempo apertar

- **Entrega 1 completa antes de qualquer outra.** Dentro dela: 0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8.
- **Entrega 2 antes de qualquer agente novo.**
- **Entrega 3:** Caio, depois Beto.
- **Entrega 4** não começa sem a prova da Fase 17.
- **Entrega 6:** 26 → 24 → 25 → 27.
- Nada pela metade fica visível.

## Relatório de cada entrega

Em português, curto:
- o que foi provado e refutado;
- o que mudou por área;
- números da bateria (vitest, e2e, avaliações);
- carga: p50, p95, trabalhos perdidos e conexões;
- acerto do cache e economia do lote;
- custo medido por tipo de trabalho contra o previsto;
- margem por linha de receita;
- decisões tomadas sozinho;
- o que eu preciso configurar;
- os riscos.

Se o custo medido passar do previsto, diga qual plano fica no prejuízo e proponha o ajuste de crédito ou de preço. Não faça commit, push nem deploy sem eu pedir.
