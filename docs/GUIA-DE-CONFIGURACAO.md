# Skubo — guia de configuração ponta a ponta

Este guia cobre tudo o que precisa estar ligado para o Skubo funcionar inteiro em produção: servidor, integrações, painel admin, cobrança, e-mails, anúncios, IA e o que cada loja configura dentro do app. A ordem importa — siga de cima para baixo.

---

## 1. Servidor (Vercel)

### Domínio

O endereço oficial é `https://www.skuboapp.com`. O `skuboapp.com` redireciona para ele (308) e o DNS fica no Squarespace. O e-mail da empresa é `contato@skuboapp.com`. Todo endereço cadastrado em painel externo usa o `www`, como nos exemplos deste guia.

Troca do endereço antigo (`estoque-api-4iqj.vercel.app`), começada em 21/11/2026:

- [x] Domínio no projeto da Vercel, com DNS e HTTPS funcionando e `skuboapp.com` redirecionando para `www.skuboapp.com`.
- [ ] Google Cloud, na credencial OAuth: origem `https://www.skuboapp.com`, URI de redirecionamento `https://www.skuboapp.com/api/auth/callback/google` e `skuboapp.com` nos domínios autorizados da tela de consentimento. Sem isso, o login com Google no domínio novo dá `redirect_uri_mismatch`.
- [ ] Mercado Livre: adicionar a URI de redirect `https://www.skuboapp.com/configuracoes` no mesmo aplicativo, sem tirar a antiga (seção 2). A conexão termina no domínio em que a pessoa está logada, então sem ela quem conecta pelo `www` não conclui.
- [ ] Bling: trocar o link de redirecionamento do mesmo aplicativo para `https://www.skuboapp.com/api/bling/auth/callback` (seção 3). O retorno confere a sessão, então precisa ser no domínio em que a pessoa está logada.
- Decisão de 21/11/2026: os aplicativos do ML, do Bling e do Mercado Pago continuam os mesmos, e as notificações do ML e do Bling seguem no endereço antigo. Contas já conectadas não percebem a troca (renovar o token não usa o endereço de retorno).
- [x] Vercel (22/11/2026): `NEXT_PUBLIC_APP_URL=https://www.skuboapp.com`, `DESCADASTRO_SEGREDO`, `TOKEN_ENCRYPTION_KEY` (produção e prévia; nunca trocar nem apagar: os tokens novos do ML e do Bling passam a ser cifrados com ela, e sem ela é preciso reconectar), `EMPRESA_ENDERECO_RODAPE=Skubo · Sorocaba/SP` (o CNPJ entra quando confirmado), `BLING_REDIRECT_URI` no `www` (só a mensagem da verificação lê) e `NEXT_AUTH_URL` apagada. `NEXTAUTH_URL` continua sem valor: assim o login vale nos dois domínios durante a troca.
- [ ] Vercel: `ML_REDIRECT_URI=https://www.skuboapp.com/configuracoes` só depois de conferir no painel do ML que essa URI está cadastrada (a página de autorização do ML não deixa conferir de fora). Ela vai no pedido de autorização: se não estiver cadastrada, ninguém conecta.
- [ ] Testar no domínio novo: login com Google, Conectar Mercado Livre e Conectar Bling.
- [ ] Não redirecionar `estoque-api-4iqj.vercel.app` enquanto as notificações do ML ou do Bling apontarem para ele: o ML e o Bling podem não seguir redirecionamento e as vendas e mudanças de estoque deixariam de chegar. Para aposentar o endereço antigo, primeiro trocar as notificações nos dois painéis para o `www`, depois redirecionar em Vercel → Domains e tirar os endereços antigos do Google e do ML. Cada pessoa entra de novo no domínio novo (a sessão é por domínio), e quem instalou o app no celular reinstala.

### Variáveis obrigatórias

| Variável | O que é | Como gerar |
|---|---|---|
| `DATABASE_URL` | Postgres de produção | String do provedor (Neon, Supabase, RDS…) |
| `NEXTAUTH_URL` | Endereço público do app | `https://www.skuboapp.com` |
| `NEXTAUTH_SECRET` | Assina a sessão e o `state` do Bling | `openssl rand -base64 32` |
| `TOKEN_ENCRYPTION_KEY` | Criptografa tokens do ML/Bling no banco | `openssl rand -base64 32` — **nunca troque depois de ir ao ar** |
| `CRON_SECRET` | Protege as rotas `/api/cron/*` | `openssl rand -hex 24` |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Login com Google | Google Cloud → Credenciais → OAuth |
| `ML_CLIENT_ID` / `ML_CLIENT_SECRET` / `ML_REDIRECT_URI` | App do Mercado Livre | Ver seção 2 |
| `BLING_CLIENT_ID` / `BLING_CLIENT_SECRET` | App do Bling | Ver seção 3 |

### Recomendadas

| Variável | Para quê |
|---|---|
| `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` | Cache e limite de tentativas compartilhados entre instâncias. Sem isso o cache é por instância e o limite de tentativas (login, cadastro, senha, convites) usa um contador no banco. |
| `SENTRY_DSN` / `NEXT_PUBLIC_SENTRY_DSN` | Erros em produção com contexto |
| `BLOB_READ_WRITE_TOKEN` | Armazenamento de imagens (Vercel → Storage → Create → Blob → conectar ao projeto; a variável entra sozinha). Guarda a foto de perfil, a logo da loja e a cópia das imagens do Bling, que chegam com endereço temporário e expiram em horas. Sem ele, perfil e logo respondem "envio de imagens indisponível" e as fotos dos produtos do Bling aparecem como o ícone padrão. Depois de ligar, a próxima sincronização do Bling (diária, ou o botão em Integrações) já copia as imagens; o botão "Regravar imagens expiradas" só salva as que ainda não venceram. |
| `MP_ACCESS_TOKEN` / `MP_WEBHOOK_SECRET` | Cobrança das assinaturas e venda de perguntas da IA pelo Mercado Pago (seção 5). Sem o token o app não bloqueia ninguém por assinatura. |
| `RESEND_API_KEY` / `RESEND_WEBHOOK_SECRET` / `EMAIL_REMETENTE` / `EMAIL_RESPONDER_PARA` / `EMPRESA_ENDERECO_RODAPE` | E-mails do Skubo (seção 6). Sem a chave, os e-mails só vão para o log. |
| `DESCADASTRO_SEGREDO` | Assina os links de descadastro e da pesquisa de cancelamento (`openssl rand -hex 32`). Sem ela, a assinatura deriva do `NEXTAUTH_SECRET` — trocar o `NEXTAUTH_SECRET` depois invalidaria os links já enviados. |
| `NEXT_PUBLIC_META_PIXEL_ID` / `META_PIXEL_ID` / `META_CAPI_TOKEN` | Pixel e API de conversões da Meta (seção 7). Opcional. |
| `COBRANCA_OBRIGATORIA` | `1` bloqueia contas vencidas mesmo sem Mercado Pago, `0` nunca bloqueia; vazio = bloqueia só quando o Mercado Pago está configurado. |
| `RATE_LIMIT_BANCO` | `0` desliga o contador de tentativas no banco (só faz sentido com Upstash configurado). |
| `BLING_REDIRECT_URI` | Só se o domínio do callback for diferente do `NEXTAUTH_URL`. Na dúvida, deixe vazio. |

### Banco

`npm run build` roda `prisma migrate deploy` antes do build. O Ciclo 16 traz oito migrações (`20261108090100` a `20261108090800`), todas aditivas. Além das tabelas novas, elas preparam os dados de quem já usa o Skubo:

- cada dono de conta sem linha em `subscriptions` ganha a assinatura de teste (as contas antigas não tinham nenhuma);
- cada conta ganha um perfil com o código de indicação (`SKU-` + 6 caracteres);
- quem entra pelo Google fica com o e-mail marcado como confirmado;
- cada conta ganha **5 perguntas grátis da IA válidas por 14 dias**; quem tinha o add-on mensal da IA ganha **25 perguntas válidas por 1 ano** (na cópia de produção usada no ensaio, nenhuma conta tinha o add-on);
- a configuração comercial nasce na versão 1 com os preços de hoje.

Antes do deploy, faça um backup do banco (Neon → Branches → criar um branch de cópia é suficiente).

### Crons (`vercel.json`)

Já configurados, todos com `Authorization: Bearer $CRON_SECRET`:

| Horário (UTC) | Rota | Faz |
|---|---|---|
| 06:00 | `bling-refresh` | Renova tokens do Bling antes de expirar |
| 06:30 | `bling-sync` | Estoque e custos do Bling |
| 06:45 | `catalogo-diario` | Produtos + anúncios do ML |
| 07:00 | `ml-webhook-retry` | Reprocessa webhooks do ML que falharam |
| 08:00 | `cadastro-incompleto` | Avisa pendências de cadastro |
| 09:00 | `financeiro-diario` | Vendas, conferência do mês, cobranças, saldo do Mercado Pago, recorrências, alertas e **notas fiscais dos últimos 3 dias** |
| 09:30 | `ia-limpeza` | Apaga conversas do Skubo IA paradas há mais de 90 dias, tokens vencidos, contadores de tentativas antigos e, da Equipe IA, o texto das perguntas e mensagens vencido, os eventos antigos, os passos do rastro com mais de 30 dias e o uso de IA com mais de 400 dias. Também refaz o resumo de ontem da Equipe IA e atualiza a base de conhecimento (manual, perguntas frequentes e regras do Mercado Livre) |
| a cada minuto | `equipe-ia-fila` | Fila da Equipe IA: trabalhos parados, novas tentativas, reservas de custo esquecidas e as rotinas de cada agente (conferência das perguntas a cada 15 minutos, resumo das 8h). A cada 5 minutos confere as metas da plataforma (fila parada, lentidão, falha de envio) e abre os alertas que aparecem no admin |
| segunda 11:00–12:50 (a cada 10 min) | `ia-resumo-semanal` | Resumo semanal do Skubo IA (ver seção 8) |
| a cada 5 min | `email-fila` | Envia a fila de e-mails em lote e as campanhas agendadas |
| de hora em hora (:15) | `ciclo-de-vida` | E-mails automáticos por tempo: conectar ML/Bling, primeira reposição, teste acabando/terminou, "volte" em 3 e 14 dias |
| 10:00 | `indicacoes` | Libera as recompensas de indicação que passaram da carência |
| 03:10 | `ia-creditos-expiracao` | Expira lotes de perguntas vencidos e compras de perguntas não pagas |
| 10:30 | `reajustes` | Aplica reajustes de preço agendados (o aviso sai 30 dias antes) |
| 11:00 | `assinaturas-recompensas` | Aplica os dias de indicação na próxima cobrança (desconto ou ciclo pulado) e reativa assinaturas pausadas |
| 11:00 | `tarefas-diario` | Resumo das 8h (São Paulo) para quem tem tarefa atrasada ou vencendo hoje: notificação e, se a pessoa deixou ligado, e-mail |

Crons a cada minuto, a cada 5 minutos e de hora em hora exigem o plano Pro da Vercel (o Hobby só aceita cron diário e recusa o deploy).

---

## 2. Mercado Livre

1. developers.mercadolivre.com.br → Minhas aplicações → criar.
2. **URI de redirect**: `https://www.skuboapp.com/configuracoes` (o mesmo valor em `ML_REDIRECT_URI`).
3. **Notificações (webhook)**: `https://www.skuboapp.com/api/mercadolivre/webhook`, tópicos `orders_v2`, `items`, `payments`, `shipments`, `fbm_stock_operations`.
4. Permissões: leitura e escrita de anúncios, vendas, métricas, publicidade (para ads no DRE).

---

## 3. Bling

1. Bling → Central de extensões → Área do integrador → criar aplicativo.
2. **Link de redirecionamento**: `https://www.skuboapp.com/api/bling/auth/callback`.
3. **Escopos** — marque todos estes, senão a conexão sobe incompleta:
   - Produtos (leitura) e Produtos — fornecedores (leitura)
   - Estoques e depósitos (leitura)
   - Pedidos de venda (leitura)
   - Contatos (leitura)
   - Financeiro — contas a pagar/receber (leitura)
   - **Notas fiscais (leitura)** — novo, é o que alimenta "Em nota fiscal"
   - Dados básicos da empresa
4. **Webhooks**: `https://www.skuboapp.com/api/bling/webhook` para produtos e estoque.
5. Marcou ou mudou um escopo depois de conectar? Clique em **Reconectar** em Integrações — o token antigo continua sem a permissão nova. O botão **Verificar permissões** no cartão do Bling mostra na hora o que ainda falta (testa os 6 escopos) e grava o ID da empresa usado pelos webhooks.

O que mudou no Ciclo 14: a conexão não depende mais do cookie de sessão voltar do Bling (o `state` é assinado e carrega o usuário), as credenciais são lidas sem espaços sobrando e, logo depois de conectar, o Skubo testa as permissões e mostra na tela de Integrações exatamente quais faltam. Se tudo estiver certo, já abre a sincronização de produtos e estoque.

---

## 4. Painel admin da plataforma

Área só sua para acompanhar e operar o negócio Skubo. Toda ação que muda alguma coisa pede um **motivo** e fica em **Auditoria** (quem, quando, IP, antes e depois).

| Página | O que tem |
|---|---|
| Visão geral | MRR real (pelos pagamentos) e estimado, contas por situação, funil cadastro → ativação → pagamento, coortes semanais, cancelamentos e motivos, receita de perguntas da IA, custo da IA e saúde da plataforma (integrações, webhooks, filas) |
| Contas | Busca e filtros; a ficha da conta tem assinatura, pagamentos, créditos, indicações, e-mails, eventos e as ações: estender teste, conceder dias, conceder perguntas, liberar a IA, aplicar cupom, cancelar assinatura, marcar como teste interno, bloquear/desbloquear, reenviar e-mail e executar a exclusão (LGPD) |
| Usuários | Busca por e-mail; enviar redefinição de senha, reenviar confirmação, bloquear/desbloquear |
| Assinaturas e pagamentos | Todos os pagamentos (assinatura e perguntas), exportação CSV e estorno de compra de perguntas |
| Créditos de IA | Vendas, consumo, saldo em aberto e perguntas a vencer |
| Indicações | Indicações por status, fila de revisão e decisão manual |
| E-mails e campanhas | Automações (texto, liga/desliga, envio de teste), campanhas com público, prévia, teste, agendamento e métricas, supressões |
| Preços e ofertas | Configuração comercial com histórico de versões, cupons e reajustes agendados |
| IA | Testar conexão e respostas marcadas com 👎 |
| Kubo | Visão geral do agente (contas atendidas, % configurada, respostas por canal, % resolvidas sem IA, % corrigidas, correção por versão do prompt, custo por loja configurada, conversão de quem usou), conversas com desfazer, textos, pesos e botões das perguntas com prévia, suporte (chamados, dúvidas sem resposta, artigos da ajuda), avatar e regras, e **Testar** (simula a resposta de uma conta sem gravar nada) |

### Primeiro acesso

1. Coloque o seu e-mail em `PLATFORM_ADMIN_EMAILS` e faça o deploy.
2. Entre no app com esse e-mail e abra `/admin`.
3. Em **Preços e ofertas**, confira a versão 1 (preços, dias de teste, pacotes da IA, regras de indicação, textos da página `/planos`). Mudou alguma coisa? Salvar cria a versão 2.
4. Em **Contas**, marque como **teste interno** as suas contas e as de quem testa — elas saem das métricas e não contam indicação.
5. Em **E-mails e campanhas**, abra cada automação e use **Enviar teste para mim** para ver como chega.

### Só no domínio principal

```
PLATFORM_ADMIN_EMAILS=voce@exemplo.com,socio@exemplo.com
```

Acesse `https://www.skuboapp.com/admin`. Qualquer outra pessoa recebe 404.

### Só a conta da leapstore

Para o admin (inclusive a aba Kubo) abrir só para a conta da leapstore, deixe na variável apenas o e-mail de login dela, exato e sozinho:

```
PLATFORM_ADMIN_EMAILS=<e-mail de login da leapstore>
```

Antes de trocar, confira o e-mail em **Admin → Usuários**. Depois do deploy, entre com outra conta e confirme que `/admin` responde 404 e que `/api/admin/agente/visao-geral` responde 403.

### Em subdomínio (`admin.skuboapp.com`)

1. Vercel → Domains → adicione `admin.skuboapp.com` ao mesmo projeto.
2. DNS: `CNAME admin → cname.vercel-dns.com`.
3. Variáveis:
   ```
   ADMIN_HOST=admin.skuboapp.com
   AUTH_COOKIE_DOMAIN=.skuboapp.com
   NEXT_PUBLIC_APP_URL=https://www.skuboapp.com
   ```
4. Faça logout e login uma vez (o cookie passa a valer para os dois subdomínios).

No subdomínio, toda página é servida a partir de `/admin` — `admin.skuboapp.com/contas` abre a lista de contas.

---

## 5. Cobrança (Mercado Pago)

```
MP_ACCESS_TOKEN=APP_USR-...
MP_WEBHOOK_SECRET=...
```

1. Mercado Pago → Suas integrações → crie uma aplicação (produto **Assinaturas** e **Checkout Pro**).
2. Em **Credenciais de produção**, copie o Access Token para `MP_ACCESS_TOKEN`.
3. Em **Webhooks**, cadastre `https://www.skuboapp.com/api/mercadopago/webhook` com os eventos **Pagamentos** e **Planos e assinaturas**, copie a assinatura secreta para `MP_WEBHOOK_SECRET`. Em produção, sem esse segredo o webhook responde 503 e nada é processado.
4. Faça o deploy. A partir daí, quem passou do teste sem assinar é levado para `/assinatura` (e as APIs respondem 402).

O que passa pelo Mercado Pago:

- **Assinatura** (mensal ou anual) por preapproval, no preço da configuração comercial em vigor. Quem assina durante o teste autoriza agora e a primeira cobrança cai no fim do teste. O preço fica gravado na assinatura (`precoContratadoCentavos`) e só muda por um reajuste agendado no admin.
- **Perguntas da IA** por Checkout Pro (pagamento único, Pix ou cartão), com referência `credito-ia:<compra>`. O webhook credita as perguntas uma vez só, mesmo que o aviso chegue repetido.
- **Dias de indicação**: no mensal, viram desconto na próxima cobrança (ou o ciclo é pulado, com a assinatura pausada, quando os dias cobrem o mês inteiro); no anual, estendem o período.
- **Equipe IA e implantação** (Ciclo 22): o plano da Equipe é uma assinatura separada; subir de plano cobra a diferença proporcional por Checkout Pro e só troca quando ela é paga; a implantação é paga uma vez por Checkout Pro (referência `skubo:v2:implantacao:<pedido>`).

**Cobrança única (Ciclo 22, Entrega 2).** Todo aviso de pagamento passa por `modules/cobranca/roteador.ts`: grava o pagamento antes de qualquer efeito, guarda a linha de receita, lança no livro da plataforma e emite a nota fiscal. Referência desconhecida ou conta que não existe mais viram alerta em **Admin → Receita**, nunca assinatura. Dois crons novos:

- `cobranca-reprocessar` (a cada 10 minutos): grava de novo o aviso que falhou (até 10 vezes, depois alerta) e tenta de novo a nota fiscal que falhou.
- `cobranca-conciliacao` (todo dia às 6h05 de Brasília): compara os pagamentos do dia no Mercado Pago com o Skubo. O que falta no Skubo é gravado sozinho; valor ou situação diferente vira divergência para o admin.

Depois de configurar, rode a prova somente leitura (`npx vercel env pull .env.producao --environment production`, `npm run verificar:pagamentos`, `rm .env.producao`). Ela confere as variáveis, o token, o endereço de aviso, os preços das assinaturas no Mercado Pago e a prévia da conciliação de 30 dias.

**Nota fiscal de serviço.** Desligada sem `NFSE_PROVEDOR`. Com o contador, escolha o emissor, o CNPJ, a inscrição municipal e o certificado. O adaptador pronto é o da Focus NFe (`NFSE_PROVEDOR=focus`, `NFSE_FOCUS_TOKEN`, `NFSE_FOCUS_AMBIENTE=homologacao|producao`, `NFSE_CNPJ`, `NFSE_INSCRICAO_MUNICIPAL`, `NFSE_CODIGO_MUNICIPIO`, `NFSE_ITEM_LISTA_SERVICO`, `NFSE_ALIQUOTA`), pelo modelo municipal: teste na homologação antes de ligar na produção.

**Antes de ligar a cobrança, teste no sandbox.** Assinatura não usa a credencial de teste comum: o token é o de produção de uma conta **vendedora de teste**, e quem paga é uma conta **compradora de teste** do mesmo país (as duas em Suas integrações → Contas de teste). O que o Mercado Pago real exige, medido em 22/12/2026:

- o endereço de volta precisa ser público e em https, então o app local sobe atrás de um túnel (`ngrok http <porta>`) com `NEXT_PUBLIC_APP_URL` e `NEXTAUTH_URL` apontando para ele, e é aberto por esse endereço;
- o pagador precisa ser o e-mail da conta do Mercado Pago de quem paga. Na tela de assinatura, o link "Minha conta do Mercado Pago usa outro e-mail" abre o campo. No sandbox, o e-mail da conta compradora é `test_user_<número>@testuser.com`, com o número que vem depois de `TESTUSER` no nome do usuário;
- o aviso (Webhooks → modo de teste) aponta para `https://<túnel>/api/mercadopago/webhook`, com Pagamentos e Planos e assinaturas. Sem ele a autorização do cartão ainda é confirmada na volta do checkout, mas as cobranças seguintes só entram pelo aviso ou pela conciliação diária.

Só a conta real cria contas de teste: a API recusa o pedido feito com o token de uma conta de teste. Sem a compradora ainda dá para provar a autorização, o aviso e o cancelamento pela API, com o cartão de teste que o painel mostra; o que fica sem prova é a página de pagamento com o login do comprador.

O passo a passo para subir o sandbox e os casos a conferir (assinar durante o teste, assinar depois do teste, cancelar antes da cobrança, pagamento recusado, pagar com saldo) estão em `docs/AUDITORIA-CICLO-24.md` → "Mercado Pago de verdade, em modo de teste".

Para desenvolvimento e e2e existe um Mercado Pago simulado (`MP_PROVEDOR_FALSO=1`, rotas `/api/teste/mercadopago/*`). Ele é ignorado em produção (`VERCEL_ENV=production`), mas **não defina essa variável em nenhum ambiente público**.

---

## 6. E-mails (Resend)

```
RESEND_API_KEY=re_...
RESEND_WEBHOOK_SECRET=whsec_...
EMAIL_REMETENTE=Skubo <contato@skuboapp.com>
EMAIL_RESPONDER_PARA=contato@skuboapp.com
EMPRESA_ENDERECO_RODAPE=Skubo · CNPJ 00.000.000/0001-00 · Cidade/UF
DESCADASTRO_SEGREDO=...
```

1. resend.com → **Domains** → adicione `skuboapp.com`, porque o remetente `contato@skuboapp.com` é do domínio raiz. Um subdomínio só para envio (como `mail.skuboapp.com`) protege a reputação do domínio principal, mas aí o remetente passa a ser um endereço `@mail.skuboapp.com`.
2. No DNS (hoje no Squarespace), crie os registros que o Resend mostrar: **SPF** (TXT `v=spf1 include:amazonses.com ~all` no subdomínio de envio), **DKIM** (TXT `resend._domainkey`) e o **MX** de retorno. Espere ficar **Verified**.
3. Crie o **DMARC** no domínio raiz: TXT `_dmarc` com `v=DMARC1; p=none; rua=mailto:contato@skuboapp.com`. Depois de algumas semanas sem falhas, suba para `p=quarantine`.
4. **API Keys** → crie uma chave com permissão de envio só para esse domínio → `RESEND_API_KEY`.
5. **Webhooks** → endpoint `https://www.skuboapp.com/api/email/webhook` com os eventos `email.sent`, `email.delivered`, `email.opened`, `email.clicked`, `email.bounced`, `email.complained`, `email.failed` e `email.suppressed` → copie o segredo para `RESEND_WEBHOOK_SECRET`. Devolução permanente e marcação de spam colocam o endereço em supressão sozinhos.
6. `EMAIL_REMETENTE` tem que ser de um domínio verificado. `EMPRESA_ENDERECO_RODAPE` vai no rodapé de todo e-mail (pede-se endereço físico ou CNPJ em e-mail de marketing).
7. Depois do deploy: **Admin → E-mails e campanhas → qualquer automação → Enviar teste para mim**. Confira a chegada na caixa de entrada (não no spam) no Gmail e no Outlook.

Como funciona: e-mails urgentes (senha, confirmação, convite) saem na hora; o resto entra numa fila que o cron `email-fila` envia em lote a cada 5 minutos. Todo e-mail é registrado em `EmailEnviado`, é idempotente (o mesmo aviso não sai duas vezes) e respeita o consentimento: marketing só para quem aceitou, ciclo de vida para quem não se descadastrou, transacional sempre. Todo e-mail que não é transacional leva o link de descadastro e o cabeçalho de descadastro em um clique.

Sem `RESEND_API_KEY` (ou com `EMAIL_PROVEDOR=console`) nada é enviado: os e-mails aparecem no log do servidor.

---

## 7. Meta (pixel e API de conversões)

```
NEXT_PUBLIC_META_PIXEL_ID=1234567890
META_PIXEL_ID=1234567890
META_CAPI_TOKEN=EAAG...
META_CAPI_TESTE=TEST12345
```

1. Meta Business → Gerenciador de Eventos → crie (ou use) o pixel do Skubo → copie o ID para as duas variáveis de pixel.
2. No mesmo pixel → Configurações → **API de conversões** → gerar token de acesso → `META_CAPI_TOKEN`.
3. Para testar, copie o código da aba **Testar eventos** para `META_CAPI_TESTE`, faça um cadastro e confira os eventos chegando. **Apague `META_CAPI_TESTE` depois** — com ele, os eventos não contam nas campanhas.

Eventos enviados: `CompleteRegistration` (cadastro), `StartTrial` (assinatura autorizada), `Subscribe` (primeiro pagamento) e `Purchase` (compra de perguntas). O pixel no navegador só carrega para quem clica em **Aceitar** no aviso de cookies; o envio pelo servidor só acontece para quem aceitou receber novidades no cadastro ou no perfil. E-mail e telefone vão com hash SHA-256, e o mesmo id de evento no navegador e no servidor evita contar duas vezes.

---

## 8. Skubo IA (perguntas pagas)

O Skubo IA é o assistente "Pergunte ao Skubo" (botão de brilho no canto da tela, `Ctrl/Cmd + J` ou `/ia`), as explicações dentro das telas ("Por que essa sugestão?" na Reposição, "Resumo do produto", "Explicar variação" na Visão geral e no Financeiro, "Plano de ação" na Saúde dos anúncios), a análise da Central de controle e o resumo semanal de segunda-feira.

### 8.1 Chave e modelos

```
ANTHROPIC_API_KEY=sk-ant-api03-...
IA_MODELO=claude-sonnet-5-5
IA_MODELO_RAPIDO=claude-haiku-5-5
```

- Crie a chave em console.anthropic.com dentro de um **workspace** (chave `sk-ant-api03-…`). Se usar uma chave de usuário (`sk-ant-usr-…`), defina também `ANTHROPIC_WORKSPACE_ID=wrkspc_…` — sem isso a Anthropic recusa toda chamada com "This API key is not scoped to a workspace".
- No console da Anthropic, defina um **teto de gasto mensal** da organização. É a última trava, além do orçamento por conta do Skubo.
- Depois do deploy, confira em **Admin → Visão geral → Skubo IA → Testar conexão com a IA**: mostra se a chave, o workspace e os preços estão certos e testa os dois modelos.

### 8.2 Custo estimado e teto de segurança

```
IA_PRECO_ENTRADA_MTOK=2
IA_PRECO_SAIDA_MTOK=10
IA_PRECO_CACHE_LEITURA_MTOK=0.2
IA_PRECO_CACHE_ESCRITA_MTOK=2.5
IA_PRECO_RAPIDO_ENTRADA_MTOK=0.1
IA_PRECO_RAPIDO_SAIDA_MTOK=0.5
IA_PRECO_RAPIDO_CACHE_LEITURA_MTOK=0.01
IA_PRECO_RAPIDO_CACHE_ESCRITA_MTOK=0.125
IA_COTACAO_DOLAR=5.5
IA_ORCAMENTO_MENSAL_CENTAVOS=1000
IA_MENSAGENS_MENSAIS=300
```

- Preços em **dólar por milhão de tokens**. Os valores acima são os de tabela em outubro de 2026 — **confira na página oficial de preços da Anthropic antes do deploy**. Cada chamada grava o custo estimado em `UsoIa`.
- Se faltar qualquer um dos quatro preços principais, o custo estimado fica vazio (nunca inventado) e o limite passa a valer por **quantidade de mensagens** (`IA_MENSAGENS_MENSAIS`).
- Teto de segurança por conta: R$ 10,00 de custo estimado por mês (`IA_ORCAMENTO_MENSAL_CENTAVOS`), mesmo com perguntas compradas. É só para impedir abuso; o que a loja paga é por pergunta (8.3). Para uma conta específica, `Subscription.iaOrcamentoCentavos` sobrescreve (rota `PATCH /api/admin/contas/[id]/ia`).
- `IA_TESTE_ORCAMENTO_CENTAVOS` não é mais usada: o teste agora é por quantidade de perguntas.

### 8.3 Perguntas (créditos)

A IA não tem mais mensalidade. Cada conta tem um saldo de **perguntas**:

- Toda conta nova ganha as perguntas do teste (padrão: 5, válidas por 14 dias). Quem entra por indicação ganha mais (padrão: +5, válidas por 30 dias).
- A loja compra **pacotes** (padrão: 25 perguntas por R$ 29,70, válidas por 1 ano) no assistente, em **Ajustes → Skubo IA** ou em `/assinatura`. Pagamento único pelo Mercado Pago (seção 5); as perguntas entram assim que o pagamento é aprovado.
- Cada pergunta no assistente e cada análise da Central de controle gastam 1. As explicações dentro das telas são grátis até 20 por dia por conta; o resumo semanal é grátis para quem assina. Tudo isso (pesos, pacotes, validade, perguntas do teste) se muda em **Admin → Preços e ofertas**, sem deploy.
- O saldo é gasto do lote que vence primeiro. Se a resposta falhar, a pergunta volta. Cada entrada e saída fica em `movimentos_credito_ia` (extrato da conta no admin).
- Saldo em 3 ou menos: aviso no assistente e e-mail; saldo zerado: e-mail com o link de compra.

Quem tinha o add-on mensal antigo recebeu 25 perguntas pela migração. A assinatura antiga do add-on no Mercado Pago precisa ser **cancelada à mão** no painel do Mercado Pago (o webhook passa a ignorá-la). As rotas `/api/assinatura/ia/*` foram removidas.

### 8.4 Liberar uma conta à mão

- **Admin → Contas → (conta) → Liberar a IA**: uso sem gastar perguntas (piloto, parceiro). Ou **Conceder perguntas** para dar um lote.
- Ou por variável: `IA_CONTAS_LIBERADAS=email@loja.com,outra@loja.com` (aceita e-mail do dono ou id da conta).

### 8.5 Desligar tudo (kill switch)

`IA_DESLIGADA=1` e um redeploy das variáveis (sem mudar código): o assistente mostra "temporariamente desligado", os botões das telas param de chamar a IA e o resumo semanal não roda. **`IA_PROVEDOR_FALSO` nunca deve existir em produção** — ele troca a IA real por respostas de teste.

### 8.6 Crons da IA

| Horário (UTC) | Rota | Faz |
|---|---|---|
| 09:30 todo dia | `ia-limpeza` | Apaga conversas paradas há mais de `IA_RETENCAO_DIAS` (90) |
| segunda, a cada 10 min das 11:00 às 12:50 | `ia-resumo-semanal` | Resumo da semana anterior (3 prioridades e riscos) para contas com assinatura ou liberação manual, salvo na Central de controle, com notificação para os ADMINs que não desligaram em Perfil. Cada execução para antes de 50 s e a próxima continua de onde parou; contas já resumidas na semana são puladas |

### 8.7 Onde acompanhar

**Admin → Créditos de IA**: perguntas vendidas, receita, consumo por dia, saldo em aberto e a vencer. **Admin → Visão geral**: custo estimado do mês (total e por conta), margem da IA, taxa de 👍 e erros do provedor nas últimas 24 h. **Admin → Feedback da IA** lista as respostas marcadas com 👎 (pergunta e resposta, sem os dados internos) para ajustar o prompt.

### 8.8 Kubo (agente que configura a loja)

O Kubo usa a mesma chave da Anthropic do Skubo IA (`ANTHROPIC_API_KEY`, mais `ANTHROPIC_WORKSPACE_ID` se a chave for de usuário), pelo mesmo `modules/ia/cliente.ts`. Não há chave nova para configurar. O custo dele **não sai das perguntas do cliente**: fica em `UsoIa` com os recursos `AGENTE_*` e conta num teto da plataforma.

- **Quando chama a IA:** só quando botão, formulário e regras locais não resolvem a resposta. Usa o modelo rápido (`IA_MODELO_RAPIDO`, Haiku 5.5), saída estruturada, até 300 tokens de resposta, 8 s de limite e uma nova tentativa só em erro de rede. A aba Ajuda também usa o modelo rápido, com a base de artigos.
- **Quanto custa:** com o provedor falso, cada leitura pelo modelo mandou cerca de 890 tokens e recebeu 45. No Haiku 5.5 (US$ 0,10 por milhão de entrada e US$ 0,50 por milhão de saída, até 100 mil tokens de prompt) isso dá uns US$ 0,0001 por resposta lida pelo modelo, ou US$ 0,00015 contando que o tokenizador novo conta uns 30% a mais. Com dólar a R$ 5,50, menos de R$ 0,001. A maioria das respostas sai por botão ou regra e não custa nada. Cada pergunta da Ajuda leva os artigos da base no prompt (uns 7 mil tokens) e sai por perto de meio centavo.
- **Teto da plataforma:** `AGENTE_TETO_MENSAL_CENTAVOS` (padrão 10000, R$ 100 por mês somando todas as contas). Em 80% chega um e-mail para os admins; em 100% o Kubo continua só com botões e regras até o mês virar.
- **Limites por conta:** em **Admin → Kubo → Avatar e regras**: chamadas de IA por dia por conta (padrão 200), perguntas da Ajuda por dia (padrão 30). Cada pessoa tem ainda 60 chamadas a cada 10 minutos.
- **Desligar:** o interruptor em **Admin → Kubo → Avatar e regras** (vale em até 1 minuto, sem deploy) ou `AGENTE_DESLIGADO=1` com redeploy das variáveis. Desligado, o botão redondo volta a abrir só o Skubo IA.
- **Retenção:** mensagens e transcrições do Kubo seguem `IA_RETENCAO_DIAS` (cron `ia-limpeza`). As alterações ficam, sem o texto livre do cliente, para dar para desfazer e auditar.

**Áudio (desligado na primeira versão).** O Kubo sai respondendo só por botão e texto. O áudio está pronto no código e liga com `AGENTE_AUDIO=1` e um novo deploy. Ligado, no Chrome e no Edge o próprio navegador transcreve, de graça; nos navegadores sem reconhecimento de voz (como o Firefox), o áudio vai para o provedor de `STT_PROVEDOR`, que tem chave e cobrança próprias. Sem provedor, o botão de microfone some nesses navegadores. Com `AGENTE_AUDIO` vazio, o microfone não aparece, a rota `/api/agente/transcrever` responde 404 e as variáveis `STT_*` não fazem efeito. Ao ligar, troque a saudação em **Admin → Kubo → Avatar e regras** para citar o áudio.

| Provedor | Variáveis | Modelo padrão | Preço conferido em 20/11/2026 |
|---|---|---|---|
| ElevenLabs | `STT_PROVEDOR=elevenlabs`, `ELEVENLABS_API_KEY` | `scribe_v2` (`scribe_v3` custa o mesmo e promete menos erro) | US$ 0,20 por hora de áudio, uns R$ 0,02 por minuto ([página de preços](https://elevenlabs.io/pricing/api)) |
| OpenAI | `STT_PROVEDOR=openai`, `OPENAI_API_KEY` | `gpt-transcribe` (o `gpt-4o-mini-transcribe` desliga em 26/02/2027) | US$ 0,0045 por minuto, uns R$ 0,025 ([página do modelo](https://developers.openai.com/api/docs/models/gpt-transcribe)) |

Uma resposta falada costuma ter 5 a 10 segundos, então fica abaixo de meio centavo. Para o admin mostrar o custo estimado, coloque o preço em `STT_PRECO_MINUTO_CENTAVOS` (por exemplo `2` para a ElevenLabs). `STT_MODELO` troca o modelo sem mudar código. `STT_PROVEDOR=falso` só funciona fora da produção da Vercel.

### 8.9 Equipe IA (Kubo gerente e Nina)

Agentes que trabalham nas lojas. Usam a mesma `ANTHROPIC_API_KEY` do Skubo IA, pelo mesmo `modules/ia/cliente.ts`. O custo de cada chamada é medido em micro centavos com a tabela de preços versionada e debita **créditos** da loja (1 por resposta, 5 por pedido ao Kubo).

**Ligar, em ordem.** Nada sai do lugar sem estas chaves:

1. `EQUIPE_IA=1` no servidor (sem ela, ninguém vê a Equipe IA).
2. Em **Admin → Equipe IA → Prontidão**, liste as contas liberadas (ou `EQUIPE_IA_CONTAS_LIBERADAS`). "Liberar para todas as lojas" só depois do piloto.
3. Interruptor geral em **Admin → Equipe IA** ligado (é o botão "Desligar em todas as lojas").
4. `EQUIPE_IA_ESCRITA=1` só depois de uma semana com ela desligada, comparando as respostas da Nina com as suas. Desligada, aprovar grava uma simulação e nada vai ao Mercado Livre.
5. Tópicos `questions` e `messages` assinados no app do Mercado Livre (DevCenter → Notificações) e as permissões de perguntas e mensagens. A prova só de leitura: `npx vercel env pull .env.producao --environment production`, `npm run verificar:ciclo21`, `npm run verificar:ciclo22` (reputação, conexão com pool, capacidades do modelo e limites de vazão) e `rm .env.producao`.

**Preços e tetos.** A tabela de preços dos modelos fica em **Admin → Equipe IA → Prontidão** (versionada; a primeira vem das variáveis `IA_PRECO_*`). Confira na página oficial da Anthropic antes de abrir para as lojas. O teto de cada loja é créditos do plano × 4,5 centavos (editável em **Planos e gastos**). O teto da plataforma é `EQUIPE_IA_TETO_DIARIO_CENTAVOS` e `EQUIPE_IA_TETO_MENSAL_CENTAVOS` (R$ 50 e R$ 500 por padrão); ponha também um limite de gasto no Console da Anthropic.

**Planos.** Preços, créditos, teste, gasto por trabalho e as premissas do simulador (taxa do Mercado Pago, imposto, infraestrutura) ficam em **Admin → Equipe IA → Planos e gastos**, numa versão nova da configuração comercial. O simulador não deixa salvar plano com pior caso negativo sem "aceito prejuízo" e motivo. Os pacotes avulsos são os mesmos do Skubo IA (**Admin → Preços e ofertas**).

**Vazão.** Os limites de chamadas por segundo ao Mercado Livre (do app e por vendedor) e ao modelo ficam em **Admin → Equipe IA → Prontidão**, em "Limites de vazão". Com `UPSTASH_REDIS_REST_URL` e `UPSTASH_REDIS_REST_TOKEN`, a contagem vai para o Redis; sem elas, para a tabela `baldes_vazao` do Postgres. Quando o Mercado Livre responde 429, o trabalho volta para a fila sem gastar tentativa. O padrão de chamadas ao modelo é 50 por minuto (o nível mais baixo da Anthropic) e vale para a plataforma inteira: com ele, a equipe faz cerca de 50 trabalhos por minuto somando todas as lojas. Antes de abrir para muitas lojas, ponha o limite do nível da sua conta na Anthropic (Console → Limits).

**Rastro e alertas.** Em **Admin → Equipe IA → Execuções**, cada trabalho tem o link do rastro, com os passos (contexto, chamada ao modelo, conferência, proposta, envio) e o tempo de cada um. Os alertas da plataforma aparecem na visão geral do admin.

**Áudio.** `EQUIPE_IA_AUDIO=1` mostra o microfone na barra de pedido (até 120 s). No Chrome e no Edge o ditado é do navegador; nos outros, o áudio vai para o `STT_PROVEDOR` da seção 8.8.

**Desligar.** Em **Admin → Equipe IA**, "Desligar em todas as lojas" (vale na hora, sem deploy). Por loja, em **Contas**: pausar a equipe, mudar o teto ou dar créditos, sempre com motivo na auditoria. Último recurso: `EQUIPE_IA=` vazio e redeploy.

**Testar sem a loja ver.** **Admin → Equipe IA → Testar** roda a Nina numa conta e anúncio escolhidos, sem publicar, sem debitar e sem gastar o teto da loja. `npm run avaliar:equipe` (precisa da chave real e gasta dinheiro) mede as 120 perguntas da avaliação. `npm run avaliar:caio` e `npm run avaliar:lia` (sem modelo, de graça) conferem 60 casos de cada.

**Rotinas e reunião.** As rotinas dos agentes e as que a loja cria na Agenda rodam no mesmo cron `equipe-ia-fila`, antes da fila, com metade do tempo da rodada (20 s): elas entram em lotes de 200, 10 de cada vez, e o que sobra fica para o minuto seguinte. A reunião da semana é uma rotina do Kubo (sexta, 17h de Brasília). O teste de carga (`npm run carga:equipe -- --lojas 1000 --limpar`, só em Postgres descartável) mede as perguntas e as rotinas dos sete agentes vencendo no mesmo minuto.

**Chave própria.** Precisa de `TOKEN_ENCRYPTION_KEY` (a mesma que cifra os tokens do Bling e do ML); sem ela a tela diz que o recurso não está disponível. O preço e o número de contas do plano ficam em **Admin → Equipe IA → Planos e gastos**, em "Plano de chave própria" e "Chave própria à venda" (desligado até você ligar). Com a chave da loja, a chamada não passa pela vazão nem pelo teto da plataforma: o limite é o da conta da loja na Anthropic e o limite mensal que a loja escolhe.

### 8.10 Conector do Skubo para a Claude

Servidor MCP em `/api/mcp`, com OAuth 2.1 (PKCE) do próprio Skubo. Não gasta IA do Skubo: quem responde é a Claude do cliente.

1. `CONECTOR_MCP=1` no servidor. Vazio, as rotas respondem 404 e o cartão some de Integrações.
2. `NEXT_PUBLIC_APP_URL` certo (`https://www.skuboapp.com`): o endereço do conector e os metadados saem dele. Os metadados ficam em `/.well-known/oauth-protected-resource` e `/.well-known/oauth-authorization-server`.
3. Teste com a sua conta: Integrações → Claude, copie o endereço, adicione na Claude como conector personalizado e permita. Pergunte "quanto a loja faturou este mês?".

Limites: 60 consultas por minuto e 1.000 por dia por conexão (pelo mesmo rate limit do resto do app); cada chamada fica em `chamadas_conector`. O acesso dura 1 hora e a renovação 30 dias. Revogar pela tela derruba na hora.


## 9. O que cada loja configura dentro do app

A tela **Configurar minha loja** (`/comecar`) guia isso em 4 fases. Depois de criar a conta, o lojista já cai nela.

### Fase 1 — Conectar
1. **Mercado Livre** (Integrações → Conectar).
2. **Bling** — ao voltar, a sincronização de produtos e estoque abre sozinha.
3. **Notificações** — confirma que os webhooks estão chegando.

### Fase 2 — Catálogo e estoque
4. **Trazer o catálogo** — produtos, custo, EAN, kits e estoque do Bling; anúncios e Full do ML.
5. **Vincular anúncios** — Anúncios e vínculos → aplicar sugestões. As sugestões agora acham kits do Bling pelo SKU e incluem anúncios pausados.
6. **Custos** — produtos sem custo aparecem em Produtos → filtro "Sem custo" (ou importe planilha).
7. **Fornecedores e prazos** — necessários para a Reposição montar pedidos.

### Fase 3 — Financeiro
8. **Impostos e modo de faturamento** (Financeiro → Configurações). Sem alíquota o DRE ignora imposto.
9. **Despesas fixas** (Lançamentos, com recorrência).
10. **Meta do mês**.
11. **Saldo do Mercado Pago**.

### Fase 4 — No dia a dia
12. **Instalar no celular** (PWA).

### Operação (tarefas e ideias)
Nada a configurar no servidor além do cron `tarefas-diario`. No primeiro acesso a `/operacao`, a loja ganha o quadro "Operação da loja" (A fazer, Fazendo, Aguardando, Feito) e as etiquetas de e-commerce (Compras, Estoque, Full, Anúncios, Financeiro, Atendimento, Marketing, Fiscal). Sugestão para o lojista: em **Meu dia → Ver rotinas sugeridas**, criar as rotinas da semana; o administrador ajusta quadros, colunas e etiquetas no ícone de engrenagem do quadro.

### Equipe
Usuários → Convidar → escolher papel. O convite vai por e-mail (e dá para copiar o link ou mandar pelo WhatsApp), vale 7 dias e pode ser reenviado ou renovado. O limite de pessoas por conta vem da configuração comercial (padrão: sem limite). Quem já tem login no Skubo (sem loja própria) só precisa entrar com o mesmo e-mail. O administrador remove pessoas na mesma tela; quem quiser sair usa **Perfil → Sair desta equipe**.

---

## 10. Rotina recomendada para o lojista

| Quando | Onde | O quê |
|---|---|---|
| Todo dia | Visão geral | Faturamento de hoje com frete, margem, o que vendeu |
| Todo dia | Central de controle | Itens "Resolver agora" (estoque zerado vendendo, margem negativa, anúncio sem vínculo) |
| 2× por semana | Reposição | Gerar pedidos de compra e envio para o Full |
| Toda semana | Saúde dos anúncios | Pausados, sem estoque, Full baixo |
| Fim do mês | Financeiro → Conferência | Confere com o ML e corrige o que faltar |
| Fim do mês | DRE | Lucro líquido com despesas lançadas |
| Todo dia | Operação → Meu dia | O que está atrasado e o que vence hoje; anotar o que surgir na captura rápida |
| Toda segunda (plano IA) | Central de controle | Ler o resumo semanal e seguir as 3 prioridades |
| Quando bater a dúvida (plano IA) | Assistente (`Ctrl/Cmd + J`) | Perguntar "o que preciso comprar esta semana?", "por que minha margem caiu?" |

---

## 11. O que o Skubo já tem e vale destacar na venda

- **Lucro real por venda**: tarifa e frete vindos do pagamento do Mercado Pago, não estimados; imposto pela alíquota da conta; CMV pelo custo médio de cada item, kits explodidos nos componentes.
- **Conferência com o Mercado Livre**: prova, mês a mês, que os números batem com o painel do ML.
- **Faturamento com frete e em nota fiscal**: igual ao que o lojista vê no Bling/Mercado Turbo, com a tabela por dia.
- **Reposição local + Full**: demanda real, estoque em trânsito, pedidos em aberto e ponto de pedido por fornecedor; gera os pedidos de compra.
- **Central de controle com nota de saúde** e o **Skubo IA**: assistente que responde com os números da loja, explicações em cada tela e resumo semanal, pago por pergunta, sem mensalidade.
- **Indique e ganhe**: cada loja indicada que assina vale dias grátis para quem indicou.
- **Equipe com papéis** (compras, estoque, vendas, leitura) e custo escondido para quem não pode ver.
- **Funciona no celular** como app instalado, com leitor de código de barras para saídas e conferência.

---

## 12. Checklist de ida ao ar

- [ ] Variáveis da seção 1 preenchidas no ambiente de produção
- [ ] Blob da Vercel conectado ao projeto (`BLOB_READ_WRITE_TOKEN`) para fotos, logo e imagens do Bling
- [ ] App do ML com redirect e webhook do domínio de produção
- [ ] App do Bling com link de redirecionamento e **todos** os escopos da seção 3 (inclusive Notas fiscais)
- [ ] `PLATFORM_ADMIN_EMAILS` com o seu e-mail
- [ ] Deploy feito (migrações aplicadas pelo build)
- [ ] Conectar a própria loja: ML, Bling, ver a Central de controle sem item de integração
- [ ] Abrir `/admin` e conferir os números
- [ ] (Opcional) `admin.` no DNS + `ADMIN_HOST` + `AUTH_COOKIE_DOMAIN`
- [ ] `ANTHROPIC_API_KEY`, preços `IA_PRECO_*` conferidos e teto de gasto no console da Anthropic (seção 8)
- [ ] `IA_PROVEDOR_FALSO`, `MP_PROVEDOR_FALSO` e `EMAIL_PROVEDOR` **ausentes** em produção
- [ ] Backup do banco antes do deploy do Ciclo 16
- [ ] Resend: domínio verificado (SPF, DKIM), DMARC criado, webhook cadastrado, e-mail de teste chegando na caixa de entrada (seção 6)
- [ ] `DESCADASTRO_SEGREDO` gerado
- [ ] Mercado Pago testado no sandbox (seção 5) e só então `MP_ACCESS_TOKEN` + `MP_WEBHOOK_SECRET` de produção
- [ ] Assinatura antiga do add-on da IA cancelada no painel do Mercado Pago, se existir
- [ ] Admin → Preços e ofertas conferido; contas internas marcadas como teste interno
- [ ] (Opcional) Meta: pixel + token da API de conversões, `META_CAPI_TESTE` removido depois do teste (seção 7)
- [ ] Plano da Vercel aceita crons de 5 em 5 minutos
- [ ] Ciclo 18: backup do banco e ensaio da migração (seção "Go-live" de `docs/AUDITORIA-CICLO-18.md`)
- [ ] `PLATFORM_ADMIN_EMAILS` só com o e-mail da leapstore; outra conta recebe 404 em `/admin`
- [ ] Áudio do Kubo desligado na primeira versão: `AGENTE_AUDIO` vazio e nenhuma variável `STT_*` na Vercel
- [ ] Nenhuma chave nova para o Kubo: ele usa a mesma `ANTHROPIC_API_KEY` que o Skubo IA já usa em produção
- [ ] Textos das perguntas e a saudação do Kubo revisados em Admin → Kubo → Perguntas
- [ ] Uma conversa real até 100%, com um desfazer, e o envio de um XML de NF-e de compra de verdade
- [ ] Equipe IA (Ciclo 21): migrações do ciclo aplicadas e conversão de perguntas para créditos conferida em **Admin → Créditos de IA** (seção 8.9)
- [ ] `EQUIPE_IA_ESCRITA` vazio até a semana de comparação terminar; `ML_PROVEDOR_FALSO` ausente
- [ ] Tópicos `questions` e `messages` assinados no DevCenter e `npm run verificar:ciclo21` rodado
- [ ] Preços dos modelos conferidos em **Admin → Equipe IA → Prontidão** e limite de gasto no Console da Anthropic
- [ ] `npm run avaliar:equipe` dentro da meta com o modelo real
- [ ] Termos e privacidade da Equipe IA revisados pelo advogado
