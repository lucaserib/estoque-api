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
Toda loja começa com 7 dias grátis, sem cartão. Em **Assinatura** você vê quantos dias faltam e escolhe o plano.
Tela: /assinatura
Tags: teste grátis, assinatura, plano

## Como cancelo a assinatura?
Em **Assinatura**, clique em **Cancelar**. O acesso continua até o fim do período pago e nenhum dado é apagado.
Tela: /assinatura
Tags: cancelar, assinatura

## O que são as perguntas da IA?
São o saldo do Skubo IA, o assistente que analisa os números da loja. Cada pergunta gasta 1. Configurar a loja com o Kubo e tirar dúvidas na Ajuda não gastam.
Tela: /ia
Tags: perguntas, créditos, ia, saldo

## Como compro mais perguntas da IA?
No assistente, em **Ajustes**, **Skubo IA**, ou em **Assinatura**: escolha um pacote e pague por Pix ou cartão. As perguntas entram quando o pagamento for aprovado.
Tela: /ajustes
Tags: comprar perguntas, pacote, créditos

## Como funciona o Indique e ganhe?
Em **Indique e ganhe** estão o seu link e o seu código. Quem entra por ele ganha perguntas extras e, quando a loja indicada assinar, você ganha dias grátis.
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
