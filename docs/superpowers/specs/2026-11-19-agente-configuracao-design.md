# Agente de configuração e suporte do Skubo (desenho)

Data: 19/11/2026. Base: código com os Ciclos 15, 16 e 17 aplicados.

## Intenção

O cliente novo desiste porque não sabe o que precisa preencher nem onde. O Skubo já sabe o que falta em cada loja. O agente transforma essa lista numa conversa curta: um avatar no meio da tela pergunta uma coisa por vez, o cliente responde por texto, áudio ou botão, e o sistema grava. O mesmo avatar tira dúvidas de uso. Sucesso é a loja chegar a 100% configurada no teste de 7 dias sem o cliente abrir as telas de cadastro.

## Objetivos

- Fila de perguntas montada pelo código a partir de `calcularPendencias` e das etapas do `/comecar`, ordenada por impacto.
- Respostas por botão, texto ou áudio, interpretadas primeiro por regras (sem custo) e só depois pelo modelo rápido, com saída estruturada.
- Tudo que for gravar aparece num cartão de confirmação com o antes e o depois; nada sobrescreve dado existente sem o cliente ver.
- Gravação pelos mesmos serviços que as telas usam.
- Modo suporte: dúvidas de uso respondidas com o manual em cache, e uma pessoa (você) quando o agente não souber.
- Gestão completa no admin: perguntas, textos, avatar, conversas, suporte, custos e qualidade.
- Texto do software sem cara de IA: sem travessão, sem frases feitas, nas telas, e-mails e respostas dos modelos.

## Fora do escopo

- Gravar no Bling ou no Mercado Livre.
- Avatar falando em voz alta (fica para depois).
- Leitura de foto de nota fiscal (o XML da NF-e entra; foto não).
- Substituir o assistente de análise do Ciclo 15 (ele continua, com créditos).

## O que faria isso dar errado mesmo funcionando

- Gravar custo errado em silêncio (o número vai para margem, DRE e reposição).
- Abrir o modal toda hora e atrapalhar o trabalho.
- Conta de IA crescer com o número de clientes porque cada resposta passa pelo modelo.
- Perguntar ao vendedor algo que só o comprador sabe.

## Abordagens consideradas

| Abordagem | Como funciona | Troca | Decisão |
|---|---|---|---|
| A. Roteiro do sistema, IA só interpreta | Código gera a fila; regras e, se precisar, modelo rápido convertem a resposta em campos; confirmação antes de gravar | Previsível, testável, fração de centavo por resposta; conversa menos "livre" | **Escolhida pelo Lucas** |
| B. Agente livre com ferramentas de escrita | Modelo maior decide o que perguntar e grava | Mais natural; caro, imprevisível, mais erro em dado sensível | Descartada |
| C. Assistente passo a passo sem IA | Formulário guiado com ditado | Mais barato; não entende resposta solta, volta a exigir que o cliente saiba o campo | Descartada |

## Decisões do Lucas

- Grava só dentro do Skubo.
- Avatar da marca no meio da tela, atendendo por chat; o cliente responde por texto ou áudio.
- Abordagem A.
- Tela de gestão em `/admin`, acessível só pela conta leapstore por enquanto, pronta para ir a um subdomínio depois.
- Retirar travessões e frases típicas de IA do software.

## Chamadas minhas (podem ser corrigidas)

- Nome padrão do avatar: **Kubo** (editável no admin), desenhado a partir do cubo da marca.
- O avatar vira a porta única: Configurar, Ajuda e Perguntar sobre a loja (este último é o assistente do Ciclo 15 e continua usando créditos). Configurar e Ajuda são grátis para o cliente.
- Abre sozinho no primeiro acesso e no máximo uma vez por dia enquanto houver pergunta crítica; depois disso fica como bolha no canto com o número de pendências.
- Áudio: ditado do navegador quando existir; senão, gravação curta (até 60 s) transcrita no servidor por um provedor configurável. O áudio não é guardado, só o texto.
- Perguntas por papel: custo e fornecedor para ADMIN e COMPRAS; preço e vínculo para ADMIN e VENDAS; impostos e despesas para ADMIN.
- Lotes: quando vários produtos parecem ter o mesmo fornecedor, uma pergunta resolve todos.
- XML da NF-e de compra como atalho que preenche custo, fornecedor, EAN e código do fornecedor sem IA.
- Bônus ao chegar a 100%: perguntas extras de IA, valor configurável no admin (padrão 5).
- Desfazer: toda gravação do agente guarda o antes e pode ser desfeita pelo cliente na sessão e pelo admin depois.

## Esboço das telas

Modal do cliente (desktop, centralizado; no celular, tela cheia):

```
┌───────────────────────────────────────────────┐
│ (cubo)  Kubo                    Loja 64% ▓▓▓░ │
│                                               │
│  Kubo: O Copo Térmico 500ml vendeu 38 vezes   │
│  em 30 dias e está sem custo. Quanto você     │
│  paga em cada um?                             │
│                                               │
│  [ R$ 12,40 do último pedido ] [ Não sei ]    │
│                                               │
│  Você: uns 12 reais, compro da Distribuidora  │
│  Norte, chega em 10 dias                      │
│                                               │
│  ┌ Vou salvar ────────────────────────────┐   │
│  │ Custo: vazio → R$ 12,00                │   │
│  │ Fornecedor principal: Distribuidora    │   │
│  │ Norte (já cadastrado)                  │   │
│  │ Prazo de entrega: vazio → 10 dias      │   │
│  │ [Confirmar] [Corrigir] [Pular]         │   │
│  └────────────────────────────────────────┘   │
│                                               │
│  [ Escreva ou fale...            ] (mic) (>)  │
│  Configurar · Ajuda · Perguntar sobre a loja  │
│                          Continuar depois     │
└───────────────────────────────────────────────┘
```

Admin, aba Agente:

```
Agente  [Visão geral] [Conversas] [Perguntas] [Suporte] [Avatar e regras] [Testar]

Visão geral (últimos 30 dias)
 Contas atendidas 42 · Configuração média 71% · Tempo até 100% 2,4 dias
 Respostas 1.830 · Resolvidas sem IA 64% · Corrigidas pelo cliente 3,1%
 Custo do agente R$ 0,94 · Custo por loja configurada R$ 0,03
 Conversão teste→pago: com agente 31% · sem agente 18%
 [gráfico: respostas por dia, por canal]   [tabela: perguntas mais puladas]
```

## O que fica para quem constrói

Nomes de arquivos e tabelas, estrutura dos componentes, a lógica exata da pontuação de impacto, o formato dos eventos de streaming e a escolha do provedor de transcrição (desde que configurável). Os detalhes estão no prompt `PROMPT-CICLO-18-AGENTE-CONFIGURACAO.md`.
