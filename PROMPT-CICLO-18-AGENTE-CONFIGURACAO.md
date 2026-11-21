# Ciclo 18: agente de configuração e suporte (Kubo) + gestão no admin + texto sem cara de IA

> Cole este arquivo inteiro no Claude Code, na raiz do repositório `estoque-api`. Execute do começo ao fim sem perguntas. Quando houver dúvida, escolha a opção mais segura, registre a decisão em `docs/AUDITORIA-CICLO-18.md` e siga. O desenho aprovado está em `docs/superpowers/specs/2026-11-19-agente-configuracao-design.md`: leia antes de tudo.

---

## 0. Objetivo, decisões e regras

O cliente novo desiste porque não sabe o que preencher nem onde. O Skubo já sabe o que falta em cada loja. Este ciclo entrega um avatar (nome padrão **Kubo**, editável) que aparece no meio da tela, pergunta uma coisa por vez, aceita resposta por botão, texto ou áudio, mostra o que vai gravar, grava com confirmação e tira dúvidas de uso. Sucesso: a loja chega a 100% configurada durante o teste de 7 dias sem o cliente abrir as telas de cadastro.

### Decisões do dono (não reabra)
- **Abordagem A:** o código monta a fila de perguntas; regras locais e, só se precisar, o modelo rápido interpretam a resposta; o cliente confirma; o sistema grava.
- **Grava só no Skubo.** Nada vai para Bling ou Mercado Livre.
- Avatar no centro da tela, atendendo por chat; resposta por texto ou áudio.
- Gestão completa em `/admin` (aba Agente), acessível só pela conta **leapstore** por enquanto, pronta para subdomínio (`ADMIN_HOST` já existe).
- Retirar do software os travessões e as frases típicas de IA.

### Leia antes de escrever código
1. `CLAUDE.md`, `docs/AUDITORIA-CICLO-15.md`, `-16.md`, `-17.md`, o desenho acima.
2. O que falta: `src/lib/pendencias.ts` (códigos `SEM_CUSTO`, `SEM_FORNECEDOR`, `SEM_FORNECEDOR_PRINCIPAL`, `SEM_PRECO`, `SEM_FRETE`, `SEM_TARIFA`, `SEM_PRAZO_FORNECEDOR`, `MARGEM_NEGATIVA`, `ESTOQUE_DIVERGENTE`, `VENDA_INCOMPLETA`, `SEM_EAN`, `SEM_VINCULO_ML`), `src/services/pendenciasService.ts`, `src/modules/onboarding/etapas.ts`, `src/modules/controle/diagnostico.ts`, `src/modules/catalogo/sugestoes.ts` (`sugerirVinculos`), `src/modules/catalogo/vinculos.ts`, `src/modules/catalogo/listaProdutos.ts`.
3. Onde se grava hoje: `src/app/api/produtos/route.ts` (POST/PUT), `src/app/api/produtos/[id]/route.ts`, `src/app/api/produto-fornecedor/route.ts`, `src/app/api/fornecedores/route.ts`, `src/app/api/kits/route.ts`, `src/app/api/configuracoes-gerais/route.ts`, `src/app/api/replenishment/config/route.ts`, `src/app/api/produtos/importar-custos/route.ts`, `src/lib/custo.ts`, `preencherCustoDasVendasSemCusto` em `modules/financeiro/ingestao/sincronizador.ts`, recorrências em `modules/financeiro/lancamentos/recorrencias.ts`.
4. IA: `src/modules/ia/cliente.ts` (saída estruturada por `output_config.format`, `modeloRapido()`), `config.ts`, `uso.ts`, `consumo.ts`, `creditos.ts`, `seguranca.ts`, `assistente.ts`, `ferramentas/*`, `src/components/ia/AssistenteIa.tsx`, `src/app/DashboardWrapper.tsx`.
5. Admin: `src/components/admin/AdminShell.tsx`, `src/modules/admin/auditoria.ts` (`auditar()`), `src/app/api/admin/__tests__/auditoriaObrigatoria.test.ts`, `src/lib/adminPlataforma.ts`.
6. `prisma/schema.prisma` (`Produto`, `Fornecedor`, `ProdutoFornecedor`, `ConfiguracaoGeral`, `UsoIa`, `RecursoIa`, `CustoOrigem`, `PrecoOrigem`).

### Regras de engenharia
- Sem comentários no código. O porquê vai para `docs/`.
- Dado de negócio sempre por `user.contaId`; `user.id` para autoria, rate limit e preferências.
- Dinheiro em centavos; reais só na borda.
- Toda gravação feita pelo agente passa pelos **mesmos serviços** que as telas usam (Fase 1). Nenhuma escrita direta no Prisma a partir do módulo do agente.
- O agente **nunca sobrescreve um valor preenchido** sem mostrar o valor atual e receber confirmação explícita.
- Toda gravação do agente guarda o antes e o depois e pode ser desfeita.
- Nenhum texto visível ao usuário (telas, e-mails, respostas de modelo) com travessão (`—`, `–`, ` -- `) ou com as frases proibidas da Fase 9.
- Uma migração por fase que mexe no banco (`20261119xxxxxx_ciclo18_<fase>`), com `prisma migrate diff` vazio contra um Postgres descartável.
- Ao fim de cada fase: `npx tsc --noEmit`, `npm run lint`, `npm test` verdes.
- Responsivo (1440, 1366, 390), claro e escuro. Não faça commit nem push.

---

## Fase 0: acesso ao admin só para a conta leapstore

- Descubra o e-mail da conta leapstore: procure em `User` por e-mail ou nome contendo `leapstore` (cópia do banco de produção, se houver, ou o banco de desenvolvimento). Se houver mais de um ou nenhum, **pare esta fase**, registre na auditoria e siga para a Fase 1.
- Não grave e-mail no código. A regra continua sendo `PLATFORM_ADMIN_EMAILS`. Escreva no `docs/GUIA-DE-CONFIGURACAO.md` e no relatório final o valor exato a colocar na Vercel (só o e-mail da leapstore) e confirme que `src/app/admin/layout.tsx` e `verifyAdminPlataforma` continuam recusando qualquer outro.
- Teste: um usuário fora da lista recebe 404 em `/admin/agente` e 403 em `/api/admin/agente/*`.

---

## Fase 1: serviços de cadastro compartilhados

Hoje a regra de gravar produto, custo, preço, fornecedor e configuração mora dentro das rotas. Extraia para `src/modules/cadastro/` sem mudar comportamento:

- `produtos.ts`: `definirCustoManual(contexto, produtoId, centavos)` (grava `custoMedio`, `custoOrigem = MANUAL`, `custoAtualizadoEm`, chama `preencherCustoDasVendasSemCusto`), `definirPrecoVenda` (`precoOrigem = MANUAL`), `definirEan` (valida dígito verificador GTIN-8/12/13/14 e unicidade na conta), `definirCustoEmbalagem`, `criarProdutoSimples` (nome, SKU único na conta, custo e preço opcionais), `definirEstoqueSeguranca`.
- `fornecedores.ts`: `buscarOuCriarFornecedor(contexto, nome, cnpj?)` (com busca aproximada por nome usando `fuse.js`, já instalado, e por CNPJ), `vincularFornecedor(contexto, produtoId, { fornecedorId, precoCentavos, multiplicador, prazoEntregaDias?, codigoNoFornecedor?, principal? })`, `definirPrincipal`, `definirPrazo`.
- `conta.ts`: `definirImpostos` (alíquota e regime), `definirModoFaturamento`, `definirMetaMensal`, `definirPrazoPadrao` (`avgDeliveryDaysPadrao`), `definirCustoEnvioFlex`, `criarDespesaFixa` (usa o serviço de recorrências existente), `definirNomeLoja`.
- Cada função recebe `ContextoCadastro { contaId, userId, papel, origem: "TELA" | "AGENTE" | "IMPORTACAO" }`, exige a mesma permissão que a rota exige hoje e devolve `{ antes, depois }` dos campos tocados.
- As rotas passam a chamar esses serviços. Os testes de rota existentes têm que continuar passando sem mudança de expectativa; escreva testes unitários novos para cada serviço.

---

## Fase 2: catálogo de perguntas e fila

### Modelo
- `TipoPerguntaConfiguracao` vive no código (`src/modules/agente/perguntas/`), um arquivo por tipo. Cada tipo define: `chave`, `papeis` que podem responder, `gerar(contexto)` (lista de perguntas concretas a partir de pendências e etapas), `texto(pergunta)` (lê o template editável do banco, Fase 7), `botoes(pergunta)` (respostas prontas), `esquemaCampos` (zod), `interpretarPorRegra(texto, pergunta)`, `aplicar(contexto, pergunta, campos)` (chama Fase 1) e `peso` de impacto.
- Tipos da primeira versão:

| Chave | Origem | Pergunta (exemplo) | Botões prontos | Grava |
|---|---|---|---|---|
| `impostos` | etapa Impostos | Qual a sua alíquota de imposto sobre a venda? | Simples 4%, 6%, 8%, "Não sei" | `ConfiguracaoGeral` |
| `custo` | `SEM_CUSTO` | O {produto} vendeu {n} vezes em 30 dias e está sem custo. Quanto você paga em cada um? | último preço de pedido de compra, preço do fornecedor no Bling, "Não sei" | custo manual |
| `fornecedor` | `SEM_FORNECEDOR` | De quem você compra o {produto}? | fornecedores mais usados da conta, "Mesmo do anterior" | vínculo produto-fornecedor |
| `fornecedor-lote` | vários `SEM_FORNECEDOR` com mesma marca/categoria | Estes {n} produtos são todos da {fornecedor}? | marcar todos, desmarcar alguns | vínculos em lote |
| `principal` | `SEM_FORNECEDOR_PRINCIPAL` | Qual destes é o fornecedor principal do {produto}? | os vinculados | `principal = true` |
| `prazo` | `SEM_PRAZO_FORNECEDOR` | Quantos dias a {fornecedor} leva para entregar? | 3, 7, 15, 30 | prazo (todos os produtos daquele fornecedor sem prazo, se o cliente confirmar) |
| `preco` | `SEM_PRECO` | Por quanto você vende o {produto} fora do Mercado Livre? | preço do anúncio ML, "Só vendo no ML" | preço de venda |
| `ean` | `SEM_EAN` | Qual o código de barras do {produto}? | "Não tem" | EAN validado |
| `vinculo` | `SEM_VINCULO_ML` | O anúncio "{titulo}" é qual produto? | sugestões de `sugerirVinculos` com confiança, "Nenhum: cadastrar novo" | vínculo pelo `modules/catalogo/vinculos.ts`; "cadastrar novo" cria produto com nome e SKU do anúncio |
| `produto-faltando` | venda/anúncio sem produto | Este anúncio vende um produto que não está cadastrado. Cadastro como "{titulo}" com SKU {sku}? | Sim, Mudar nome, Não | `criarProdutoSimples` + vínculo |
| `prazo-padrao` | etapa reposição | Quando não sei o prazo do fornecedor, uso quantos dias? | 7, 15, 30 | `avgDeliveryDaysPadrao` |
| `despesas-fixas` | etapa Despesas | Quais contas fixas a loja paga todo mês? (aluguel, salários, sistemas) | "Pular por agora" | recorrências |
| `meta` | etapa Meta | Quanto você quer faturar por mês? | "Pular" | meta |
| `margem-negativa` | `MARGEM_NEGATIVA` | O {produto} está saindo com prejuízo de R$ {x} por venda. O custo de R$ {c} está certo? | "Está certo", "Corrigir custo" | nada ou custo |

- Pendências que o agente **não grava**, mas resolve com ação: `SEM_FRETE`/`SEM_TARIFA` (botão "Sincronizar anúncios agora"), `ESTOQUE_DIVERGENTE` (explica e abre a tela de ajuste), integrações ML e Bling (botão que abre a conexão), `VENDA_INCOMPLETA` (explica).

### Fila
- `src/modules/agente/fila.ts`: `montarFila(contexto, agora)` junta as perguntas de todos os tipos que o papel do usuário pode responder, remove as puladas ainda vigentes, e ordena por `prioridade = peso do tipo × relevância`, onde relevância de produto = faturamento de 90 dias do produto (mesma fonte da lista de Produtos; kit conta no componente) normalizado, e de conta = fixo alto para impostos. Devolve no máximo 30 por vez e o **percentual de configuração** da loja (pendências críticas e etapas obrigatórias resolvidas ÷ total, com pesos), que vira a barra "Loja 64%".
- Cache por conta de 60 s (o mesmo padrão de `withUserCache`), invalidado a cada gravação do agente.
- Nunca pergunte duas vezes a mesma coisa na mesma sessão. "Não sei, pular" esconde a pergunta por 7 dias (`PuloConfiguracao`).

---

## Fase 3: interpretar a resposta gastando o mínimo

Ordem fixa, parando no primeiro que resolver:

1. **Botão:** campos já vêm prontos. Zero modelo.
2. **Regras locais** (`src/modules/agente/interpretacao/regras.ts`): dinheiro (`12`, `12,40`, `R$ 12`, `doze reais`, `uns 12`), "caixa com 12 a 120" (preço por caixa e multiplicador), dias (`10 dias`, `uma semana`, `15d`), percentual (`6%`, `seis por cento`), EAN (8 a 14 dígitos com dígito verificador), sim/não/pular, nome de fornecedor que bate com um existente (busca aproximada com nota mínima). Cada regra devolve campos e uma confiança. Confiança alta resolve sem modelo.
3. **Modelo rápido** (`modeloRapido()`), uma chamada, sem histórico de conversa, com saída estruturada (`formato` em `cliente.ts`, o mesmo mecanismo da análise da Central). Entrada mínima: a pergunta, o produto (nome, SKU), os campos do tipo com unidades, os 20 fornecedores mais usados da conta e o texto do cliente. `max_tokens` 300. Saída: `{ intencao: "RESPOSTA" | "DUVIDA" | "PULAR" | "OUTRO", campos, confianca, faltando: string[] }`. Se faltar campo obrigatório, o agente pergunta só o que falta.
4. `intencao = DUVIDA` desvia para o modo Ajuda (Fase 5) e depois volta para a pergunta.

- Toda chamada registra `UsoIa` com recursos novos `AGENTE_INTERPRETACAO`, `AGENTE_SUPORTE`, `AGENTE_TRANSCRICAO`. Esses recursos **não descontam créditos do cliente**; ficam sob um limite de segurança por conta (`agenteLimiteDiario`, padrão 200 chamadas/dia) e por usuário (rate limit 60/10 min).
- Teste de tabela com pelo menos 60 frases reais de vendedor ("uns 12 conto", "compro da norte por 120 a caixa com 10", "chega em uma semana", "6 e meio por cento", "não faço ideia") cobrindo regras e o caminho do modelo com provedor falso.

---

## Fase 4: confirmar, gravar e desfazer

- Modelos:
  - `SessaoAgente` (`id`, `contaId`, `userId`, `iniciadaEm`, `ultimaAtividadeEm`, `concluidaEm?`, `origem` AUTOMATICA|BOLHA|BOTAO_TELA|ADMIN, `percentualInicial`, `percentualFinal?`).
  - `MensagemAgente` (`sessaoId`, `autor` AGENTE|CLIENTE|SISTEMA, `tipo` TEXTO|PERGUNTA|CONFIRMACAO|RESULTADO|AJUDA, `conteudo`, `canal` BOTAO|TEXTO|AUDIO|null, `perguntaChave?`, `createdAt`).
  - `AlteracaoAgente` (`id`, `sessaoId`, `contaId`, `userId`, `perguntaChave`, `alvoTipo`, `alvoId`, `antes Json`, `depois Json`, `interpretadoPor` BOTAO|REGRA|MODELO, `confianca`, `status` PROPOSTA|APLICADA|DESCARTADA|DESFEITA, `aplicadaEm?`, `desfeitaEm?`, `desfeitaPor?`).
  - `PuloConfiguracao` (`contaId`, `perguntaChave`, `ate`, único por conta e chave).
- Fluxo: interpretação gera `AlteracaoAgente` PROPOSTA e o cartão "Vou salvar" com cada campo `antes → depois` (vazio aparece como "vazio"). **Confirmar** aplica pelo serviço da Fase 1 dentro de transação e marca APLICADA; **Corrigir** abre os campos para edição no próprio cartão; **Pular** grava `PuloConfiguracao`.
- Valor existente: se o campo já tem valor diferente, o cartão destaca em amarelo "Hoje está R$ 14,90. Trocar?" e o botão padrão é **Manter**.
- Valores fora do esperado (custo maior que o preço de venda, custo 10× diferente do último pedido de compra, prazo acima de 120 dias) mostram um aviso no cartão e exigem confirmação extra.
- **Desfazer:** cada mensagem de resultado tem "Desfazer" enquanto a sessão estiver aberta; desfazer restaura `antes` pelo mesmo serviço (com nova checagem: se o valor mudou depois por outra via, não desfaz e avisa).
- Ao confirmar, o agente já mostra a próxima pergunta. Ao zerar a fila: tela de conclusão com a barra em 100%, confete (`canvas-confetti`, já instalado) e o bônus de perguntas de IA configurado no admin (lote `BONUS_ADMIN`, idempotente por conta).

---

## Fase 5: modo Ajuda (suporte)

- Base de conhecimento: `docs/MANUAL-DO-USUARIO.md` + novo `docs/ajuda/perguntas-frequentes.md` (escreva 40 perguntas reais de configuração e uso, com respostas curtas e o caminho na tela) + entradas editáveis no admin (`ArtigoAjuda`: `pergunta`, `resposta`, `tags`, `ativo`, `atualizadoPor`).
- Resposta com o modelo rápido, a base inteira num bloco de sistema com `cache_control` (o cache barateia a leitura), sem ferramentas, `max_tokens` 500. Responde curto, com o caminho exato na tela e, quando fizer sentido, um botão "Ir para a tela".
- Se a base não cobre: o agente diz que vai passar para a equipe e oferece **Falar com uma pessoa**, que cria `ChamadoSuporte` (`contaId`, `userId`, `assunto`, `mensagens` da sessão relevantes, `status` ABERTO|RESPONDIDO|FECHADO, `respostaAdmin?`, `respondidoEm?`), avisa o admin por e-mail (infra do Ciclo 16) e mostra ao cliente "Recebemos. A resposta chega aqui e no seu e-mail.". A resposta do admin aparece na conversa, como notificação e por e-mail.
- Limite: 30 respostas de ajuda por conta por dia; depois disso oferece direto o chamado.
- O assistente de análise do Ciclo 15 continua igual e é a terceira aba do avatar ("Perguntar sobre a loja"), com créditos.

---

## Fase 6: o avatar e a interface do cliente

- `src/components/agente/AvatarKubo.tsx`: SVG animado a partir do cubo da marca (`public/brand/skubo`), estados `parado`, `ouvindo`, `pensando`, `falando`, `comemorando` (CSS, respeitando `prefers-reduced-motion`). Se o admin subir uma imagem própria, usa a imagem com os mesmos estados por aro e pulso.
- `src/components/agente/AgenteConfiguracao.tsx`: modal centralizado (Radix Dialog, largura 560 px no desktop, tela cheia no celular com o campo fixo acima do teclado), com:
  - topo: avatar, nome, barra "Loja 64% configurada", botão fechar;
  - abas: **Configurar**, **Ajuda**, **Perguntar sobre a loja**;
  - conversa com bolhas; perguntas com botões; cartão "Vou salvar"; resultados com "Desfazer";
  - rodapé: campo de texto, botão de microfone, enviar, e "Continuar depois".
- **Áudio** (`src/components/agente/Microfone.tsx` + `src/modules/agente/transcricao.ts`):
  - Se o navegador tiver reconhecimento de fala (`SpeechRecognition`/`webkitSpeechRecognition`), usa em `pt-BR`, mostra o texto aparecendo e envia ao soltar. Custo zero.
  - Senão, grava com `MediaRecorder` (até 60 s, opus/webm ou mp4 no Safari), envia para `POST /api/agente/transcrever`, que chama o provedor de `STT_PROVEDOR` (`elevenlabs` ou `openai`, chaves `ELEVENLABS_API_KEY`/`OPENAI_API_KEY`; confira o endpoint e o modelo atual na documentação de cada um antes de escrever) e devolve o texto. Sem provedor configurado, o botão some nesses navegadores.
  - O áudio não é salvo em lugar nenhum; só a transcrição entra como mensagem, com o canal `AUDIO`.
  - O cliente sempre vê o texto transcrito e pode corrigir antes de enviar.
- **Quando abre:**
  - sozinho no primeiro acesso depois do cadastro (depois do tour, se houver);
  - sozinho no máximo uma vez por dia por usuário enquanto existir pergunta crítica para o papel dele, nunca nos primeiros 8 s da página, nunca por cima de outro modal, e nunca em `/assinatura`, `/admin` ou telas de OAuth;
  - pelo avatar flutuante (canto inferior esquerdo, com o número de pendências; o botão do assistente do Ciclo 15 vira este mesmo avatar);
  - por botões "Resolver com o Kubo" em `/comecar`, nos itens da `/controle`, nas pendências de Produtos e no aviso de "sem custo" da Reposição, abrindo já na pergunta daquele item.
  - "Não mostrar sozinho" nas preferências do usuário em `/perfil`.
- Rotas (todas com `verifyUserAtivo`, zod, rate limit): `GET /api/agente/estado` (percentual, contagem, próxima pergunta), `POST /api/agente/sessao`, `POST /api/agente/responder` (`{ sessaoId, perguntaChave, botao? | texto?, canal }` → interpretação + cartão), `POST /api/agente/confirmar`, `POST /api/agente/corrigir`, `POST /api/agente/pular`, `POST /api/agente/desfazer`, `POST /api/agente/ajuda`, `POST /api/agente/chamado`, `POST /api/agente/transcrever`, `POST /api/agente/nfe`.

---

## Fase 7: atalho pelo XML da nota fiscal de compra

- No modal (aba Configurar) e em Produtos: "Tenho a nota de compra (XML)". Upload de um ou vários XML de NF-e (até 20 por vez, 2 MB cada).
- Parser determinístico em `src/modules/agente/nfe.ts` (sem IA): emitente (`CNPJ`, `xNome`) → `buscarOuCriarFornecedor`; para cada `det/prod`: `cProd` (código no fornecedor), `xProd`, `cEAN`/`cEANTrib`, `uCom`, `qCom`, `vUnCom`, `vProd`. Casa com produtos da conta por EAN, depois por `codigoNoFornecedor`, depois por nome aproximado (nota mínima; abaixo dela vira pergunta).
- Monta uma proposta única: "Achei 14 itens. 11 casaram com seus produtos." com tabela de custo unitário (considerando unidade e quantidade por embalagem quando o XML trouxer), fornecedor e EAN. Confirmar aplica tudo pelos serviços da Fase 1 com `origem = IMPORTACAO`, uma `AlteracaoAgente` por campo. Itens sem par viram perguntas `vinculo-nfe` na fila.
- O arquivo não é guardado depois de processado. Rejeite XML que não seja NF-e modelo 55 e trate entidade externa (sem resolver DTD/entidades).

---

## Fase 8: gestão no admin (aba Agente)

Nova entrada **Agente** no `AdminShell`, em `/admin/agente`, com subpáginas. Tudo protegido por `verifyAdminPlataforma`; toda mudança chama `auditar()` com motivo; responsivo.

1. **Visão geral** (`/admin/agente`): contas atendidas, percentual médio de configuração, tempo mediano até 100%, respostas por dia por canal (botão, texto, áudio), **% resolvidas sem modelo**, **% corrigidas pelo cliente** (qualidade da interpretação), perguntas mais puladas, custo do agente no mês (de `UsoIa`), custo por loja que chegou a 100%, e conversão teste→pago das contas que usaram o agente contra as que não usaram.
2. **Conversas** (`/admin/agente/conversas`): lista de sessões com filtros (conta, data, concluída, com chamado), transcrição completa, alterações aplicadas com antes/depois, e "Desfazer alteração" (auditado).
3. **Perguntas** (`/admin/agente/perguntas`): cada tipo da Fase 2 com liga/desliga, peso, texto da pergunta (com variáveis `{produto}`, `{n}`, `{fornecedor}`...), textos dos botões, prévia ao vivo com dados de uma conta de exemplo e métricas por tipo (feitas, respondidas, puladas, corrigidas). Modelo `ConfiguracaoAgente` versionado como a `ConfiguracaoComercial` do Ciclo 16.
4. **Suporte** (`/admin/agente/suporte`): caixa de chamados com resposta (vai para a conversa, notificação e e-mail), editor de `ArtigoAjuda`, e lista de perguntas de ajuda que terminaram em chamado, para virar artigo com um clique.
5. **Avatar e regras** (`/admin/agente/avatar`): nome, imagem (upload pelo `@vercel/blob` já usado em logo), saudação, regras de abertura automática (liga/desliga, máximo por dia, atraso), limite diário de chamadas por conta, bônus ao chegar a 100%, e um interruptor geral que desliga o agente sem deploy.
6. **Testar** (`/admin/agente/testar`): escolhe uma conta, vê a fila como o cliente veria, digita uma resposta e vê como seria interpretada (regra ou modelo, campos, confiança, custo), **sem gravar**.

---

## Fase 9: texto sem cara de IA

- Crie `src/lib/textoHumano.ts` com `humanizarTexto(texto)`: troca travessão e meia-risca entre palavras por vírgula ou ponto conforme o contexto, remove ` -- `, tira emoji duplicado e corta as aberturas e fechos proibidos.
- Frases proibidas (lista em `src/lib/textoHumano.ts`, usada no teste e no sanitizador): "Claro!", "Com certeza!", "Ótima pergunta", "Excelente pergunta", "Fico feliz em ajudar", "Espero ter ajudado", "Vamos mergulhar", "mergulhar fundo", "Em resumo,", "Vale ressaltar", "É importante notar", "Sinta-se à vontade", "Não hesite em", "jornada", "desbloquear", "potencializar", "alavancar", "no mundo de hoje", "robusto", "Aqui está", "Como uma IA".
- Aplique `humanizarTexto` na saída de **todo** texto de modelo antes de mostrar ou gravar (assistente, explicações, análise da Central, resumo semanal, agente, "Gerar com IA" do admin) e acrescente a regra nos prompts de sistema: frases curtas, sem travessão, sem as frases da lista, tom de colega que entende de Mercado Livre.
- Revise os textos do software: `src/**/*.tsx`, `src/**/*.ts` com texto de interface, modelos de e-mail do Ciclo 16, textos padrão de automações no seed e `docs/MANUAL-DO-USUARIO.md`. Troque travessões por vírgula, ponto ou dois-pontos e reescreva as frases da lista.
- Teste `src/lib/__tests__/textoHumano.test.ts` que varre os arquivos de interface e de e-mail e falha se achar `—`, `–` entre espaços, ` -- ` ou frase proibida dentro de string literal ou JSX. Permita exceções explícitas por arquivo só para dados de terceiros (ex.: fixtures do ML).

---

## Fase 10: testes

Unitários:
- Serviços de cadastro (Fase 1): cada função, permissão, `antes/depois`, custo retroativo nas vendas.
- Fila: ordem por impacto, filtro por papel, pulos, percentual, cache invalidado.
- Interpretação: tabela de 60+ frases; caminho do modelo com provedor falso; intenção DUVIDA desvia para ajuda.
- Confirmação: não sobrescreve sem confirmação; aviso de valor fora do esperado; desfazer com e sem mudança posterior.
- NF-e: XML real de exemplo (crie fixtures anonimizadas), unidade e embalagem, casamento por EAN/código/nome, rejeição de XML inválido e de entidade externa.
- Ajuda: limite diário, chamado criado, resposta do admin chega na conversa.
- Admin: auditoria obrigatória nas rotas novas (o teste existente deve cobrir), acesso negado a quem não está em `PLATFORM_ADMIN_EMAILS`.
- `textoHumano`: sanitizador e varredura.
- Custos: recursos do agente não descontam créditos do cliente e respeitam o limite de segurança.

E2E (`e2e/10-agente.spec.ts`, provedor falso de IA e de transcrição):
- Conta nova: o modal abre sozinho, responde custo por botão, fornecedor por texto livre, confirma, vê a barra subir, desfaz uma alteração.
- Pergunta "como conecto o Bling?" no meio da fila: recebe ajuda e volta para a pergunta.
- Upload de XML de NF-e com 3 itens: 2 casam, 1 vira pergunta.
- Membro com papel VENDAS não recebe pergunta de custo.
- Celular 390: modal em tela cheia, campo visível com teclado, microfone visível quando suportado.
- Admin: Testar uma resposta sem gravar; editar o texto de uma pergunta e ver na prévia.

---

## Fase 11: documentação e go-live

1. `CLAUDE.md`: fonte da verdade do **agente** (fila em `modules/agente/fila.ts` a partir de pendências e etapas; gravação só pelos serviços de `modules/cadastro/`; interpretação botão → regra → modelo rápido; alterações com antes/depois e desfazer; recursos de IA do agente fora dos créditos do cliente) e de **texto humano** (`humanizarTexto` e o teste de varredura). Atualize "Ciclo atual".
2. `env.example`: `STT_PROVEDOR`, `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, `AGENTE_DESLIGADO`.
3. `docs/MANUAL-DO-USUARIO.md` e `/ajuda/manual`: seção "Configurar com o Kubo" (o que ele pergunta, áudio, desfazer, nota de compra, falar com uma pessoa).
4. `docs/GUIA-DE-CONFIGURACAO.md`: transcrição (qual provedor, chave, custo aproximado por minuto conferido na página do provedor), acesso do admin só para a leapstore (`PLATFORM_ADMIN_EMAILS=<e-mail exato>`), como desligar o agente.
5. `docs/AUDITORIA-CICLO-18.md`: o que foi feito por fase, decisões tomadas sozinho, o e-mail da leapstore encontrado (ou por que não), custo medido por resposta no provedor falso e estimado no real, riscos e próximos passos.
6. Bateria final com números no relatório: `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`, `npm run test:e2e`.

### Checklist de go-live (no fim da auditoria)
- [ ] Backup do banco e ensaio das migrações numa cópia restaurada.
- [ ] `PLATFORM_ADMIN_EMAILS` com só o e-mail da leapstore na Vercel; testar acesso com outra conta (deve dar 404).
- [ ] `STT_PROVEDOR` e chave configurados, ou decisão consciente de deixar só o ditado do navegador.
- [ ] Textos das perguntas e da saudação revisados em Admin → Agente → Perguntas.
- [ ] Conversa real numa conta de teste até 100%, com uma alteração desfeita.
- [ ] Upload de uma NF-e real de compra.

---

## Ordem se o tempo apertar

**0 → 1 → 2 → 3 → 4 → 6 (sem áudio do servidor) → 9 → 8 (itens 1, 2, 5, 6) → 5 → 7 → 6 (áudio do servidor) → 8 (resto) → 10 → 11.**
O que ficar de fora fica escondido atrás do interruptor do admin e registrado na auditoria.

## Relatório final

Em português, curto: o que mudou por área, números da bateria de testes, decisões tomadas sozinho, o e-mail da leapstore configurado ou pendente, custo por resposta medido, o que eu preciso configurar antes do deploy e os riscos. Não faça commit.
