# Mensagens de pós-venda

Fonte: prova somente leitura do Ciclo 21 (08/12/2026) e código do Skubo. Itens "a confirmar" o dono confere na documentação oficial.

## Limite da mensagem
A mensagem do vendedor no pós-venda tem no máximo 350 caracteres. Acima disso o Mercado Livre responde erro 400 "limit_exceeded".

## Conversa bloqueada
A conversa pode estar bloqueada, com a causa informada pelo Mercado Livre. Depois de 18 meses ela fecha por "blocked_by_conversation_expired". O Skubo não toca conversa bloqueada.

## Quem a Nina responde
A Nina só responde mensagem cujo autor é o comprador do pedido, comparado com o comprador do pacote. Mensagem do agente do Mercado Livre fica de fora. A Nina não inicia conversa.

## Iniciar conversa
O Mercado Livre tem motivos de contato ("action_guide") e limites de mensagens disponíveis ("caps_available") para o vendedor iniciar uma conversa. O Skubo lê, mas não inicia conversa por conta própria. A confirmar: quais motivos valem para cada situação do pedido.
