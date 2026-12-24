# Perguntas frequentes

Base de ajuda do Kubo. Cada pergunta tem a resposta curta, a tela onde se resolve e palavras para a busca.

## Como conecto o Mercado Livre?
Abra **Integrações** no menu lateral e clique em **Conectar** no cartão do Mercado Livre. Entre com a conta do ML que vende e autorize o Skubo. Em poucos minutos os anúncios, preços e vendas aparecem.
Tela: /integracoes
Tags: mercado livre, ml, conectar, integração

## Como conecto o Bling?
Abra **Integrações** e clique em **Conectar** no cartão do Bling. Autorize o app Skubo na tela do Bling. Se faltar alguma permissão, o próprio cartão mostra qual marcar no Bling.
Tela: /integracoes
Tags: bling, conectar, integração, erp

## O Bling diz que falta permissão. O que eu faço?
No Bling, abra **Central de extensões**, depois **Área do integrador**, o app **Skubo** e **Escopos**. Marque o que o Skubo pediu (por exemplo, Notas fiscais ou Dados básicos da empresa), salve e clique em **Reconectar** em Integrações.
Tela: /integracoes
Tags: bling, escopo, permissão, notas fiscais

## Como trago meus produtos para o Skubo?
Depois de conectar o Bling, os produtos vêm sozinhos. Para forçar agora, em **Integrações** use **Sincronizar catálogo**. Sem Bling, cadastre em **Produtos** ou deixe o Kubo cadastrar a partir dos anúncios.
Tela: /integracoes?sincronizar=1
Tags: catálogo, sincronizar, produtos, importar

## O que é vincular um anúncio?
É dizer ao Skubo qual produto do seu catálogo aquele anúncio do ML vende. Sem o vínculo, a venda fica sem custo e não desconta o estoque certo. Faça em **Anúncios e vínculos** ou responda o Kubo.
Tela: /mercado-livre/produtos?status=active&semVinculo=1
Tags: vínculo, anúncio, vincular, mercado livre

## Meu anúncio vende 2 unidades. Como vinculo?
No vínculo, escolha o produto e coloque 2 em **unidades por venda**. O Skubo cria um kit com 2 unidades daquele produto e usa isso em custo, estoque e reposição.
Tela: /mercado-livre/produtos
Tags: kit, unidades por venda, vínculo, combo

## Onde coloco o custo de um produto?
Na ficha do produto (**Produtos**, clique no produto) ou respondendo o Kubo. O custo manual fica guardado e a sincronização do Bling não troca.
Tela: /produtos
Tags: custo, custo médio, preço de compra

## Por que meu produto está sem custo?
O Skubo procura o custo nesta ordem: o que você digitou, a média dos pedidos de compra confirmados, o preço do fornecedor no Bling e o preço de custo do produto no Bling. Se nenhum existir, fica sem custo até você informar.
Tela: /produtos?pendencia=SEM_CUSTO
Tags: sem custo, custo médio, bling

## Como importo custos por planilha?
Em **Produtos**, abra o menu de importação e escolha **Importar estoque (planilha)**. Na tela, use o modo só de custos e envie a planilha com SKU e custo. Os custos importados ficam guardados e não são trocados pela sincronização do Bling.
Tela: /produtos/importar-estoque
Tags: planilha, importar custos, excel

## Como cadastro um fornecedor?
Em **Fornecedores**, clique em **Novo fornecedor**. Para ligar ao produto, abra a ficha do produto e adicione o fornecedor com preço, quantidade por caixa e prazo de entrega.
Tela: /fornecedores
Tags: fornecedor, cadastrar, vincular fornecedor

## O que é o fornecedor principal?
É de quem você compra aquele produto na maioria das vezes. A reposição usa o prazo dele para dizer quando comprar e agrupa os pedidos por ele.
Tela: /produtos
Tags: fornecedor principal, reposição, prazo

## Para que serve o prazo de entrega do fornecedor?
É quantos dias o fornecedor leva para entregar depois do pedido. A reposição soma esse prazo à demanda para dizer o ponto de compra. Sem ele, o Skubo usa o prazo padrão de Ajustes.
Tela: /ajustes
Tags: prazo de entrega, lead time, reposição

## O que é o prazo padrão de reposição?
É o prazo usado quando o produto não tem fornecedor com prazo. Fica em **Ajustes**, seção Reposição.
Tela: /ajustes
Tags: prazo padrão, reposição, ajustes

## Onde coloco a alíquota de imposto?
Em **Financeiro**, **Configurações**: escolha o regime e a alíquota sobre a venda. Ela entra na margem de cada venda e no DRE.
Tela: /financeiro/configuracoes
Tags: imposto, alíquota, simples, regime

## Não sei minha alíquota. O que coloco?
Pergunte ao seu contador a alíquota efetiva do Simples sobre a venda. Enquanto isso, dá para usar 6% como estimativa e trocar depois.
Tela: /financeiro/configuracoes
Tags: imposto, alíquota, contador, simples

## Como cadastro despesas fixas?
Em **Financeiro**, **Lançamentos**, crie uma despesa recorrente (aluguel, salários, sistemas). Ela entra no DRE e no lucro líquido.
Tela: /financeiro/lancamentos?novo=despesa
Tags: despesa fixa, aluguel, salário, recorrente

## Onde defino a meta do mês?
Em **Financeiro**, **Configurações**, campo Meta de faturamento. A Visão geral mostra quanto falta.
Tela: /financeiro/configuracoes
Tags: meta, faturamento, objetivo

## Por que a margem de um produto está negativa?
A margem é preço menos tarifa do ML, frete, imposto e custo. Se der negativa, confira o custo do produto e se o anúncio está com tarifa e frete atualizados.
Tela: /produtos?pendencia=MARGEM_NEGATIVA
Tags: margem negativa, prejuízo, custo, tarifa

## O anúncio está sem tarifa ou frete. Como resolvo?
Sincronize os anúncios em **Integrações**. A tarifa e o frete vêm do Mercado Livre nessa sincronização.
Tela: /integracoes?sincronizar=1
Tags: tarifa, frete, sincronizar, anúncio

## O que é o estoque Full?
É o estoque que está no centro de distribuição do Mercado Livre. O Skubo lê o Full do ML e mostra separado do estoque local, sem somar duas vezes.
Tela: /estoque
Tags: full, fulfillment, estoque, mercado livre

## Por que o estoque está diferente do Bling?
Alguém mudou o estoque no Skubo depois da última sincronização do Bling. Confira o produto e sincronize de novo, ou ajuste o saldo no Bling.
Tela: /produtos?pendencia=ESTOQUE_DIVERGENTE
Tags: estoque divergente, bling, saldo

## Como funciona a reposição?
Em **Reposição**, o Skubo calcula a venda diária, soma o prazo do fornecedor e o estoque de segurança e diz quanto comprar. **Gerar pedidos** monta rascunhos de pedido de compra por fornecedor.
Tela: /reposicao
Tags: reposição, compra, sugestão, pedido

## Até quando preciso mandar um produto ao Full?
Em **Reposição**, a coluna **Agir até** mostra a data limite de cada produto e o que fazer: agendar o envio ou comprar. Ela também diz a consequência, por exemplo "senão zera no Full a partir de sábado, 16/01". No detalhe do produto, a linha do tempo mostra agendar até, despachar até, disponível até e o dia em que acaba.
Tela: /reposicao
Tags: data limite, agir até, envio ao Full, ruptura, prazo

## Como o Skubo calcula a data limite do envio ao Full?
Ele projeta o estoque do Full dia a dia com a venda do Full e acha o dia em que acaba. Daí tira a folga, o recebimento pelo Mercado Livre, o transporte e os dias para conseguir agenda. Esses prazos são da sua loja e ficam em **Ajustes**, na seção Reposição e envios ao Full. Data de despacho que cai em dia sem despacho recua para o dia de despacho anterior.
Tela: /ajustes
Tags: data limite, prazos, agenda, transporte, recebimento, folga

## O Skubo cria ou agenda o envio ao Full para mim?
Não. O Mercado Livre só deixa o vendedor criar e agendar o envio no painel dele. O Skubo diz até quando agir, organiza os envios no quadro **Reposição e envios** e acompanha a chegada. Depois de agendar no Mercado Livre, mova o cartão para Marcado ou use **Agendei** na página do envio.
Tela: /operacao/quadros
Tags: envio ao Full, agendar, coleta, quadro, Beto

## O que é o quadro Reposição e envios?
É o quadro que o Beto, da Equipe IA, mantém em Operação: um cartão por envio ao Full e um por compra, com a data limite no prazo. As colunas são Para fazer, Marcado, A caminho e Chegou. Ele refaz a conta todo dia, avisa quando a data muda e leva o cartão para Chegou quando o estoque sobe no Full.
Tela: /operacao/quadros
Tags: quadro, envios, Beto, reposição, cartão

## Por que a data aparece como aproximada?
Porque o produto vendeu menos de 5 unidades em 30 dias, pouco para prever o dia certo. A data aproximada nunca vira urgente. Produto sem venda não tem data limite.
Tela: /reposicao
Tags: data aproximada, pouca venda, data limite

## Como faço um pedido de compra?
Em **Pedidos de compra**, crie o pedido com fornecedor e itens. Ao receber a mercadoria, confirme o pedido: o estoque entra e o custo médio é atualizado.
Tela: /gestao-pedidos
Tags: pedido de compra, receber, fornecedor

## O que é a Central de controle?
Em **Central de controle** o Skubo dá uma nota de 0 a 100 para a loja e lista o que mais distorce os números, com o botão para resolver cada item.
Tela: /controle
Tags: central de controle, nota, saúde da loja

## O que é o passo a passo Configurar minha loja?
É o passo a passo em **Configurar minha loja** com tudo que falta para os números ficarem certos: conexões, vínculos, custos, fornecedores, impostos e despesas. O Kubo faz as mesmas perguntas em forma de conversa.
Tela: /comecar
Tags: começar, configurar, onboarding, passo a passo

## Como convido alguém da equipe?
Em **Usuários**, clique em **Convidar usuário**, coloque o e-mail e escolha o papel. O convite vale 7 dias.
Tela: /usuarios
Tags: equipe, convidar, usuário, papel

## Qual a diferença entre os papéis da equipe?
Administrador faz tudo. Compras vê custo e cuida de produtos, fornecedores e pedidos. Estoque ajusta estoque. Vendas cuida dos anúncios. Leitura só vê.
Tela: /usuarios
Tags: papel, permissão, administrador, compras, vendas

## Onde vejo o lucro de cada venda?
Em **Financeiro**, **Vendas**: a aba Por venda mostra o lucro de cada pedido e a aba Por produto mostra quem dá mais margem.
Tela: /financeiro/vendas
Tags: lucro, venda, margem, financeiro

## O que é o DRE?
É o resultado do período em cascata: receita, custo da mercadoria, tarifas e frete, despesas fixas e resultado final. Fica em **Financeiro**, **DRE**.
Tela: /financeiro/dre
Tags: dre, resultado, lucro líquido

## Como uso o Skubo no celular?
Abra o Skubo no navegador do celular e adicione à tela de início. O passo a passo está em **Ajuda**, **Instalar no celular**.
Tela: /ajuda/celular
Tags: celular, app, instalar, pwa

## Como funciona o teste grátis?
Toda loja começa com 7 dias grátis. Se o cadastro pedir um cartão, a primeira cobrança só acontece no fim do teste. Em **Assinatura** você vê quantos dias faltam, a data e o valor da primeira cobrança e escolhe o plano.
Tela: /assinatura

## Posso cancelar antes da primeira cobrança?
Pode. Em **Assinatura**, use "Cancelar antes da cobrança". Nada é cobrado e você usa o Skubo até o fim do teste.
Tela: /assinatura
Tags: teste grátis, assinatura, plano

## Como cancelo a assinatura?
Em **Assinatura**, clique em **Cancelar**. O acesso continua até o fim do período pago e nenhum dado é apagado.
Tela: /assinatura
Tags: cancelar, assinatura

## O que são os créditos de IA?
São o saldo de IA da loja, usado pelo Skubo IA e pela Equipe IA. Cada pergunta ao Skubo IA gasta 5 créditos; cada trabalho da Equipe IA gasta o que aparece em Planos. Configurar a loja com o Kubo e tirar dúvidas na Ajuda não gastam. Quem tinha perguntas recebeu o mesmo valor em créditos (1 pergunta = 5 créditos).
Tela: /ia
Tags: perguntas, créditos, ia, saldo, equipe

## Como compro mais créditos de IA?
No assistente, em **Ajustes**, **Skubo IA**, em **Assinatura** ou em **Equipe IA**, **Planos e conexão**: escolha um pacote e pague por Pix ou cartão. Os créditos entram quando o pagamento for aprovado.
Tela: /ajustes
Tags: comprar créditos, comprar perguntas, pacote, créditos

## Como funciona o Indique e ganhe?
Em **Indique e ganhe** estão o seu link e o seu código. Quem entra por ele ganha créditos extras de IA e, quando a loja indicada assinar, você ganha dias grátis.
Tela: /indique
Tags: indicação, indique, código, link

## Como crio uma tarefa para a equipe?
Em **Tarefas e ideias**, escreva no campo do topo do jeito que fala, por exemplo "Cobrar fornecedor amanhã @ana". Também dá para criar a partir da Central de controle, da Reposição e da ficha do produto.
Tela: /operacao
Tags: tarefa, equipe, operação, quadro

## Como troco a foto de perfil ou a logo da loja?
A foto fica em **Perfil**. A logo e o nome da loja ficam em **Ajustes**, seção Loja e marca, e só o administrador muda.
Tela: /ajustes
Tags: logo, foto, perfil, marca

## Esqueci a senha. Como entro?
Na tela de entrada, clique em **Esqueci minha senha**. O link chega por e-mail e vale 1 hora.
Tela: /login
Tags: senha, esqueci, entrar

## Como baixo meus dados ou excluo a conta?
Em **Perfil**, **Privacidade e seus dados**: baixe a cópia dos dados ou peça a exclusão da conta.
Tela: /perfil
Tags: lgpd, dados, excluir conta, privacidade

## O Kubo grava alguma coisa no Bling ou no Mercado Livre?
Não. O Kubo grava só dentro do Skubo, sempre depois de você confirmar o cartão "Vou salvar". Cada alteração pode ser desfeita na própria conversa.
Tela: /comecar
Tags: kubo, agente, bling, mercado livre, desfazer

## O que é a Equipe IA?
São agentes que trabalham na sua loja dentro dos limites que você define. Nesta versão, o Kubo recebe os seus pedidos e divide o trabalho, e a Nina responde as perguntas dos compradores e as mensagens de pós-venda do Mercado Livre. Tudo aparece na Sala de comando.
Tela: /equipe-ia
Tags: equipe ia, agentes, nina, kubo, sala de comando

## Não vejo a Equipe IA no menu. Por quê?
A seção Equipe IA aparece no menu quando ela está liberada para a sua loja. A assinatura do Skubo precisa estar ativa.
Tela: /equipe-ia
Tags: equipe ia, menu, liberar, não aparece

## Como ligo a Nina?
Na Sala de comando, com o Mercado Livre conectado, aceite os termos e toque em Ligar a Nina. Ela liga no nível Sugere e busca as perguntas sem resposta dos últimos 7 dias.
Tela: /equipe-ia
Tags: nina, ligar, primeira visita, termos

## A Nina responde sozinha no Mercado Livre?
Só se você deixar. No nível Sugere, que é o padrão, ela deixa a resposta pronta e espera o seu ok em Aprovações. O nível Faz com limite só aparece depois de 20 aprovações com 90% sem mudança.
Tela: /equipe-ia/aprovacoes
Tags: nina, sozinha, automático, nível, sugere

## O que a Nina nunca faz?
Ela nunca promete prazo, reembolso ou troca, não dá desconto e não passa contato por fora do Mercado Livre. Pedido de desconto, reclamação, Procon e assunto de saúde vão sempre para você.
Tela: /equipe-ia
Tags: nina, nunca, limites, desconto, reclamação

## Como aprovo uma resposta?
Abra Aprovações, escolha a pergunta, confira a resposta e toque em Aprovar e publicar. Se mudar o texto, o botão vira Aprovar com o meu texto. Resposta publicada no Mercado Livre não tem desfazer.
Tela: /equipe-ia/aprovacoes
Tags: aprovar, aprovação, resposta, publicar

## Como ensino a Nina a responder do meu jeito?
Ao aprovar com o seu texto, marque Usar sempre assim. Em Personalizar você também escreve as regras da loja e modelos de texto para perguntas que se repetem.
Tela: /equipe-ia
Tags: nina, aprender, regras da loja, modelos de texto

## Recusei uma resposta. O que acontece?
A pergunta continua sem resposta no Mercado Livre para você responder, e a Nina anota o motivo para não repetir. Três recusas seguidas voltam a Nina para o nível Sugere.
Tela: /equipe-ia/aprovacoes
Tags: recusar, recusa, motivo

## A resposta da Nina tem um dado errado. O que faço?
Corrija o texto antes de aprovar e marque A Nina errou um fato. Duas correções de fato em 24 horas voltam a Nina para Sugere. Confira também a ficha do anúncio: a Nina só usa o que está nela.
Tela: /equipe-ia/aprovacoes
Tags: erro, fato errado, corrigir, nina

## Como peço algo ao Kubo?
Na barra no alto da Sala de comando, escreva ou fale, por exemplo "Nina, responde as perguntas em aberto de hoje". O Kubo diz o que vai fazer e cria os trabalhos, que aparecem na sala.
Tela: /equipe-ia
Tags: kubo, pedido, ordem, áudio, falar

## Quanto gasta cada trabalho da equipe?
Resposta de pergunta ou de pós-venda e explicação de uma proposta gastam 1 crédito. Pedido ao Kubo gasta 5. Resumo do dia e contas feitas por código não gastam. Pergunta respondida pela regra da loja também não gasta.
Tela: /equipe-ia/planos
Tags: créditos, gasto, custo, equipe ia

## O que acontece quando os créditos da equipe acabam?
A equipe avisa quando chega a 80% e a 100% e para. As perguntas continuam chegando para você em Aprovações, e nada é cobrado a mais. Compre um pacote ou troque de plano para ela voltar.
Tela: /equipe-ia/planos
Tags: créditos acabaram, sem crédito, limite, cobrança

## Como assino um plano da Equipe IA?
Em Planos e conexão, escolha o plano e pague pelo Mercado Pago. Os créditos do plano entram assim que o pagamento é aprovado e renovam todo mês.
Tela: /equipe-ia/planos
Tags: plano, assinar, essencial, profissional, escala

## Posso trocar ou cancelar o plano da equipe?
Subir de plano vale na hora, com créditos proporcionais ao resto do mês. Descer vale no próximo ciclo. Cancelar mantém o plano até o fim do período já pago.
Tela: /equipe-ia/planos
Tags: trocar plano, cancelar, upgrade, downgrade

## Os créditos do plano acumulam?
Não. Os créditos do plano valem até o fim do ciclo. Créditos de pacote comprado valem 1 ano, e o saldo usa primeiro os que vencem antes.
Tela: /equipe-ia/planos
Tags: créditos, acumular, validade

## Como pauso a equipe?
Na Sala de comando, toque em Pausar. Nenhum agente trabalha até você retomar, e as perguntas vão direto para você. Para desligar só a Nina, toque nela na sala.
Tela: /equipe-ia
Tags: pausar, desligar, parar equipe

## Quem da minha equipe pode aprovar respostas?
Quem é administrador ou de vendas aprova respostas. Quem só lê vê a sala, mas não aprova. Só o administrador liga agentes, muda níveis, personaliza e assina planos.
Tela: /usuarios
Tags: papel, vendas, permissão, aprovar

## A Equipe IA vê o custo e a margem dos meus produtos?
Os agentes usam os números da loja para trabalhar, mas cada pessoa só vê o que o papel dela permite: quem não vê custo não vê custo nem margem na sala, nas propostas e nos avisos.
Tela: /equipe-ia
Tags: custo, margem, privacidade, papel

## Para onde vão as perguntas dos meus compradores?
A pergunta e a ficha do anúncio vão para a Anthropic, a empresa do modelo de IA, sem nome, telefone nem e-mail do comprador, e não são usadas para treinar modelos. O texto das perguntas fica guardado no Skubo por 90 dias.
Tela: /privacidade
Tags: privacidade, dados, comprador, anthropic, lgpd

## O que é a implantação com a equipe Skubo?
É a ajuda para começar: duas chamadas de vídeo, custos e limites configurados e 14 dias de acompanhamento. Peça em Planos e conexão; a equipe Skubo fala com você para combinar.
Tela: /equipe-ia/planos
Tags: implantação, ajuda, configurar, acompanhamento

## O que mostra o dia da loja na Sala de comando?
Uma linha por agente, das 0h às 24h. Cada ponto é um trabalho feito, na hora em que terminou. O anel vazio é algo esperando você. A faixa clara é o horário de silêncio e o traço marca a hora de agora.
Tela: /equipe-ia
Tags: sala, dia da loja, gráfico, pontos, linha do tempo

## O que é um pedido para você nas Aprovações?
É algo que um agente precisa e só você pode fazer agora, como completar a voltagem na ficha de um anúncio. Faça no Mercado Livre ou no Skubo e toque em Feito, ou em Dispensar. Nada vai ao Mercado Livre por esse botão.
Tela: /equipe-ia/aprovacoes
Tags: pedido para você, feito, dispensar, aprovações

## O que tem na página de cada agente?
Os números de hoje, os últimos 30 dias, o nível e quanto falta para o Faz com limite, limites e rotina, as regras que você ensinou e as decisões recentes com o motivo. Quem vê custo também vê o custo do ciclo. Abra tocando no agente na Sala e em Ver a página.
Tela: /equipe-ia
Tags: agente, página do agente, nina, kubo, nível, limites

## Por que alguns agentes aparecem apagados na Sala?
São os agentes que não vêm no seu plano. Degustação e Essencial têm o Kubo e a Nina, o Profissional soma o Caio, a Lia e o Beto, e o Escala tem os sete. Toque no agente para ver o que ele encontraria na sua loja hoje e em qual plano ele vem.
Tela: /equipe-ia
Tags: agentes apagados, fora do plano, planos, caio, duda, teo, lia, beto

## Como crio uma rotina para a equipe?
Na Agenda da Equipe IA, escreva o que quer receber, por exemplo "toda segunda às 9h, produtos parados há 60 dias". O Skubo mostra como entendeu e quantas vezes roda no mês antes de salvar. São relatórios feitos por código, sem gastar crédito, e cada loja tem até 10.
Tela: /equipe-ia/agenda
Tags: rotina, agenda, relatório, toda segunda, lembrete

## O que é a reunião da semana?
Na sexta às 17h o Kubo junta o que a equipe fez, as decisões que você tomou, o lucro da semana (para quem vê custo), o que falhou e três decisões para a próxima semana. Dá para baixar em PDF com a logo da loja.
Tela: /equipe-ia/reuniao
Tags: reunião, semana, resumo, pdf, kubo

## Posso usar a minha chave da Anthropic na Equipe IA?
Sim. Com o plano de chave própria, a equipe usa a sua chave de API: o custo de IA sai do seu saldo na Anthropic e o trabalho não gasta crédito do Skubo. A chave precisa ser de API, criada no Console da Anthropic; a assinatura do app da Claude não serve. Se a chave for recusada ou o saldo acabar, a equipe pausa e avisa você.
Tela: /equipe-ia/chave-propria
Tags: chave própria, anthropic, api, console, chave de api

## Como converso com os números da loja na Claude?
Em Integrações, abra Claude e siga os passos: copie o endereço do Skubo, adicione como conector personalizado na Claude e permita no Skubo. A Claude lê com o seu papel e nunca muda nada no Mercado Livre. Vale em todos os planos da Claude; no grátis, ela aceita um conector personalizado.
Tela: /conector
Tags: claude, conector, mcp, conversar, integração

## Como desconecto a Claude do Skubo?
Em Integrações, abra Claude e toque em Desconectar na conexão. A leitura da loja para na hora. O administrador vê e desconecta as conexões de todas as pessoas da loja.
Tela: /conector
Tags: desconectar, claude, conector, revogar, acesso

## O que é o diagnóstico grátis da equipe?
É o que a equipe encontraria hoje na sua loja, só com números reais: perguntas sem resposta, margem negativa, Ads sem lucro, produtos para repor e reclamações. Aparece na primeira visita à Sala e em Começar, com o Mercado Livre conectado.
Tela: /equipe-ia
Tags: diagnóstico, grátis, o que a equipe faria, começar
