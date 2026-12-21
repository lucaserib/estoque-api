# Auditoria do Ciclo 23: Sala aberta

Plano em `PROMPT-CICLO-23-SALA-ABERTA.md` (fora do git), referência visual em `docs/design/equipe-ia-v4/` (fora do git). O `PROMPT-CICLO-23-ESCRITORIO-VIVO.md` não foi executado: quando o ciclo começou, `cena/planta.ts`, `cena/Cubinho.tsx` e `cena/pecas/` não existiam, então valeu a direção isométrica de andar aberto.

Este ciclo é só de interface. Não mudou executor, fila, política, cobrança, crédito, orçamento nem permissão. Também não houve chamada nova ao Mercado Livre ou ao modelo, migração de banco, rota nova de escrita nem dependência nova.

## Etapa 1: tema da cena

- `cena/paleta.ts` tem as duas variantes da cena (`CORES_DA_CENA.claro` e `.escuro`), com as cores de `planta.json` (`cores_da_cena`). `paletaDaCena(tema, ambiente, corLoja)` recebe o tema do aplicativo.
- O ambiente deixou de escolher claro ou escuro. `MENTA` e `LOJA` viraram um tom aplicado por cima do tema: tapete, zonas do piso e faixa das paredes. `DIA` é o padrão. `NOITE` já gravado em `config.ambiente` é lido como padrão por `ambienteDaCena`, sem migração; o esquema do servidor continua aceitando o valor.
- Personalizar mostra "Padrão", "Menta" e "Cor da loja", e explica que o escritório segue o tema do Skubo.
- `SalaDeComando` não troca mais `DIA` por `NOITE`: passa `isDarkMode` de `useLayout` como tema. A Vitrine pública passa o `resolvedTheme` de `next-themes`, que é o tema da própria página.
- Entrou uma cor `rotulo` que não está em `planta.json`. O nome "Balcão de decisões" fica na face da frente do balcão (`m2`), e o `qmut` da referência dá 4,24:1 no claro e 4,47:1 no escuro sobre essa face. Com `rotulo` (#57527A no claro, #C9C4E3 no escuro) passa de 4,5:1.
- Revisão da Sala nos dois temas: fora da cena, os únicos hex são as cores dos agentes (fundo de crachá e quadrado, com texto branco) e as formas de estado de `FormaDoEstado`, que funcionam nos dois temas. Os blocos de cor fixa de um tema só (a TV escura e as janelas brancas) eram da cena antiga e saíram na Etapa 2.
- Testes (`cena.test.ts`): cada ambiente existe nos dois temas e segue o tema; texto dos quadros e rótulo do balcão com 4,5:1 ou mais; Menta e Cor da loja pintam tapete e faixa; Noite e cor inválida caem no padrão; letreiro com contraste nos dois temas.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 250 arquivos e 1.770 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).

## Etapa 2: planta, peças e camadas

- `cena/projetar.ts` usa o viewBox 936 × 674, origem (380, 124), passo 29,445 por 17 e altura 34. `criarProjecao` serve também ao sprite do personagem (origem 55, 78). `naParedeA` e `naParedeB` desenham os quadros no plano de cada parede, como `tA` e `tB` da referência.
- `cena/planta.ts` é puro e traz os números de `planta.json`:
  - piso de 18 × 12 e parede de 3;
  - `CASA`, `ATIVIDADE`, `VISITA`, `BALCAO` (3 lugares), `SAIDA`, `ZONAS` e a lista `PECAS` com retângulo (ou centro e raio, na mesa redonda do Kubo) e profundidade;
  - `rota(de, ate)` segue a regra dos corredores (y 3,7 e 8,3, ligação em x 12, atalho direto quando alinhado e perto, como no motor do protótipo);
  - `rotaEmL` cobre ida e volta do canto de atividade; as durações saem a 3,6 unidades por segundo.
- As quatro plantas viraram quatro peças (`planta-fundo`, `planta-placa`, `planta-frente`, `planta-lado`), cada uma com o retângulo do vaso (0,46 de lado) e a profundidade de `cena4.py.txt`. Assim o teste de sobreposição cobre as plantas também.
- Nenhum ponto de `planta.json` falhou no teste de rotas: todos os pares entre casa, visita, balcão e saída, e as idas e voltas em L do canto de atividade, passam a 0,3 ou mais de qualquer peça. O teste também prova que pega trecho que corta mesa, passa rente ou cruza a mesa redonda.
- O Kubo não tem canto de atividade nem ponto de visita na planta. Ele recebe balão sem andar quando trabalha, e ninguém anda até ele.
- `cena/pecas/` tem uma peça por arquivo (`Piso`, `Paredes`, `MesaDeTrabalho`, `ArquivoDoCaio`, `PrateleirasDoBeto`, `PaleteDoBeto`, `PedestalDaDuda`, `TotemDoTeo`, `EstudioDaLia` com pedestal, luz e câmera, `MesaDoKubo`, `CaixaDeSaida`, `Balcao`, `Planta`), mais `formas.tsx` (caixa de três faces, cilindro, linha, sombra, pacote, quadro e monitor) e `contexto.ts` (paleta e ids de filtro da cena por instância, com `useId`).
- Camadas: o fundo (piso e paredes) é um SVG. Cada peça é um SVG absoluto do tamanho da cena, com `z-index = round(profundidade × 10) + 10` e sem clique. Cada personagem tem uma camada `absolute inset-0` com `transform: translate(X%, Y%)`, `transition-duration` do trecho e `z-index` da própria profundidade. Nomes e balões ficam numa camada com `z-index` 1000, e o container tem `isolation: isolate`.
- O botão de cada agente fica na camada de cima, cobrindo o sprite e a etiqueta. Assim dá para clicar no agente mesmo quando ele está atrás do totem ou do balcão, e o anel de foco não fica escondido por uma peça. O sprite em si é `aria-hidden`.
- `cena/Cubinho.tsx` traz o cubo com rosto, tampa e acessório de cada agente (fone da Nina, capacete do Beto, gravata do Caio, óculos da Duda, antena do Téo, boina da Lia e bandeira do Kubo). Também leva o uniforme da loja: uma faixa na cor da loja na base e um crachá com a logo ou a inicial na face direita, com alça. Para olhar para o outro lado, o sprite recebe `scale(-1 1)` e o conteúdo do crachá desvira, para a logo não ficar espelhada. As poses são classes CSS: parado respirando, trabalhando, andando, quieto (pausado), cabisbaixo (erro), apagado (fora do plano), vazio (desligado) e `eq-oi` (o pulo ao ser escolhido).
- `global.css` ganhou as animações da cena, todas em `transform` ou `opacity`. Com `prefers-reduced-motion: reduce`, toda classe `eq-` perde animação e transição.
- Saíram `Mesa.tsx`, `Pessoa.tsx` e `Caixa.tsx`, que nada mais importava. A TV com as 8 semanas e o relógio de parede saíram da cena, porque a planta nova não os tem. O trabalho poupado nas 8 semanas continua no gráfico `TempoPoupado`, abaixo da cena.
- Conferência visual com um render estático (fora do repositório), em claro, escuro e na largura do celular. No celular a etiqueta encolhe abaixo de `sm`, para os nomes do balcão não se amontoarem.
- Testes: `planta.test.ts` (9: piso, peças sem sobreposição, pontos de parada longe das peças, todas as rotas sem atravessar peça, prova de que a checagem pega o corte, rota em L, corredores e ligação, camada pela profundidade). `cena.test.ts` ficou com 19:
  - projeção nova;
  - 19 peças com `z-index` da profundidade e sem clique;
  - personagem na frente da própria mesa e atrás do balcão;
  - camada de nomes acima;
  - 7 botões com nome acessível e `aria-pressed`;
  - caminhada só por `transform` com a duração na transição;
  - uniforme e crachá com a logo, e lugar vazio para o desligado;
  - inicial sem logo;
  - pose pelo estado;
  - monitor piscando e apagado;
  - saturação sem crédito;
  - resumo para leitor de tela.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 251 arquivos e 1.782 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).

## Etapa 3: estados

- `cena/estados.ts` é puro e traz uma tabela única (`ESTADOS_NA_CENA`) de `EstadoAgente` para texto, pose, tela, anel, barra de progresso, borda da etiqueta, se anima e se pode ir ao balcão. `aparenciaNaCena` junta a linha da tabela com o que é do agente (propostas abertas, plano, "encontraria hoje", caminho do erro), a seleção e a falta de crédito.

| Estado | Na cena |
| --- | --- |
| `TRABALHANDO` | pose de trabalho, monitor piscando, anel verde pulsando, barra de progresso na etiqueta |
| `ESPERANDO` | parado, anel e etiqueta âmbar com a contagem de propostas abertas; pode ir ao balcão (Etapa 4) |
| `LIVRE` | parado, respirando, sem anel |
| `PAUSADO` | quieto (sem respirar nem piscar), etiqueta com "pausado" |
| `ERRO` | cabeça baixa, olhar para baixo e boca triste, anel e etiqueta vermelhos, com o caminho para resolver |
| `DESLIGADO` | lugar vazio (só um contorno tracejado no chão) e monitor apagado |
| `FORA_DO_PLANO` | apagado e de olhos fechados, monitor apagado, etiqueta com "no plano X" e, no desktop, a linha "Encontraria hoje: ..." |

- Quem tem proposta aberta mas segue trabalhando (ou livre) fica na mesa com a etiqueta âmbar e a contagem. Só `ESPERANDO` pode ir ao balcão.
- O caminho do erro (`caminhoDoErro`) olha a falha mais recente do próprio agente em `estado.eventos`. O Caio grava "Reconecte o Mercado Livre em Integrações" quando o Mercado Livre recusa o acesso, e o próprio servidor procura esse texto para não repetir o aviso. Esse caso leva a `/integracoes`; os outros levam à página do agente ("Ver o erro"). Na etiqueta vai só o texto, porque a etiqueta fica dentro do botão do agente e link dentro de botão não vale. O link de verdade fica no painel do agente (Etapa 5).
- **Sem crédito** a parte desenhada da cena (fundo, peças e personagens) perde saturação. A pose continua vindo do estado real, porque o Beto e o Caio trabalham só com código, sem crédito, e a cena não pode dizer que pararam. O aviso que já existia na faixa amarela do topo da Sala ("Os créditos da equipe acabaram..." com "Ver pacotes") passou a ser do Kubo, dentro do cartão da cena. É uma faixa logo abaixo da cena, com a inicial do Kubo, `role="status"` e o botão, e na cena o Kubo mostra um balão curto e fixo, "Os créditos acabaram.". A primeira versão punha o aviso inteiro em cima do Kubo; o e2e no celular mostrou que ele cobria o botão da Nina, que fica logo atrás, então ele saiu de cima da cena. A faixa amarela do topo saiu. A pausa da equipe não desbota mais a cena: os agentes já aparecem em `PAUSADO`.
- O nome acessível segue o formato do plano: "Nina, atendimento, trabalhando: <trabalho atual>". Esperando, diz quantas propostas estão abertas; fora do plano, diz o plano e o que encontraria hoje. O papel entra com a inicial minúscula, menos quando começa por nome próprio ("Mercado Ads").
- `painel.ts` passou a devolver `plano` em cada agente que ainda vem, com `planoQueInclui` (a mesma função da página do agente). É campo de leitura, sem regra nova. Sem ele a cena não teria o "no plano X" que o plano pede. O teste de banco do painel confere Caio no Profissional e Duda e Téo no Escala.
- A contagem de abertas, por enquanto, vem de `estado.esperando` (as 3 primeiras propostas). Na Etapa 5 ela passa a vir da lista completa de abertas.
- Testes: `estados.test.ts` (12, cobrindo os 7 estados, a etiqueta âmbar de quem trabalha com proposta aberta, sem crédito, seleção, nome acessível e caminho do erro). `cena.test.ts` ganhou a etiqueta (contagem, barra, plano, encontraria, erro) e o aviso do Kubo.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 252 arquivos e 1.796 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).

## Etapa 4: movimento a partir do que é real

- `cena/movimentos.ts` é puro e cobre:
  - quem fica no balcão (`balcaoDesejado`, `posicoesDePartida`, `balaoFixoDo`);
  - o que cada evento vira (`movimentoDoEvento`, `filaDeMovimentos`);
  - os passos de cada movimento (`passosDoMovimento`);
  - o texto do balão (`textoDoBalao`: primeira letra maiúscula e no máximo 80 caracteres, com reticências).
- `cena/motor.ts` (`MotorDaCena`) executa a fila sem React, com temporizadores injetáveis, e por isso tem teste com relógio falso. Cada trecho de `rota()` vira um `translate` com a duração do trecho; o próximo começa quando o anterior termina. A camada usa a maior profundidade entre partida e chegada, e o personagem olha para o lado em que anda na tela. Um movimento novo do mesmo agente incrementa a `vez` e cancela o anterior, como `andar()` e `vez` do protótipo. `encerrar()` limpa todos os temporizadores.
- `cena/useMovimentoDaCena.ts` é só o invólucro React: cria o motor ao montar e o encerra ao desmontar, lê `prefers-reduced-motion` (e acompanha a mudança), e passa a entrada quando muda a assinatura (estado de cada agente, propostas e sequência dos eventos).
- **Posição de partida:** ao carregar ninguém anda. No balcão ficam até 3 agentes com proposta aberta em `estado.esperando` e estado `ESPERANDO`, pelo `expiraEm` mais próximo (sem prazo vai para o fim). Duas propostas do mesmo agente ocupam um lugar só. O primeiro da fila mostra um balão fixo, com borda âmbar, com o título da proposta. Os eventos que já estavam na tela ao carregar não viram caminhada.
- **Reconciliação pelo estado:** a cada mudança do estado, quem não deve mais estar no balcão volta para a mesa, quem deve entrar entra se houver lugar, e quem ficou atrás avança para o lugar vago. Agente desligado ou fora do plano vai direto para a mesa, sem andar. Isso cobre o caso em que a proposta chega pela recarga do estado antes do evento.

Correspondência evento → movimento que valeu:

| Evento | Movimento |
| --- | --- |
| `TRABALHANDO` | uma vez por `trabalhoId` (sem ele, por evento): ida em L ao canto de atividade, balão, espera de 2,6 s e volta em L. O Kubo, que não tem canto, só fala |
| `TRABALHO_CRIADO` | com `dados.de` de um agente que pode andar: quem pediu vai até a `VISITA` de quem recebeu, fala e volta. Sem a origem em `dados`: ninguém anda, e quem recebeu mostra o texto do evento num balão |
| `PROPOSTA`, `ESPERANDO_PESSOA` | vai ao balcão se a regra der lugar a ele |
| `EXECUTADO` | sai do balcão (quem estava atrás avança), vai à saída, fala, espera 0,8 s e volta para a mesa |
| `SIMULADO` | o mesmo caminho, com o selo "simulação" na caixa de saída por 4 s e o texto do próprio evento ("deixou a resposta pronta, sem enviar...") |
| `RECUSADO`, `EXPIROU` | sai do balcão, fala e volta para a mesa |
| `DESFEITO` | vai à saída, fala e volta |
| `PRONTO`, `RESUMO` | balão, sem andar |
| `FALHOU`, `NIVEL`, `CONFIGURACAO`, `SEM_CREDITO` | nada (o estado `ERRO` cuida da falha) |

- **Lacuna registrada: a origem de `TRABALHO_CRIADO` não está em `dados`.**
  - O evento gravado por `fila.enfileirar` tem só o agente que recebeu; quem pediu aparece apenas no texto ("recebeu do Kubo: ...", "recebeu um pedido de Beto: ...").
  - O evento do Kubo ao fim de uma ordem tem só `dados.ordemId`.
  - Pela regra do ciclo, nenhum campo novo foi criado no servidor e ninguém anda nesse evento. A cena só lê `dados.de` se ele existir; hoje só a Vitrine usa isso, no ciclo de exemplo.
  - Para o próximo ciclo: gravar `dados.de` em `enfileirar` quando o trabalho vem de `pedirAoAgente` ou de uma ordem do Kubo.
- Balão: até 80 caracteres, 3,5 s, um por agente (um novo troca o anterior). Fila: no máximo 6 movimentos por leva de eventos, um por agente, ficando com o evento mais novo de cada um. Evento com mais de 2 minutos é descartado. Agente desligado ou fora do plano não anda nem fala, nem como quem pede uma visita.
- O texto do balão vem sempre de `evento.texto`, que `publicarEvento` já devolve sem custo para quem não tem `VER_CUSTO`.
- O relógio do Caio na parede mostra as horas até o prazo mais próximo das propostas dele em `estado.esperando` (`prazoCurto`: "23 h", ou dias a partir de 48 h). Sem prazo, mostra só o relógio, sem número.
- Testes:
  - `movimentos.test.ts` (21): balcão com 0, 1, 3 e 5 esperando; trabalhando com proposta aberta fica na mesa; desligado e fora do plano fora do balcão; cada tipo de evento; uma vez por trabalho; limite da fila; evento velho; agente parado; `SIMULADO` sem texto de publicado; corte em 80; os passos de cada movimento.
  - `motor.test.ts` (10, com relógio falso): partida sem andar; ida e volta do canto; profundidade e lado; cancelamento da caminhada anterior; selo de simulação; quem estava atrás avança; proposta leva ao balcão e recusa traz de volta; movimento reduzido sem caminhada; fora do plano parado; `encerrar` sem temporizador sobrando.
  - O teste de cancelamento foi conferido com uma mutação (sem a checagem da `vez`, ele falha).
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 254 arquivos e 1.828 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).

## Etapa 5: Sala e interação

- `SalaDeComando.tsx` segue `capturas/sala-claro.png`, com os componentes que já existiam:
  - **Cabeçalho:** a saudação pela hora e pelo primeiro nome da sessão ("Boa tarde, Lucas.") e o resumo (`resumoDaSala`). Ele agora diz quem está no balcão: "4 decisões esperam por você. Caio e Lia estão no balcão."
  - **Ao lado:** quem está trabalhando agora (`AgoraNaEquipe`, ou "Equipe livre agora" e "Equipe em pausa"), o uso de créditos (que já existia), Personalizar e Pausar. Não há botão de tema: o app já tem o dele.
  - **Linha principal** (`xl:grid-cols-[minmax(0,1fr)_372px]`): à esquerda, o cartão da cena com a legenda dos estados, a dica de uso e a `BarraDePedido` embaixo, no mesmo cartão. À direita, "Esperando você", que dá lugar ao `PainelAgente` quando um agente está escolhido; embaixo, `ListaDaEquipe` (agora num cartão próprio) e `ReputacaoMl`. Personalizar e a primeira visita entram no topo da coluna da direita.
  - **Abaixo:** `AcontecendoAgora` ao lado de `DiaDaLoja`, e os dois gráficos.
- **Painel do agente:**
  - o item de proposta saiu de `EsperandoVoce` para `ItemDaProposta`, com os mesmos botões e a mesma confirmação de recusa, e o painel usa esse mesmo componente (uma chamada só para aprovar e recusar);
  - no topo do painel vêm a linha "Agora" (trabalho atual, "no balcão, esperando você" ou o texto do estado, com o link do caminho do erro) e "Falar com <nome>";
  - "Falar com" preenche a barra de pedido com "Nina, " e põe o foco nela (`focarAoPreencher`, opcional, para não mudar a gaveta do Kubo, que usa o mesmo `textoInicial`). Não existe "Chamar ao balcão".
- **Propostas abertas completas:** `sala/usePropostasAbertas.ts` lê a rota de leitura que já existia (`GET /api/equipe-ia/propostas`, até 100 abertas) e recarrega quando o total muda ou a Sala avisa mudança. O painel lista as do agente e a etiqueta da cena conta por agente. Antes de carregar, a contagem usa `estado.esperando`. O balcão continua seguindo só `estado.esperando`, como o plano pede.
- **Clique na cena:** clicar ou dar Enter num agente chama `aoEscolher`. Clicar de novo no escolhido fecha o painel. O escolhido ganha anel roxo no chão, borda e anel roxos na etiqueta e o pulo curto (`eq-oi`). Agente fora do plano continua indo para a página dele.
- A placa da loja virou um botão transparente por cima do letreiro ("Personalizar o escritório: letreiro da loja X") e abre Personalizar. Só aparece para quem pode configurar.
- No celular, a cena ocupa a largura toda, sem balões, com a etiqueta só com a forma do estado e o nome. Logo abaixo do cartão da cena vêm "Esperando você" e a equipe.
- **Vitrine:**
  - `/planos/equipe-ia` usa a mesma cena com os dados de `equipeIa/vitrine.ts`;
  - `ESPERANDO_DE_EXEMPLO` põe o Caio e a Lia no balcão;
  - `CICLO_DE_EXEMPLO` são 8 eventos de exemplo (falas, idas ao canto e duas visitas do Kubo com `dados.de`), um a cada 4 s, que passam pelo mesmo motor da Sala;
  - com movimento reduzido o ciclo não roda;
  - os agentes são clicáveis: anel e pulo, sem painel.
- Testes:
  - `sala/__tests__/salaAberta.test.ts` (8): painel com "Agora", só as propostas do agente, Aprovar e "Falar com", sem "Chamar ao balcão"; caminho do erro; linha "Agora"; saudação; resumo com o balcão; contagem por agente; placa clicável só com permissão; ciclo de exemplo só com eventos que a cena entende.
  - O e2e 14 cobre o resto na Etapa 6.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 255 arquivos e 1.836 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).

## Etapa 6: prova

### Testes de unidade

| Arquivo | Testes | O que cobre |
| --- | --- | --- |
| `cena/__tests__/cena.test.ts` | 22 | paleta nos dois temas e contraste; projeção; camadas e z-index; botão por agente; caminhada só por `transform`; uniforme e crachá; poses; monitor; etiqueta; aviso do Kubo abaixo da cena; corte sem rolagem; resumo |
| `cena/__tests__/planta.test.ts` | 9 | peças sem sobreposição; rotas sem atravessar peça a 0,3; regra dos corredores |
| `cena/__tests__/estados.test.ts` | 13 | os 7 estados; `semCredito`; nome acessível; caminho do erro; relógio do Caio |
| `cena/__tests__/movimentos.test.ts` | 21 | cada tipo de evento; balcão com 0, 1, 3 e 5 esperando; limite da fila; evento velho; agente parado; `SIMULADO` sem "publicado" |
| `cena/__tests__/motor.test.ts` | 10 | o executor com relógio falso, incluindo cancelamento e limpeza dos temporizadores |
| `sala/__tests__/salaAberta.test.ts` | 8 | painel do agente; cabeçalho; placa; ciclo da Vitrine |

### e2e (`e2e/14-equipe-ia.spec.ts`)

- O primeiro teste confere o detalhe da resposta em Aprovações. Depois, na Sala, confere que a Nina é um botão com nome acessível ("Nina, atendimento, ...") e `aria-pressed`, abre o painel com a linha "Agora", aprova "Tem estoque?" pelo painel e confere que ela sai do painel e de "Esperando você". Por fim confere "executada" em Decididas. O fluxo de aprovar dentro de Aprovações continua coberto pelo teste do membro de Vendas.
- Teste novo: nos temas claro e escuro (por `emulateMedia`, para não gravar a preferência na conta), o fundo do cartão da cena tem a mesma cor computada que o cartão "Esperando você".
- Continuam valendo: movimento reduzido não anima nada; sem rolagem lateral nos três tamanhos; a logo trocada chega à placa.
- `abrirPainelDaNina` passou a procurar o botão dentro da região "Escritório da equipe". Os dois testes que liam a resposta do Kubo passaram a usar `[data-resposta-do-kubo]`. Antes eles pegavam o primeiro `aria-live` com o texto "Kubo", e o resumo do cabeçalho agora pode dizer "Kubo está no balcão".

### O que o e2e achou e foi corrigido

1. **A cena virava área rolável de lado.** As camadas dos personagens, do tamanho da cena e deslocadas por `translate`, passam da borda. No celular o cartão chegava a ter 641 de conteúdo em 358 de largura, e o Playwright rolava o cartão para alcançar um botão. A cena agora corta o próprio conteúdo com `overflow: clip`, que não cria área rolável. Há teste de unidade.
2. **O aviso de créditos cobria agentes.** Ele saiu de cima da cena para uma faixa logo abaixo dela; o Kubo fica com um balão curto. Há teste de unidade.
3. **Disputa em Aprovações, anterior a este ciclo.** Aprovar e trocar de aba logo em seguida deixava a lista das abertas na aba Decididas. Quem gravava a lista errada era a recarga disparada pela aprovação, que tinha guardado a aba antiga. Agora a recarga lê a aba atual por uma referência, e só a carga mais recente grava a lista. Falhou em 1440 e 1366 em rodadas diferentes e não falhou mais.
4. **"O que a equipe encontraria" espremido.** Na primeira visita ele ocupava a coluna de 372 px em três colunas estreitas e empurrava "Esperando você" para baixo. Foi para a largura toda, abaixo da linha principal. "Comece em três passos" continua no topo da coluna da direita.

O assistente (`07`) só passa com `IA_CONTAS_LIBERADAS=e2e@skubo.test` no shell, como o `CLAUDE.md` já diz. Na primeira rodada a variável faltava.

### Comandos

- `npx tsc --noEmit`: ok.
- `npm run lint`: sem avisos.
- `npm test`: 255 arquivos e 1.837 testes passando (65 arquivos e 287 testes pulados, os que pedem banco).
- `npm run test:e2e` com banco descartável (Postgres local na porta 5434, banco `skubo_e2e`, seed do e2e): 126 passaram, 0 falharam, 48 pulados de propósito, em 4,6 min. Depois do último ajuste de disposição, `e2e/14` e `e2e/13` rodaram de novo nos três tamanhos: 54 passaram, 0 falharam.

### Capturas

Em `docs/design/equipe-ia-v4/capturas-app/` (fora do git), da loja e2e "Aurora Casa 1" com a Nina e o Caio ligados e quatro propostas abertas:
- `sala-1440-claro.png`, `sala-1440-escuro.png`;
- `sala-1366-claro.png`, `sala-1366-escuro.png`;
- `sala-390-claro.png`, `sala-390-escuro.png`;
- `sala-1440-painel-do-agente.png`.

Todas sem rolagem lateral (largura do documento igual à da janela).

### Em relação à referência (`planta.json` e as capturas)

- Nenhum ponto da planta mudou. As quatro plantas viraram peças com retângulo, para entrar no teste de sobreposição.
- Entrou a cor `rotulo`, para o nome do balcão ter 4,5:1.
- Entraram a faixa do uniforme e o crachá da loja no cubo. A referência não tem, mas o plano pede o personagem com o uniforme e o crachá da loja.
- Saíram a TV e o relógio de parede da cena antiga. O gráfico das 8 semanas continua abaixo.
- Não entraram, porque o plano os tira: o botão "Chamar ao balcão", o botão de tema próprio, a "Saúde da loja" com quatro números e o texto "Publicado no Mercado Livre".
- Na primeira visita, "Comece em três passos" fica acima de "Esperando você".

### O que ficou para depois

- **Quem pediu em `TRABALHO_CRIADO`:** o servidor não grava `dados.de`, então na Sala real ninguém anda até a mesa de outro. Proposta: gravar `dados.de` em `fila.enfileirar` quando o trabalho vem de `pedirAoAgente` ou de uma ordem do Kubo.
- **O Kubo não tem canto de atividade nem ponto de visita na planta:** ele só fala.
- **Balcão pela fila curta:** ele usa `estado.esperando`, que traz as 3 propostas de prazo mais próximo. Um agente com proposta aberta fora dessas 3 fica na mesa, com a etiqueta âmbar.
- **"Encontraria hoje" na etiqueta:** a segunda linha aparece só ao apontar ou focar o agente, para a cena não ficar poluída quando há vários agentes fora do plano. O texto está sempre no nome acessível e na lista da equipe.
- **Barra de progresso:** é uma animação sem número. O servidor não informa quanto do trabalho falta, e a cena não inventa.
