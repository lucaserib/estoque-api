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
- **Perguntar sobre a loja** é o Skubo IA, que analisa os números e usa os créditos de IA da loja. Configurar e tirar dúvidas com o Kubo não gasta créditos.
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

## Kubo, a conversa com a sua loja (Skubo IA)

O Skubo IA é um analista de e-commerce que conversa com os números da sua loja. Abra pelo Kubo no canto da tela, pelo atalho **Ctrl + J** (Cmd + J no Mac) ou pelo menu **Início → Kubo** (`/ia`, em tela cheia). Você não precisa escolher a aba: escreva o que quiser no Kubo. Pergunta de número vai para Perguntar sobre a loja, pedido para a equipe vai para a aba Equipe e dúvida de uso vai para a Ajuda. O Kubo avisa para onde mandou. Nas telas de Reposição, Produtos, Financeiro e Mercado Ads, o botão **Pedir à equipe** abre o pedido já com o assunto da tela.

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

**Quanto custa.** A IA funciona com créditos, sem mensalidade. Veja **Créditos de IA** logo abaixo.

## Créditos de IA

Cada loja tem um saldo de créditos, mostrado no topo do assistente e em **Ajustes → Skubo IA**.

- **Grátis para começar.** Toda loja nova ganha créditos para testar (válidos por 14 dias). Quem entrou pelo link de indicação de outra loja ganha créditos extras.
- **O que gasta.** Cada pergunta no assistente gasta 5 créditos, e cada análise da Central de controle também. Na Equipe IA, cada trabalho gasta o que aparece em **Planos e conexão**. As explicações dentro das telas ("Por que essa sugestão?", "Explicar variação"…) são grátis até um limite por dia, e o resumo semanal de segunda é grátis para quem assina o Skubo. Se a resposta falhar, os créditos voltam para o saldo.
- **Comprar mais.** No assistente, em **Ajustes → Skubo IA** ou em **Assinatura**: escolha um pacote e pague por Pix ou cartão no Mercado Pago (abre em outra aba). Os créditos entram sozinhos assim que o pagamento é aprovado. Pacote não é mensalidade: não renova sozinho.
- **Validade.** Créditos comprados valem 1 ano; o saldo usa primeiro os que vencem antes. Quando sobrarem 15 ou menos, o assistente avisa e você recebe um e-mail.
- **Quem compra.** Qualquer pessoa da equipe que use a IA vê o saldo; o saldo é da loja, não da pessoa.

## Equipe IA

A Equipe IA são sete agentes que trabalham na sua loja dentro dos limites que você define, num escritório que mostra o trabalho acontecendo. O **Kubo** recebe os seus pedidos e divide o trabalho, a **Nina** responde perguntas e mensagens de pós-venda, o **Caio** prepara a resposta das reclamações, a **Lia** cuida das descrições dos anúncios, o **Beto** olha estoque e compras, a **Duda** sugere preço e o **Téo** sugere ajustes no Mercado Ads. Quem entra na sua equipe depende do plano. Abra pelo menu **Equipe IA → Sala de comando** (`/equipe-ia`). Se o menu não aparece, a Equipe IA ainda não está liberada para a sua loja.

**A sala.** No alto fica a barra de pedidos. Logo abaixo, **O dia da loja** mostra uma linha por agente, das 0h às 24h: cada ponto é um trabalho feito, o anel vazio é algo esperando você, a faixa clara é o horário de silêncio e o traço marca o agora. No **escritório da equipe** cada agente está na mesa dele, de uniforme na cor da sua loja e com a sua logo no crachá e no letreiro, com uma etiqueta do que está fazendo. Ao lado fica a escalação: quem está na equipe, o estado de cada um e o plano. Toque num agente para ligar, desligar, mudar o nível ou abrir a página dele. Quem não vem no seu plano aparece em cinza, com o plano que o traz. **Trabalho poupado** mostra 8 semanas de tempo que a equipe tirou de você (e o custo de IA, para quem vê custo), e **Tempo até a resposta** mostra a mediana dos últimos 7 dias. A reputação no Mercado Livre aparece ao lado, lida direto do Mercado Livre.

**Página do agente.** Em **Equipe IA → Sala de comando**, toque no agente e em "Ver a página". Ela mostra os números de hoje, os últimos 30 dias, o nível e quanto falta para o Faz com limite, os limites e a rotina, o que você ensinou (dá para ligar e desligar cada regra), as decisões recentes com o motivo e, para quem vê custo, o custo do ciclo.

**O que cada agente faz.**
- **Caio, reclamações.** Às 8h e às 16h, e sempre que o Mercado Livre avisa, ele junta pedido, envio, mensagens, o que o comprador pede e o prazo, e deixa a resposta pronta para você aprovar. Com 24 horas ou menos de prazo, o aviso chega mesmo no horário de silêncio. Três reclamações do mesmo motivo no mesmo produto em 30 dias viram uma tarefa. Ele nunca reembolsa, aceita devolução ou abre mediação.
- **Lia, anúncios.** Aos domingos ela revisa os anúncios ativos. Descrição curta vira uma descrição nova, montada com a ficha, a garantia e as respostas que você já aprovou, para você comparar com a de hoje. Anúncio com menos de 3 fotos vira tarefa. Ela não mexe em título, preço nem fotos, e a descrição publicada pode ser desfeita por 24 horas.
- **Beto, estoque e compras.** Às 7h ele deixa um rascunho de pedido de compra por fornecedor, cria tarefa para o envio ao Full e para produto sem fornecedor, e avisa a Duda e o Téo quando um anúncio vai acabar em 5 dias. Aprovar cria o pedido no Skubo. Nada vai ao fornecedor.
- **Duda, preço.** Todo dia ela sugere até 5 preços: sobe quando a venda dá prejuízo ou o estoque está curto, propõe preço de saída para produto parado sem passar da margem mínima e mostra quanto sobra por venda antes e depois. Por enquanto ela só sugere: quem muda o preço é você.
- **Téo, Mercado Ads.** Todo dia ele compara o gasto de cada anúncio com o lucro e sugere pausar até repor, tirar da campanha, subir o ROAS alvo ou anunciar. Por enquanto ele só sugere e nunca aumenta orçamento nem cria campanha.

**Primeiros passos.** Com o Mercado Livre conectado, aceite os termos e toque em **Ligar a Nina**. Ela liga no nível Sugere, busca as perguntas sem resposta dos últimos 7 dias e a loja ganha créditos de teste por 7 dias.

**Como a Nina responde.** Para cada pergunta ela lê a ficha do anúncio, as respostas que você já deu e as regras da loja, escreve a resposta e confere os fatos antes de mostrar. Pergunta repetida, como "tem estoque?", sai pela regra da loja, sem gastar crédito. Pedido de desconto, reclamação, Procon, saúde e pedido de contato por fora vão sempre para você. Ela nunca promete prazo, reembolso nem troca.

**Níveis de liberdade.** Observa: só mostra o que faria. Sugere (o padrão): deixa a resposta pronta e espera o seu ok. Faz com limite: responde sozinha o que está dentro do limite, e só aparece depois de 20 aprovações com 90% sem mudança. Três recusas seguidas ou duas correções de fato em 24 horas voltam a Nina para Sugere.

**Aprovações.** Em **Equipe IA → Aprovações** fica o que espera você, por prazo: a pergunta, a resposta (dá para editar), de onde veio cada fato e o que pode dar errado. Aprove, aprove com o seu texto (marque "usar sempre assim" para a Nina aprender), recuse com o motivo ou pergunte à Nina por que ela respondeu assim. Dá para aprovar várias respostas de uma vez e filtrar por tipo. Resposta publicada no Mercado Livre não tem desfazer. A descrição que a Lia troca pode ser desfeita por 24 horas, se ninguém mudou a descrição depois.

**Pedidos para você.** Quando um agente precisa de algo que só você ou um agente que ainda não está na equipe faria (por exemplo, completar a voltagem na ficha de um anúncio), o pedido chega nas Aprovações. Faça no Mercado Livre ou no Skubo e toque em **Feito**, ou **Dispensar**, com motivo se quiser. A equipe não faz essa parte sozinha.

**Pedir ao Kubo.** Na barra no alto da sala, escreva ou fale, por exemplo "Nina, responde as perguntas em aberto de hoje". O Kubo diz o que vai fazer e cria os trabalhos, que aparecem na sala. Na primeira vez que o navegador for ouvir, o Skubo avisa que o ditado pode passar pelo fabricante do navegador.

**Resumo do dia.** Às 8h o Kubo deixa na sala o resumo de ontem: perguntas respondidas, tempo de resposta, o que espera você e uma ação. Ligue o envio por e-mail em **Personalizar**.

**Diagnóstico grátis.** Na primeira visita à sala, e em **Começar**, o Skubo mostra o que a equipe encontraria hoje na sua loja, só com números reais: perguntas sem resposta e o tempo de resposta, anúncios com margem negativa, Ads sem lucro, produtos para repor e reclamações abertas. Cada item diz qual agente cuidaria e leva à tela certa. Sem o Mercado Livre conectado, ele não aparece.

**Agenda.** Em **Equipe IA → Agenda** está a semana da equipe: o que cada agente faz em cada dia, o que já rodou, o horário de silêncio e as tarefas dos agentes.

**Rotinas da loja.** Na agenda, escreva o que quer receber, por exemplo "toda segunda às 9h, produtos parados há 60 dias". O Skubo mostra como entendeu e quantas vezes vai rodar no mês antes de salvar. Os relatórios que existem são: produtos parados, produtos acabando, margem negativa, perguntas sem resposta, reclamações e Ads sem lucro. São contas feitas por código, sem gastar crédito. Cada loja tem até 10 rotinas.

**Reunião da semana.** Na sexta às 17h, o Kubo monta a reunião em **Equipe IA → Reunião**: o que a equipe fez, as decisões que você tomou, o lucro da semana (para quem vê custo), o que falhou e três decisões para a próxima semana. Dá para baixar em PDF com a logo da loja e gerar o cartão da semana para compartilhar, que não mostra valores nem dados de comprador.

**Chave própria da Anthropic.** Em **Equipe IA → Chave própria**, a equipe pode usar a sua chave de API da Anthropic: o custo de IA sai do seu saldo lá e o trabalho não gasta crédito do Skubo. O plano de chave própria traz os sete agentes. Crie a chave no Console da Anthropic (a assinatura do app da Claude não serve), cole e teste. A chave fica cifrada e só os quatro últimos caracteres aparecem. Você pode definir um limite por mês em dólar. Se a Anthropic recusar a chave ou o saldo acabar, a equipe pausa e avisa você; ela nunca usa a chave do Skubo no lugar da sua.

**Personalizar.** Nome dos agentes, tom das respostas, horário de silêncio, regras da loja (o que a Nina sempre ou nunca diz) e modelos de texto. A logo enviada em **Ajustes** aparece no dia da loja na hora.

**Pausar.** O botão **Pausar** para a equipe inteira, e as perguntas vão direto para você. Para desligar só um agente, toque nele na sala.

**Créditos e planos.** Em **Equipe IA → Planos e conexão** você vê o saldo, o plano e quanto cada trabalho gasta: resposta de pergunta ou de pós-venda e explicação de uma proposta gastam 1 crédito, pedido ao Kubo gasta 5, e o resumo do dia e as contas feitas por código não gastam. Todo Skubo traz créditos todo mês para conhecer a equipe; os planos mensais trazem mais. O plano também define quem está na equipe: Degustação e Essencial têm o Kubo e a Nina, o Profissional soma o Caio, a Lia e o Beto, e o Escala tem os sete. No teste grátis a equipe inteira trabalha. Para subir de plano você paga só a diferença dos dias que faltam no mês, e a troca vale assim que o pagamento é aprovado, com créditos proporcionais; descer vale no próximo ciclo; cancelar mantém o plano até o fim do período pago. Quando os créditos acabam, a equipe avisa em 80% e em 100% e para: as perguntas continuam chegando para você e nada é cobrado a mais. Os pacotes avulsos de **Créditos de IA** valem para a equipe também.

**Implantação com a nossa equipe.** Em Planos e conexão, contrate a implantação assistida: duas chamadas de vídeo, custos e limites configurados e 14 dias de acompanhamento. O pagamento é feito uma vez, pelo Mercado Pago. Aprovado o pagamento, a equipe Skubo fala com você para marcar a primeira chamada.

**Tudo o que você contrata.** Em **Assinatura** (`/assinatura`) ficam o plano do Skubo, o plano da Equipe IA com a próxima cobrança, a implantação, a forma de pagamento e o histórico de pagamentos, com o link da nota fiscal quando ela existir. Dá para cancelar a Equipe IA por ali também.

**Quem vê o quê.** Quem é de vendas aprova respostas. Quem não pode ver custo não vê custo nem margem na sala, nas propostas e nos avisos. Só o administrador da conta liga agentes, muda níveis, personaliza e assina planos.

**Privacidade.** Para responder, a pergunta e a ficha do anúncio vão para a Anthropic, a empresa do modelo de IA, sem nome, telefone nem e-mail do comprador. O texto das perguntas fica guardado por 90 dias. O áudio vai para o reconhecimento de voz do navegador ou para o serviço de transcrição e não fica guardado.

## Skubo na Claude

Em **Integrações → Claude** (`/conector`), conecte o Skubo à sua Claude para conversar com os números da loja: faturamento e margem, o que repor, anúncios abaixo do custo, dinheiro parado no estoque e tarefas.

1. Copie o endereço do Skubo que aparece na tela.
2. Na Claude, abra **Configurações → Conectores**, escolha **Adicionar** e depois **Adicionar conector personalizado**. Dê o nome Skubo e cole o endereço.
3. Ao clicar em **Conectar**, a Claude abre o Skubo. Entre com a sua conta e escolha **Permitir**.
4. Ligue o Skubo na conversa e pergunte. A tela traz perguntas prontas para copiar.

A Claude lê com o seu papel no Skubo: quem não vê custo aqui também não vê lá. Ela nunca muda nada no Mercado Livre, no Bling ou no cadastro. Com a Equipe IA, ela também pode deixar uma sugestão em **Aprovações**, que chega como pedido para você (Feito ou Dispensar). Quem responde é a sua Claude, então o Skubo não cobra IA por essas conversas. Cada conexão faz até 60 consultas por minuto e 1.000 por dia. Na mesma tela você vê as conexões e desconecta quando quiser; o administrador vê as de todas as pessoas da loja.

O conector personalizado vale em todos os planos da Claude. No plano grátis, a Claude aceita um conector personalizado. Em Team e Enterprise, quem adiciona o conector é o dono da organização na Claude, e cada pessoa conecta a própria conta depois.

## Faturamento com frete

O cartão **Quanto foi faturado de verdade** (Visão geral e Financeiro) mostra o faturamento de três jeitos: só produtos (igual ao Mercado Livre), com frete (produtos + frete pago pelo comprador, que é o total da nota fiscal de venda) e em nota fiscal (soma das notas de saída autorizadas no Bling). "Ver por dia" abre a tabela diária e "Trazer notas do Bling" atualiza as notas na hora. Elas também são atualizadas sozinhas todo dia.

## Equipe

Em Usuários (`/usuarios`), convide quem trabalha com você e escolha o papel (compras, estoque, vendas ou só leitura). O convite chega por e-mail e você também pode copiar o link ou mandar pelo WhatsApp. Ele vale 7 dias: se a pessoa não aceitar a tempo, use **Renovar**; se o e-mail não chegou, **Reenviar**. A pessoa cria a senha ou entra com o Google usando o e-mail convidado. Se ela já tinha login no Skubo sem loja própria, basta entrar. Você recebe um aviso quando o convite é aceito.

Para tirar alguém da equipe, use o botão de remover na linha da pessoa: ela perde o acesso aos dados da loja na hora e recebe um e-mail. Quem quiser sair por conta própria usa **Perfil → Sair desta equipe**. Só o administrador da conta convida, troca papéis e remove.

## Assinatura e teste grátis

Toda loja começa com **7 dias grátis**. Se o cadastro pedir um cartão, a primeira cobrança só acontece no fim do teste, e dá para cancelar antes, em Assinatura, sem pagar nada. Em **Assinatura** (`/assinatura`) você vê quantos dias faltam e escolhe o plano, mensal (o primeiro mês pode ter desconto) ou anual, e paga pelo Mercado Pago. Os preços estão sempre em `/planos`.

- **Assinar durante o teste** não faz você perder os dias que faltam: o cartão é autorizado agora e a primeira cobrança só acontece no fim do teste.
- **Cupom de desconto**: digite no campo de cupom antes de assinar.
- **Cancelar**: em Assinatura, a qualquer momento. O acesso continua até o fim do período já pago. Ao cancelar, perguntamos o motivo (opcional). Isso ajuda muito a melhorar o Skubo.
- **Pagamento recusado**: o Mercado Pago tenta de novo nos dias seguintes e o Skubo continua funcionando por 5 dias; troque o cartão em Assinatura.
- **Teste ou assinatura vencidos**: o Skubo leva quem é administrador para a tela de planos. Quem é da equipe vê o aviso de que a assinatura venceu e pode clicar em **Avisar o responsável**. Nenhum dado é apagado: assinando de novo, tudo volta como estava.
- Só o administrador da conta assina, troca de plano ou cancela.

## Indique e ganhe

Em **Indique e ganhe** (`/indique`, no menu lateral) estão o seu link e o seu código (`SKU-…`). Mande para outros vendedores pelo WhatsApp ou copie.

- Quem entra pelo seu link (ou digita o código no cadastro) ganha créditos extras de IA.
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

`/anuncios` mostra quanto cada anúncio pago devolve de lucro: gasto, vendas diretas e indiretas, ROAS, ACOS, TACOS, a margem antes do anúncio e o **ROAS de equilíbrio** (o mínimo para não ter prejuízo), atualizados todo dia. Cada anúncio ganha uma recomendação: subir o ROAS alvo, tirar da campanha, pausar até repor o estoque ou anunciar um produto com boa margem. O Skubo só lê o Mercado Ads; as mudanças você faz lá. As regras (lucro mínimo, dias avaliados, estoque mínimo) ficam no fim da tela.

## Produto vivo, parado ou fora de linha

Cada produto tem um estado: **novo** (cadastrado há menos de 30 dias), **ativo**, **parado** (sem venda há 90 dias, prazo que dá para mudar), **sem anúncio** (nenhum anúncio ativo) ou **fora de linha** (marcado por você em Produtos, no botão da linha). Reposição, pendências, Kubo e a nota da Central só olham novo e ativo; o Financeiro continua mostrando tudo. Produto inativo no Bling que ainda vende continua vivo, com o aviso "inativo no Bling".

## DRE (Financeiro)

`/financeiro/dre` mostra o resultado do período em cascata: receita → custo da mercadoria → tarifas e frete → despesas fixas rateadas → resultado final. Cada linha tem uma explicação de onde o número vem.

## Reposição

`/reposicao` sugere quanto comprar de cada produto, com base na venda real dos últimos dias (incluindo saída manual e venda de kit explodida nos componentes) e no estoque disponível (local + Full + pedidos de compra já em aberto). "Gerar pedidos" monta rascunhos de pedido de compra agrupados pelo fornecedor principal de cada produto.

**Agir até.** Cada produto que vende ganha uma data limite, com a ação e a consequência: "agendar envio até quinta, 07/01, senão zera no Full a partir de sábado, 16/01" ou "comprar até quarta, 23/12, senão fica sem estoque a partir de sexta, 01/01". A lista vem em ordem de data, e o filtro separa atrasado, agir hoje, esta semana e em dia. No detalhe do produto, a linha do tempo mostra hoje, agendar até, despachar até, disponível até e o dia em que acaba.

- A venda por dia é separada: o que sai pelo Full e o que sai do galpão. O estoque do Full dura conforme a venda do Full, não a venda total.
- A data do envio sai dos prazos da sua loja, em Ajustes: dias para conseguir agenda, transporte, recebimento pelo Mercado Livre, folga e os dias da semana em que você despacha. O padrão é 2, 1, 3 e 2 dias, de segunda a sábado.
- A quantidade do envio é o que falta para o Full ter 30 dias de venda no dia da chegada (dá para mudar em Ajustes), sem tirar do galpão o que ele mesmo vende até a próxima compra chegar nem o estoque de segurança.
- Quando o galpão não tem o que mandar, o produto ganha também a data de compra, que vem antes.
- Com menos de 5 unidades vendidas em 30 dias a data aparece como aproximada e nunca vira urgente. Sem venda não há data limite.
- No atrasado, a tela diz quantos dias o produto fica sem estoque mesmo agindo hoje e quanto deixa de vender.
- "Em transferência entre armazéns do ML" é estoque seu que o Mercado Livre está mudando de centro. Não é a sua carga a caminho.

**Quadro Reposição e envios.** Com o Beto ligado na Equipe IA, ele mantém um quadro em Operação com quatro colunas: Para fazer, Marcado, A caminho e Chegou. Cada envio ao Full é um cartão só, com a data limite no prazo, os produtos como lista e o que também vale incluir na mesma viagem. Todo dia às 7h ele refaz a conta: se a data mudou, atualiza o prazo e deixa um comentário dizendo por quê.

- O Skubo não cria o envio nem agenda no Mercado Livre: isso é feito por você no painel do Mercado Livre. Depois, mova o cartão para **Marcado** (ele pergunta para que dia ficou) ou use **Agendei** na página do envio. Quando a carga sair, mova para **A caminho** ou use **Despachei**.
- Se a data marcada faz a carga chegar depois que o produto zera, o Beto avisa na hora, com os dias sem estoque e o que dá para fazer.
- O Beto percebe sozinho quando o estoque sobe no Full e leva o cartão para **Chegou**, dizendo o que chegou, o que faltou e quantos dias levou. Depois de 3 envios fechados, ele passa a usar os prazos reais da sua loja.
- O cartão de compra ("Comprar até 23/12 de Fornecedor") fica no mesmo quadro: vai para Marcado quando o pedido de compra é feito e para Chegou quando é recebido.
- Se você arquivar o quadro, os cartões passam para o quadro padrão com a etiqueta Reposição.

## Ajustes

Uma tela só (`/ajustes`) pra conta, loja e marca, impostos e faturamento, prazo padrão de reposição, prazos do envio ao Full (agenda, transporte, recebimento, folga, cobertura alvo, dias de despacho e modo de envio, com um exemplo que muda enquanto você digita), status das integrações, link pro Financeiro e aparência (tema claro/escuro).

## Celular

O app funciona instalado na tela de início do celular (PWA). Guia completo em **Ajuda → Instalar no celular** (`/ajuda/celular`). Uma vez instalado, a navegação de baixo e o botão "+" flutuante facilitam o uso com uma mão.

## Suporte

Dúvida ou problema que este manual não resolveu: fale com quem administra sua conta do Skubo.
