# Manual do usuário do Skubo

Guia rápido das telas principais. A mesma versão, com os mesmos textos, está disponível dentro do app em **menu do usuário → Ajuda → Manual do usuário** (`/ajuda/manual`).

## Primeiros passos

1. Conecte o **Mercado Livre** e o **Bling** em Integrações (menu lateral).
2. Logo depois de conectar o Bling, o Skubo já traz produtos, custos e estoque. Se faltar alguma permissão no app do Bling, a tela de Integrações mostra qual marcar.
3. Em Anúncios e vínculos (Mercado Livre), vincule cada anúncio ao produto certo do seu catálogo. Um anúncio sem vínculo não entra no cálculo de custo, margem ou reposição.
4. Preencha o custo dos produtos que ainda não têm (em Produtos ou direto na ficha do produto). Sem custo não tem margem.

O passo a passo **Configurar minha loja** (`/comecar`) guia por essas etapas na ordem, com uma barra de progresso.

## Configurar com o Kubo

O **Kubo** é o ajudante que deixa a loja pronta, uma pergunta por vez. Ele fica no botão redondo no canto de baixo, à esquerda, com o número de pendências. Na primeira vez ele abre sozinho alguns segundos depois de você entrar. Para desligar isso, use **Perfil → Deixar o Kubo abrir sozinho**.

- **Configurar**: o Kubo pergunta o que falta na ordem do que mais pesa no lucro, começando pelo custo dos produtos que mais vendem, depois fornecedor, prazo, impostos e o resto. Responda pelos botões ou escrevendo do seu jeito ("uns 18 reais", "compro da Casa das Embalagens, chega em 10 dias").
- **Vou salvar**: antes de gravar, o Kubo mostra um cartão com o valor de hoje e o novo. Nada muda sem você tocar em **Confirmar**. Se já existia um valor, ele pergunta se é para manter ou trocar.
- **Corrigir e desfazer**: **Corrigir** abre um formulário com o que ele entendeu. Depois de salvar, a mensagem tem **Desfazer** por 24 horas. Se o dado mudou de novo por outra tela, ele avisa e não desfaz.
- **Pular por agora** esconde a pergunta por 7 dias. **Não sei** também vale como resposta.
- **Nota de compra**: em **Tenho a nota de compra (XML)**, mande o XML da NF-e do fornecedor. O Kubo lê custo, embalagem, código e fornecedor, casa os itens com os seus produtos e mostra tudo num cartão só. Item sem par vira pergunta depois.
- **Ajuda**: dúvida de uso ("como conecto o Bling?") vai para a aba **Ajuda**, que responde com o manual e mostra de onde tirou a resposta. Se não souber, ele oferece passar para a equipe, e a resposta chega na conversa, nas notificações e por e-mail. O botão **Voltar para a pergunta** leva de volta para onde você estava.
- **Perguntar sobre a loja** é o Skubo IA, que analisa os números e usa as suas perguntas da IA. Configurar e tirar dúvidas com o Kubo não gasta perguntas.
- Na Central de controle, em Produtos e na Reposição, os botões **Resolver com o Kubo** abrem direto na pergunta daquela pendência.

O Kubo grava só dentro do Skubo, nunca no Bling ou no Mercado Livre.

## Central de controle

`/controle` dá uma nota de 0 a 100 para a saúde da loja e lista, por ordem de urgência, o que está distorcendo os números ou travando vendas: produto que vende e está sem estoque, sem custo, margem negativa, anúncio sem vínculo, vendas sem custo no DRE, imposto não configurado, despesas do mês não lançadas, integração desconectada. Cada item tem o botão que leva direto para resolver e, com o Skubo IA, o botão **Perguntar sobre isto**. No plano com IA, a análise lê tudo isso e devolve as prioridades do mês, e toda segunda chega o resumo da semana.

## Tarefas e ideias (Operação)

A área **Operação** (menu **Tarefas e ideias**; no celular, **Tarefas** no menu de baixo) é onde a equipe combina quem faz o quê e até quando. É também onde as ideias não se perdem.

- **Meu dia** (`/operacao`): o que está com você: atrasadas, para hoje, próximos 7 dias e sem prazo. Toque no círculo para concluir (dá para desfazer).
- **Anotar rápido**: escreva no campo do topo do jeito que você fala, por exemplo "Cobrar fornecedor amanhã @ana #compras !alta". O Skubo entende a pessoa (`@`), a etiqueta (`#`), a prioridade (`!urgente`, `!alta`, `!baixa`) e o prazo (hoje, amanhã, sexta, 15/12, às 14h) e mostra o que entendeu antes de criar.
- **Quadros**: colunas A fazer → Fazendo → Aguardando → Feito. Arraste os cartões (no celular, segure o cartão ou use o menu **…** → Mover para). Colocar em "Feito" conclui a tarefa. O administrador cria quadros (Lançamentos, Marketing…), colunas, limite de cartões por coluna e etiquetas.
- **Detalhe da tarefa**: responsável, prazo (dia e hora), prioridade, etiquetas, repetição, descrição, checklist, comentários (use `@` para chamar alguém) e histórico de tudo o que mudou.
- **Rotinas**: tarefas que se repetem (todo dia, toda semana em certos dias, todo mês). Ao concluir, a próxima já aparece com o novo prazo. Em Meu dia, **Ver rotinas sugeridas** traz as rotinas mais comuns de quem vende no Mercado Livre (perguntas do ML, envio para o Full, conferência do mês…).
- **Lista** e **Calendário**: todas as tarefas com filtros (pessoa, etiqueta, prioridade, atrasadas, concluídas, arquivadas). No calendário do computador, arraste a tarefa para outro dia para mudar o prazo; no celular, ele vira uma agenda por dia.
- **Ideias e notas**: mural da equipe para ideias (que todos podem apoiar 👍) e notas (combinados, contatos, horários). Marque **Só eu vejo** para uma nota privada, nem o administrador vê. **Virar tarefa** transforma a ideia em tarefa.
- **Direto das outras telas**: **Criar tarefa** na Central de controle, na Reposição, na Saúde dos anúncios, na ficha do produto e no pedido de compra. A tarefa já vem preenchida, com o link de volta, e não duplica se alguém clicar de novo.
- **Avisos**: quando passarem uma tarefa para você, te mencionarem ou comentarem numa tarefa sua, chega uma notificação. Por e-mail também, e todo dia às 8h vem um resumo do que está atrasado ou vence hoje. Dá para desligar em **Perfil → Tarefas**.
- Quem tem acesso só de leitura vê tudo, mas não muda nem recebe tarefas.

## Assistente IA (Skubo IA)

O Skubo IA é um analista de e-commerce que conversa com os números da sua loja. Abra pelo botão de brilho no canto da tela, pelo atalho **Ctrl + J** (Cmd + J no Mac) ou pelo menu **Início → Assistente IA** (`/ia`, em tela cheia).

**O que dá para perguntar.** Tudo o que o Skubo sabe da sua loja: estoque, reposição, Full, anúncios, vendas, margem, faturamento com frete, cadastro e a Central de controle. Exemplos:

- "O que preciso comprar esta semana?"
- "Por que minha margem caiu este mês?"
- "Quais anúncios estão perdendo venda?"
- "Compare este mês com o mês passado."
- "Quanto faturei com frete ontem?"
- "Como está o Borrifador 500 ml?"
- "O que está atrasado na equipe?"

Enquanto pensa, ele mostra o que está consultando ("Consultando a reposição…") e, na resposta, diz em qual tela você confere cada número. As sugestões de pergunta mudam conforme a tela aberta. Enter envia, Shift + Enter quebra a linha, **Parar** interrompe, e 👍/👎 ajudam a melhorar as respostas.

**Dentro das telas.** Os botões com o ícone de brilho explicam o número na hora: **Por que essa sugestão?** em cada linha da Reposição, **Resumo do produto** na ficha do produto, **Explicar variação** na Visão geral e no Financeiro, **Plano de ação** na Saúde dos anúncios e **Perguntar sobre isto** em cada item da Central de controle.

**Resumo semanal.** Toda segunda de manhã a Central de controle recebe o resumo da semana anterior com 3 prioridades e os riscos. Quem é administrador da conta recebe um aviso; dá para desligar em **Perfil → Notificações**.

**Cuidados.** A IA só lê os dados. Ela nunca altera produtos, pedidos ou anúncios, e pode errar: confira sempre na tela indicada.

**Quem vê o quê.** Cada pessoa vê só as próprias conversas. O assistente respeita o papel de quem pergunta: quem não pode ver custo e margem não recebe esses números nem pela IA.

**Privacidade.** As conversas ficam guardadas por 90 dias e você pode apagar qualquer uma no histórico; o dono da conta pode apagar todas em **Ajustes → Skubo IA**. Para responder, os números da loja são enviados à Anthropic, a empresa do modelo de IA, sem dados pessoais de compradores; pelos termos comerciais da Anthropic, esses dados não são usados para treinar modelos.

**Quanto custa.** A IA funciona com perguntas, sem mensalidade. Veja **Perguntas da IA** logo abaixo.

## Perguntas da IA

Cada loja tem um saldo de perguntas, mostrado no topo do assistente e em **Ajustes → Skubo IA**.

- **Grátis para começar.** Toda loja nova ganha perguntas para testar (válidas por 14 dias). Quem entrou pelo link de indicação de outra loja ganha perguntas extras.
- **O que gasta.** Cada pergunta no assistente gasta 1, e cada análise da Central de controle também. As explicações dentro das telas ("Por que essa sugestão?", "Explicar variação"…) são grátis até um limite por dia, e o resumo semanal de segunda é grátis para quem assina o Skubo. Se a resposta falhar, a pergunta volta para o saldo.
- **Comprar mais.** No assistente, em **Ajustes → Skubo IA** ou em **Assinatura**: escolha um pacote e pague por Pix ou cartão no Mercado Pago (abre em outra aba). As perguntas entram sozinhas assim que o pagamento é aprovado. Pacote não é mensalidade: não renova sozinho.
- **Validade.** Perguntas compradas valem 1 ano; o saldo usa primeiro as que vencem antes. Quando sobrarem 3 ou menos, o assistente avisa e você recebe um e-mail.
- **Quem compra.** Qualquer pessoa da equipe que use a IA vê o saldo; o saldo é da loja, não da pessoa.

## Faturamento com frete

O cartão **Quanto foi faturado de verdade** (Visão geral e Financeiro) mostra o faturamento de três jeitos: só produtos (igual ao Mercado Livre), com frete (produtos + frete pago pelo comprador, que é o total da nota fiscal de venda) e em nota fiscal (soma das notas de saída autorizadas no Bling). "Ver por dia" abre a tabela diária e "Trazer notas do Bling" atualiza as notas na hora. Elas também são atualizadas sozinhas todo dia.

## Equipe

Em Usuários (`/usuarios`), convide quem trabalha com você e escolha o papel (compras, estoque, vendas ou só leitura). O convite chega por e-mail e você também pode copiar o link ou mandar pelo WhatsApp. Ele vale 7 dias: se a pessoa não aceitar a tempo, use **Renovar**; se o e-mail não chegou, **Reenviar**. A pessoa cria a senha ou entra com o Google usando o e-mail convidado. Se ela já tinha login no Skubo sem loja própria, basta entrar. Você recebe um aviso quando o convite é aceito.

Para tirar alguém da equipe, use o botão de remover na linha da pessoa: ela perde o acesso aos dados da loja na hora e recebe um e-mail. Quem quiser sair por conta própria usa **Perfil → Sair desta equipe**. Só o administrador da conta convida, troca papéis e remove.

## Assinatura e teste grátis

Toda loja começa com **7 dias grátis, sem cartão**. Em **Assinatura** (`/assinatura`) você vê quantos dias faltam e escolhe o plano, mensal (o primeiro mês pode ter desconto) ou anual, e paga pelo Mercado Pago. Os preços estão sempre em `/planos`.

- **Assinar durante o teste** não faz você perder os dias que faltam: o cartão é autorizado agora e a primeira cobrança só acontece no fim do teste.
- **Cupom de desconto**: digite no campo de cupom antes de assinar.
- **Cancelar**: em Assinatura, a qualquer momento. O acesso continua até o fim do período já pago. Ao cancelar, perguntamos o motivo (opcional). Isso ajuda muito a melhorar o Skubo.
- **Pagamento recusado**: o Mercado Pago tenta de novo nos dias seguintes e o Skubo continua funcionando por 5 dias; troque o cartão em Assinatura.
- **Teste ou assinatura vencidos**: o Skubo leva quem é administrador para a tela de planos. Quem é da equipe vê o aviso de que a assinatura venceu e pode clicar em **Avisar o responsável**. Nenhum dado é apagado: assinando de novo, tudo volta como estava.
- Só o administrador da conta assina, troca de plano ou cancela.

## Indique e ganhe

Em **Indique e ganhe** (`/indique`, no menu lateral) estão o seu link e o seu código (`SKU-…`). Mande para outros vendedores pelo WhatsApp ou copie.

- Quem entra pelo seu link (ou digita o código no cadastro) ganha perguntas extras da IA.
- Quando a loja indicada **paga a assinatura** e passa a carência de alguns dias, você ganha **dias grátis de Skubo**. As regras atuais (quantos dias, carência, limite por ano) aparecem na própria tela e no regulamento.
- Os dias entram sozinhos: durante o teste, o teste fica mais longo; no plano mensal, viram desconto na próxima cobrança (ou a cobrança é pulada quando os dias cobrem o mês); no anual, o período é estendido.
- A tela mostra cada indicação e em que pé está (criou a conta, conectou o Mercado Livre, assinou, recompensa liberada). Indicar a própria loja, outra loja sua ou usar o mesmo pagamento não vale.
- Para pedir o link, primeiro confirme o seu e-mail (o banner no topo reenvia o link de confirmação).

## Sua conta e seus dados

- **Esqueci a senha**: na tela de entrada, **Esqueci minha senha**. O link chega por e-mail e vale 1 hora. Depois da troca, os outros aparelhos saem da conta.
- **Confirmar o e-mail**: o link chega no cadastro; se não chegou, use **Reenviar link** no banner do topo.
- **E-mails que você recebe**: em **Perfil → Comunicações** você escolhe receber ou não novidades e dicas. Avisos de segurança, cobrança e recibos sempre chegam. Todo e-mail de novidades tem o link para sair da lista.
- **Seus dados (LGPD)**: em **Perfil → Privacidade e seus dados** dá para baixar uma cópia dos seus dados e pedir a exclusão da conta. Os detalhes estão na Política de Privacidade (`/privacidade`).

## Saúde dos anúncios

`/mercado-livre` mostra o que precisa de atenção nos seus anúncios ativos, agrupado por tipo de problema: preço abaixo do custo, sem estoque, estoque Full baixo, pausado, sem vínculo, sem tarifa ou frete sincronizados. Cada grupo tem um botão que leva direto pra resolver.

## Vendas e lucro

`/financeiro/vendas` tem duas abas: **Por venda** (cada pedido, com o lucro calculado) e **Por produto** (ranking de quem mais dá margem). O frete de cada venda vem dos custos do envio no Mercado Livre e é separado em três partes: o que o comprador pagou, o que você pagou e o que o Mercado Livre subsidiou. Só a sua parte entra como custo.

## De onde veio este número

Os números com sublinhado pontilhado abrem a conta ao clicar: cada parcela, de onde ela veio e um selo. **Confirmado** é dado do Mercado Livre, do Mercado Pago ou seu; **estimado** é uma regra ou média enquanto o dado real não chega; **faltando** quer dizer que falta cadastrar algo, como o custo. Aparece no lucro de cada venda, na margem de cada anúncio, na margem por produto, no faturamento com frete, no custo por unidade e no ROAS de equilíbrio.

## Impostos

`/financeiro/impostos` guarda o perfil fiscal da loja (regime, anexo do Simples, UF, se a nota leva o frete, a opção do IBS/CBS para 2027) e a alíquota de cada mês. No Simples a alíquota muda todo mês: lance a que o contador passar (ou peça para o Kubo). O imposto de cada venda usa a alíquota do mês em que ela foi feita, sobre o produto e o frete do comprador quando a nota leva o frete. O Skubo mostra ao lado uma alíquota calculada pelo seu faturamento dos últimos 12 meses e avisa se ela ficar longe da do contador ou se a loja mudou de faixa. Dá para lançar o DAS pago e comparar com o estimado.

## Mercado Ads

`/anuncios` mostra quanto cada anúncio pago devolve de lucro: gasto, vendas diretas e indiretas, ROAS, ACOS, TACOS, a margem antes do anúncio e o **ROAS de equilíbrio** (o mínimo para não ter prejuízo). Cada anúncio ganha uma recomendação: subir o ROAS alvo, tirar da campanha, pausar até repor o estoque ou anunciar um produto com boa margem. O Skubo só lê o Mercado Ads; as mudanças você faz lá. As regras (lucro mínimo, dias avaliados, estoque mínimo) ficam no fim da tela.

## Produto vivo, parado ou fora de linha

Cada produto tem um estado: **novo** (cadastrado há menos de 30 dias), **ativo**, **parado** (sem venda há 90 dias, prazo que dá para mudar), **sem anúncio** (nenhum anúncio ativo) ou **fora de linha** (marcado por você em Produtos, no botão da linha). Reposição, pendências, Kubo e a nota da Central só olham novo e ativo; o Financeiro continua mostrando tudo. Produto inativo no Bling que ainda vende continua vivo, com o aviso "inativo no Bling".

## DRE (Financeiro)

`/financeiro/dre` mostra o resultado do período em cascata: receita → custo da mercadoria → tarifas e frete → despesas fixas rateadas → resultado final. Cada linha tem uma explicação de onde o número vem.

## Reposição

`/reposicao` sugere quanto comprar de cada produto, com base na venda real dos últimos dias (incluindo saída manual e venda de kit explodida nos componentes) e no estoque disponível (local + Full + pedidos de compra já em aberto). "Gerar pedidos" monta rascunhos de pedido de compra agrupados pelo fornecedor principal de cada produto.

## Ajustes

Uma tela só (`/ajustes`) pra conta, loja e marca, impostos e faturamento, prazo padrão de reposição, status das integrações, link pro Financeiro e aparência (tema claro/escuro).

## Celular

O app funciona instalado na tela de início do celular (PWA). Guia completo em **Ajuda → Instalar no celular** (`/ajuda/celular`). Uma vez instalado, a navegação de baixo e o botão "+" flutuante facilitam o uso com uma mão.

## Suporte

Dúvida ou problema que este manual não resolveu: fale com quem administra sua conta do Skubo.
