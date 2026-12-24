# Auditoria do Ciclo 24: coerência visual do Skubo

Plano em `PROMPT-CICLO-24-COERENCIA-VISUAL.md`, referência em `docs/design/coerencia-visual/` (os dois fora do git). Este ciclo é só de apresentação: nenhuma rota de API, `prisma/`, `src/modules/`, permissão ou cobrança mudou.

O ciclo começou depois do Ciclo 23 fechado (`docs/AUDITORIA-CICLO-23.md`), com `npx tsc --noEmit`, `npm run lint` e `npm test` passando.

## Como medi

`src/**/*.tsx`, com o `grep` do sistema, pelo script `contar.sh` (no scratchpad da sessão). As regras do teste de coerência são medidas pelo próprio varredor do teste (`src/components/ui/__tests__/regrasDeCoerencia.ts`), que conta linhas com violação fora das exceções.

### Partida (20/12/2026, depois do Ciclo 23)

| Item | Partida |
| --- | --- |
| `<button` cru / `<Button` | 203 / 492 |
| `<input` cru | 100 |
| `<select` cru | 43 |
| `<textarea` cru | 13 |
| `<table` cru | 14 |
| `text-[Npx]` | 136 usos em 20 tamanhos (17 na cena e na sala) |
| `rounded-xl` / `rounded-2xl` / `rounded-[` | 125 / 21 / 11 |
| `shadow-sm` / `md` / `lg` / `xl` / `2xl` | 31 / 12 / 14 / 18 / 2 |
| arquivos com paleta numerada (`bg-red-50` e parentes) | 6 |
| arquivos com `bg-`/`text-`/`border-` `white` ou `black` | 29 |
| `uppercase` | 18 usos em 16 arquivos |
| arquivos com `auth-*` | 7 |
| `hover:scale-` | 2 |
| páginas de `(root)` sem `PageShell` nem `PageHeader` no próprio `page.tsx` | 22 de 55 |
| `<h1` cru | 33 |
| linhas com violação pelo varredor do teste, fora a cena e a sala | 403 (texto 108, raio 162, sombra 55, paleta 40, maiúsculas 18, hover 2, `auth-*` 18) |

As diferenças em relação à partida do prompt vêm de duas fontes:
- o Ciclo 23 acrescentou alguns botões e tamanhos dentro da cena e da sala;
- a medida de páginas sem casca aqui olha só o `page.tsx`, e várias páginas usam a casca num componente importado.

A paleta crua numerada estava em 6 arquivos; a partida do prompt (22) provavelmente contava `white` e `black` também, que estão em 29.

## Etapa 1: fundamentos

- `tailwind.config.ts` ganhou os tamanhos `title` (28/34, -0,02em) e `display` (40/44, -0,025em).
- Saiu de `global.css` a utilidade `.text-display`, que não era usada em lugar nenhum: o nome passou a ser do tamanho de 40.
- `card-hover` deixou de mover o cartão e de trocar a sombra no hover; agora muda só a cor da borda, em 150 ms.
- **Controles:**
  - `button.tsx`: `rounded-lg`; foco `ring-2` com deslocamento sobre o fundo; transição de 150 ms; sem sombra em nenhuma variante; texto de 14 também no `sm`; `lg` de 44 e o `icon-sm` de 32.
  - O botão principal e o destrutivo ficaram em `font-semibold`. O contorno tem fundo `card` (como o protótipo), e o fantasma e o contorno usam `muted` no hover.
  - `input.tsx` ganhou a prop `altura` (`sm` 32, `default` 36, `lg` 44, por `alturaDeCampo`), fundo `card`, `rounded-lg`, foco do padrão, borda `destructive` com `aria-invalid` e nenhuma sombra.
  - `select.tsx` (gatilho com a mesma `altura`, menu `rounded-card` com `shadow-lift`, item `rounded-lg`) e `textarea.tsx` seguem o mesmo padrão.
- **Superfícies que flutuam:** `dialog`, `alert-dialog`, `popover`, `dropdown-menu`, `command` e `sonner` usam `rounded-card`, `shadow-lift` e fundo `card`. Item de menu é `rounded-lg`. O título de diálogo é `text-xl font-semibold`. No celular, o diálogo tem 16 de margem de cada lado, para os cantos aparecerem. O campo do comando tem 44.
- **Demais componentes:**
  - `table` com cabeçalho em `text-xs`;
  - `tabs` com aba ativa em `bg-card shadow-card` e foco do padrão;
  - `badge` em pílula, sem sombra;
  - `page-shell` e `page-header` com h1 `text-2xl` no celular e `text-title` a partir de `sm`;
  - `stat-card` com número em Sora, `text-2xl`, `text-title` ou `text-display`;
  - `floating-action-button` sem encolher ao tocar, com foco visível;
  - `alert` em `rounded-card`;
  - `checkbox` em `rounded-md`;
  - `switch` sem `shadow-sm`, e `DatePickerWithRange` com a altura do padrão e o popover do kit;
  - `OrigemDoValor` sem 11 px.
- **Teste de coerência:**
  - `src/components/ui/__tests__/coerencia.test.ts` usa `regrasDeCoerencia.ts`, o varredor com as regras e as exceções;
  - as 7 regras e a verificação de motivo das exceções ficam em `describe.skip` até a Etapa 6;
  - 14 casos rodam desde já e provam que cada regra pega o que deve e deixa passar o que vale (por exemplo, `rounded-card`, `shadow-lift`, `bg-destructive/10` e `toUpperCase()`);
  - as exceções nascem com a cena e a sala da Equipe IA.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 256 arquivos e 1.851 testes passando (65 arquivos e 295 testes pulados: os que pedem banco e as 8 verificações do teste de coerência).

## Etapa 2: entrada (login, cadastro, senha, boas-vindas)

- **Casca nova:** `src/components/entrada/CascaDaEntrada.tsx`, usada por `(auth)/layout.tsx` e pela página de boas-vindas.
  - A página tem altura inteira (`min-h-dvh`), fundo `bg-background` e duas colunas a partir de `lg`.
  - A coluna do formulário ocupa 45%: logo no topo, conteúdo de até 384 de largura assentado direto no fundo (sem cartão) e rodapé com "© ano Skubo", Termos, Privacidade e Planos.
  - O conteúdo fica centrado na vertical. Quem marca `data-alinhar="topo"` (cadastro e boas-vindas) sobe para o topo, por `has-[[data-alinhar=topo]]`.
  - Abaixo de `lg` sobra só o formulário, com margem lateral de 20. Boas-vindas usa a mesma coluna, sem o painel.
- **Painel** (`PainelDaEntrada.tsx`):
  - é um cartão com 16 de margem, raio 24 e borda `border`, fixo na altura da janela (`sticky top-0 h-dvh`), por isso não sobra faixa embaixo e o cadastro rola com o painel parado;
  - o fundo é um degradê de `primary-soft` para `card` no claro e um brilho roxo discreto sobre `card` no escuro;
  - mostra a frase em `text-display`, a cena e as provas;
  - o raio de 24 é a única exceção de raio do projeto e está na lista do teste com esse motivo.
- **Cena** (`CenaDaEntrada.tsx`):
  - é a mesma `Cena` da Vitrine, importada de `components/equipeIa/cena` sem alteração e carregada com `next/dynamic`;
  - só monta a partir de 1024 de largura, então o celular não baixa a cena;
  - fica parada (sem o motor de movimento), com os agentes e o balcão de exemplo de `equipeIa/vitrine.ts` e o nome "Sua loja";
  - as etiquetas e os rótulos são escondidos por CSS de fora, para ficar como a referência;
  - para leitor de tela é uma figura decorativa ("Escritório da equipe de IA do Skubo").
- **Provas:** ficaram 3 das 4 pedidas. "Equipe de IA que trabalha na loja e só publica com o seu ok" saiu, sem substituta, por dois motivos:
  - a Equipe IA ainda é liberada aos poucos (em produção só a loja do dono tem acesso, e `/planos` só mostra a Equipe IA quando ela abre para todas);
  - no nível "Faz com limite" ela publica dentro do limite sem um ok por item.

  As outras três batem com o produto: sincronização do Mercado Livre e do Bling, custo médio por entrada (`lib/custo.ts`) com lucro por venda (motor do Financeiro), e reposição sobre a venda paga (`reposicaoService`). Os três números falsos ("1.284", "412", "99,4%") saíram.
- **Login:**
  - `page.tsx` virou componente de servidor e entrega o formulário de `FormularioDeLogin.tsx`;
  - h1 "Entrar no Skubo" (`text-2xl` e `text-title` a partir de `sm`) e o subtítulo pedido;
  - "Entrar com o Google" no `Button` de contorno de 44, com o `FcGoogle` de 18;
  - divisor "ou com e-mail" e campos do kit de 44;
  - "Esqueci minha senha" na linha do rótulo da senha;
  - o campo de senha tem "Mostrar"/"Ocultar" (`CampoDeSenha.tsx`, `aria-pressed`, que não tira o foco do campo);
  - o erro aparece no `Alert` do kit logo acima de "Entrar", com a dica do Google mantida;
  - "Entrar" vira "Entrando…" sem mudar de largura;
  - "Ainda não tem conta? Criar conta grátis" e, embaixo, a frase do teste.
- **Frase do teste:** vem de `obterConfiguracaoComercial().diasTeste` (`entrada/diasDeTeste.ts`), a mesma fonte de `/planos`. Se a configuração não carregar, a frase some em vez de inventar um número. O cadastro, que tinha "7 dias" escrito à mão, passou a usar a mesma fonte.
- **Cadastro:** `FormularioDeCadastro.tsx`, com os componentes do kit e a mesma escala.
  - Os dois passos no celular continuam.
  - "Sobre a sua loja" é um título `text-base font-semibold` com um fio acima.
  - Os ids e os nomes que o e2e usa ficaram como estavam.
- **`CamposLoja.tsx`:**
  - campos do kit;
  - os dois selects viraram `SelectNativo`, um componente novo do kit (`ui/native-select.tsx`): é um `<select>` nativo com a aparência e a escala de altura do `Select`. Foi a saída para trocar o select cru sem quebrar o e2e, que preenche `#faixaPedidosMes` e `#comoConheceu` com `selectOption`; no celular ele abre o seletor do próprio aparelho;
  - os canais são `Button` com `aria-pressed`;
  - os aceites usam o `Checkbox` do kit ligado ao texto por `htmlFor`.
- **Esqueci a senha, redefinir e confirmar e-mail:** título, frase, formulário ou mensagem, e link de volta para o login. Sucesso usa o mesmo `Alert`, com os tokens `success` e `role="status"`.
- **Aviso de cookies:**
  - é uma barra colada ao rodapé da janela, com o texto, o link de privacidade e os dois botões de contorno `sm` com o mesmo peso;
  - enquanto está aberto, a página reserva o espaço dele;
  - na entrada a barra ocupa só a coluna do formulário (`classeDaBarra`).
- **Textos:**
  - mudaram só os que o prompt pede (h1 e subtítulo do login, "ou com e-mail" no login, "Criar conta grátis", "Entrando…");
  - placeholders, o divisor do cadastro ("ou use seu e-mail") e "Faça login" ficaram como eram.
- Saíram `.auth-input`, `.auth-button` e `.auth-container` de `global.css`.
- **Achados ao conferir com os olhos:**
  - o `rounded-md` deste projeto vale 8 px, o que num checkbox de 16 px vira um círculo, então o `Checkbox` ficou com `rounded-sm` (6 px) e continua parecendo uma caixinha;
  - uma regra antiga do `global.css` dá `position: relative; z-index: 10` a todo `button`, `input` e `select`, o que escondia a seta do `SelectNativo`. A seta ganhou `z-20`. A regra global ficou como está, porque mexer nela muda empilhamento e clique em outras telas.
- **Prova:**
  - e2e `08-crescimento` e `01-*`: 13 passaram, 0 falharam (14 pulados por tamanho de tela);
  - capturas de login, cadastro e esqueci a senha em 1440, 768 e 375, claro e escuro, todas sem rolagem lateral;
  - o login em 375×667 cabe sem rolar (altura do documento igual à da janela).
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 256 arquivos e 1.851 testes passando.

## Etapa 3: páginas públicas e soltas

- **Peças novas:**
  - `src/components/publico/RodapeLegal.tsx` é o rodapé único de "© ano Skubo", Termos, Privacidade e Planos (e o regulamento do Indique e ganhe onde já aparecia). Entrada, páginas públicas e páginas soltas usam ele.
  - `src/components/publico/CascaSolta.tsx` é a casca das páginas que ficam fora do app e fora da entrada: logo no topo, uma ação opcional à direita, conteúdo centrado ou no topo, rodapé legal. Usam: Assinatura, Descadastro, Pesquisa de cancelamento, Consentimento do conector, a página "não encontrada" da raiz e o erro global.
- **Planos e Vitrine:**
  - títulos em `text-title`/`text-display` com `font-display`;
  - os links de chamada usam `buttonVariants` do kit, sem botão desenhado à mão;
  - cartões com `rounded-card` e `shadow-card`, preço em `font-display text-title tabular-nums`;
  - os 15 px viraram `text-base` e as legendas, `text-xs`.
- **Termos e Privacidade** (`DocumentoMarkdown.tsx`): corpo em `text-base`, h1 do kit, bloco de aviso com `rounded-card`, tabela com o `Table` do kit.
- **Conector** (consentimento e guia): consentimento na `CascaSolta` de 440, com "Permitir" e "Agora não" no `Button` grande do kit.
- **Assinatura:**
  - `CascaSolta` larga, com "Sair" como ação;
  - carregando com `Skeleton`;
  - o `window.confirm` do cancelamento virou `ConfirmDialog` do kit: "Cancelar sua assinatura?", "Você continua usando até o fim do período já pago.", com "Cancelar assinatura" e "Voltar". A chamada à API é a mesma;
  - "Tenho um cupom" é um `Button variant="link"`;
  - os cartões de plano têm o mesmo título (`text-lg`) e o mesmo preço (`font-display text-title`) que os de `/planos`.
- **Erro global** (`global-error.tsx`): ele troca o layout raiz inteiro, por isso carrega o próprio CSS, as fontes (`src/app/fontes.ts`, agora compartilhado com `layout.tsx`) e um script curto que aplica o tema salvo antes de pintar. Usa a `CascaSolta`, com "Tentar de novo".
- **Kit:**
  - o `CardTitle` ganhou tamanho próprio (`font-display text-base font-semibold`); antes herdava o tamanho de onde estivesse;
  - a descrição do `SectionCard` passou de `text-faint` para `text-muted-foreground`, que tem contraste de texto;
  - o cabeçalho do `SectionCard` quebra linha quando a ação não cabe ao lado do título, em vez de cortar.
- **Fica como está:** `/pagina-que-nao-existe` sem sessão vai para o login, porque o middleware só deixa passar as rotas públicas. A página "não encontrada" aparece para quem está logado.
- **Prova:**
  - e2e `08-crescimento`, `13-sem-rolagem-lateral` e `15-conector`: 19 passaram, 0 falharam;
  - capturas de Planos, Vitrine, Termos, Descadastro e Assinatura em 1440 e 375, claro e escuro, todas sem rolagem lateral.
- Comandos: `npx tsc --noEmit` ok, `npm run lint` sem avisos, `npm test` com 256 arquivos e 1.851 testes passando.

## Etapa 4: admin

- **Casca** (`src/components/admin/AdminShell.tsx`):
  - menu lateral de 248, `bg-card`, borda à direita, fixo à esquerda; conteúdo com o mesmo respiro e a mesma largura máxima (1440) do app;
  - no topo, a logo e o selo "Admin" (`rounded-full text-xs font-semibold`, fundo `foreground`, texto `background`);
  - navegação nos grupos pedidos: Visão geral; Clientes; Dinheiro; Comunicação; Inteligência; Segurança. A regra de item ativo é a mesma de antes;
  - rodapé com o e-mail, "Abrir o app" (`Button` de contorno `sm`), o alternador de tema (`useTheme`, mesmo ícone e rótulo "Alternar tema" do app) e "Sair";
  - abaixo de `lg` o menu vira gaveta, aberta por "Abrir menu" num topo de 56; fecha com Esc, com o fundo escurecido e ao navegar. Fechada, a gaveta fica `invisible`, então o Tab não passa por links escondidos;
  - o admin segue o tema claro e escuro (o `next-themes`, que já estava na raiz).
- **Peça compartilhada com o app:** `src/components/navegacao/ItemDeNavegacao.tsx` (`ItemDeNavegacao`, `TituloDeGrupo`, `classeDoItemDeNavegacao`). O menu do app (`Sidebar.tsx`) passou a usar a mesma peça, então os dois menus têm o mesmo item:
  - `rounded-lg` e `text-sm`;
  - ativo em `primary-soft` com texto `primary-strong`;
  - título de grupo `text-xs text-muted-foreground` sem maiúsculas.

  Saíram do menu do app o degradê do item ativo, os 13,5 e 11 px e o `rounded-xl`. A ordem e os nomes do menu não mudaram.
- **Abas por link:** `src/components/navegacao/AbasDeNavegacao.tsx`, com a mesma aparência das `Tabs` do kit, usada pelas seções do Kubo e da Equipe IA no admin. A lista rola por dentro no celular.
- **Kit do admin** (`src/components/admin/ui.tsx`), com a mesma API de antes:
  - `PainelAdmin` é um `SectionCard`;
  - `TabelaAdmin` usa a `Table` do kit, com cabeçalho `text-xs font-medium` sem maiúsculas, número à direita em `tabular-nums` e `EmptyState` no vazio. A largura mínima depende do número de colunas, e a rolagem lateral fica dentro da tabela;
  - `DialogoAcaoAdmin` usa `variant="destructive"` quando é perigoso, com a confirmação e o motivo (`#motivo-acao`) como eram;
  - novos `BarraDeFiltros`, `CampoDoFiltro`, `CampoDeBusca` (filtros e busca numa barra só, colada no topo da lista, controles de 36) e `EstadoDaCarga` (`Skeleton` carregando, `ErrorState` com "Tentar de novo" na falha);
  - `chamarAdmin` e `baixarArquivo` não mudaram.
- **Páginas:**
  - todas abrem com `PageHeader` (as de Kubo e Equipe IA pelo `layout.tsx` de cada seção);
  - saiu o sobretítulo "Plataforma", repetido nas 12 telas: o selo "Admin" já diz onde se está;
  - indicadores em `StatCard`, 2 colunas no celular e 4 no computador. O `Numero` da Equipe IA virou um `StatCard` por dentro;
  - selects crus viraram `SelectNativo` (o e2e do Kubo escolhe a conta com `selectOption`), checkboxes crus viraram o `Checkbox` do kit, botões de texto viraram `Button variant="link"` e os seletores de período viraram `Segmentos`, um componente novo do kit (`ui/segmentos.tsx`, grupo com `aria-pressed` e a aparência das abas);
  - Assinaturas e pagamentos e E-mails e campanhas trocaram os botões com `role="tab"` pelas `Tabs` do kit;
  - toda lista tem vazio, carregando e erro. Antes, várias telas ficavam no esqueleto para sempre quando a API falhava, ou mostravam a mensagem de erro solta;
  - na campanha, "Salvar rascunho" vira contorno quando "Enviar ou agendar" aparece, para ficar uma ação principal só.
- **Kit:**
  - o cabeçalho do `SectionCard` quebra linha quando a ação não cabe ao lado do título;
  - o `SelectNativo` ganhou `classeDoContorno` e o contorno deixou de forçar largura total, o que permite usá-lo numa linha de filtros;
  - as `Tabs` têm o gatilho em `rounded-md` dentro da lista `rounded-lg`, para os cantos ficarem concêntricos.
- **Prova:**
  - e2e `08-crescimento`, `10-agente`, `13-sem-rolagem-lateral` e `14-equipe-ia`: 86 passaram, 0 falharam;
  - o `13` ganhou dois testes, as telas de entrada e 14 telas do admin sem rolagem lateral, nos três tamanhos;
  - capturas de 10 telas do admin em 1440 e 375, claro e escuro, todas sem rolagem lateral, mais a gaveta aberta.

## Etapa 5: o app por dentro

- **As piores telas:**
  - `NovaSaidaModal.tsx`, `FornecedorForm.tsx` e `FornecedorList.tsx` não eram importados por nenhum arquivo. A nova saída de verdade é `NovaSaidaDialog.tsx` e o cadastro de fornecedor é outro. Os três foram apagados em vez de redesenhados;
  - `NovaSaidaDialog.tsx`: tirou o fundo translúcido, a sombra, o raio e o desfoque próprios e ficou com os do `Dialog`. Título `text-xl font-semibold`, rótulos `text-sm`, campos e gatilhos de 36, fechar `icon-sm` fantasma;
  - Pedidos de compra, pendentes e concluídos:
    - carregando em `Skeleton`, erro em `ErrorState` e vazio em `EmptyState`;
    - cartão do kit em volta da lista;
    - botões de editar e excluir de 32 com ícones do `lucide` (saiu o `react-icons`);
    - âmbar, azul, vermelho e verde crus viraram `warning`, `info`, `destructive` e o botão principal;
    - os textos ficaram como eram;
  - `comecar/page.tsx`, `operacao/ideias/page.tsx` e `Spotlight.tsx` entraram na varredura geral (raio, texto e tokens). O `Spotlight` já estava no padrão.
- **Varredura geral** (scripts no scratchpad, conferidos linha a linha no diff):
  - **Raio:**
    - `rounded-2xl`/`3xl` viraram `rounded-card`;
    - `rounded-xl` virou `rounded-card` em cartão (fundo `card` com borda, ou com `shadow-card`/`shadow-lift`) e em esqueleto de cartão, e `rounded-lg` em controle, ícone e bloco interno;
    - `rounded-[9px]` virou `rounded-lg`, e os quadradinhos de 3 e 4 px viraram `rounded`;
  - **Sombra:**
    - `shadow-xl`/`2xl` e o que flutua (`fixed`, `absolute`) viraram `shadow-lift`;
    - o resto virou `shadow-card`;
    - sombra só no hover saiu;
  - **Texto:**
    - 10 a 12,5 px viraram `text-xs`, 13 e 14 px viraram `text-sm`;
    - títulos de cartão em 15 e 16 px viraram `font-display text-base`;
    - os h1 de 26 e 28 px viraram `text-2xl sm:text-title`, como o da casca;
  - `uppercase` e `tracking-wide` saíram de rótulos e títulos;
  - o `hover:scale` do botão do Kubo e do assistente saiu.
  - Diálogos (produto, reposição, fornecedor, pedido, saída, venda do ML) perderam os ajustes que imitavam vidro (`bg-card/95`, `shadow-xl`, `rounded-xl`, `backdrop-blur`) e ficaram com o `Dialog` do kit.
- **Controles crus que viraram kit:**
  - 41 botões com cara de botão comum (`bg-primary` ou contorno com `px-4`) viraram `Button`, com 44 virando `lg`, principalmente na Equipe IA. O nome acessível de cada um ficou igual;
  - selects, textareas e campos de texto, número e data viraram `SelectNativo`, `Textarea` e `Input` em 20 arquivos. Ficaram de fora:
    - campos embutidos numa caixa própria (`border-0`/`bg-transparent`, como a caixa do assistente e a barra de pedido), onde o campo do kit daria borda dupla;
    - checkbox, arquivo e oculto.
- **Títulos:**
  - Aprovações, Planos, Agenda e Reunião da Equipe IA trocaram o cabeçalho feito à mão pelo `PageHeader`;
  - o `Header` antigo de `app/components` passou a usar o `PageHeader` por dentro;
  - Criar armazém ganhou casca, cartão e botões do kit;
  - a tela do Kubo (`/ia`) é um chat da altura da tela e ganhou um h1 só para leitor de tela.
- **Regressão achada e corrigida:** na Etapa 1 o `Input` passou de fundo transparente para `card`. Com a regra antiga do `global.css` que põe todo `input` na camada 10, as lupas desenhadas por cima dos campos de busca ficaram escondidas em várias telas. Entrou em `global.css` uma regra curta: ícone posicionado irmão de `input`, `select` ou `textarea` fica na camada 20. A regra antiga da camada 10 continua.
- **Acessibilidade:** "Nova Saída Manual" mostra só o ícone no celular e agora tem `aria-label`.

## Etapa 6: prova

### Antes e depois

Medido com o mesmo `contar.sh` da partida, em `src/**/*.tsx`.

| Item | Partida | Depois |
| --- | --- | --- |
| linhas com violação pelo teste de coerência, fora as exceções | 403 | 0 |
| `text-[Npx]` | 136 usos em 20 tamanhos | 17, todos na cena e na sala (exceção) |
| `rounded-xl` / `rounded-2xl` / `rounded-[` | 125 / 21 / 11 | 6 / 0 / 4, todos na cena, na sala e no painel da entrada (exceções) |
| `shadow-sm` / `md` / `lg` / `xl` / `2xl` | 31 / 12 / 14 / 18 / 2 | 4 / 0 / 0 / 0 / 0, os 4 na cena e na sala |
| arquivos com paleta numerada | 6 | 0 |
| `uppercase` | 18 usos em 16 arquivos | 0 |
| arquivos com `auth-*` | 7 | 0 |
| `hover:scale-` | 2 | 0 |
| `<button` cru / `<Button` | 203 / 492 | 121 / 573 |
| `<input` / `<select` / `<textarea` / `<table` crus | 100 / 43 / 13 / 14 | 41 / 17 / 5 / 11 |
| `<h1` cru | 33 | 22 |
| páginas de `(root)` sem casca no próprio `page.tsx` | 22 de 55 | 21 de 55 (todas têm h1, ver abaixo) |
| arquivos com `react-icons` | 7 (medido no último commit) | 2 (só o `FcGoogle` do login e do cadastro) |
| arquivos com `white`/`black` | 29 | 26 |

O que os números crus de "depois" ainda contam:
- **`<button` cru (121):** itens de lista e de menu, chips que ligam e desligam, linhas clicáveis, abas próprias da Sala e o `Segmentos` do kit. São controles que não são o botão do kit, e todos têm o foco do padrão.
- **`<input` cru (41):** checkbox e arquivo nativos, campos embutidos numa caixa própria (assistente, barra de pedido, captura rápida) e os que montam classe por expressão.
- **`<select` cru (17):** o de dentro do `SelectNativo` e os que montam classe por expressão.
- **`<table` cru (11):** DRE, grade da Agenda, tabela de resposta da IA e tabelas de detalhe do Financeiro, já com cabeçalho `text-xs` sem maiúsculas.
- **`<h1` cru (22):** os das cascas e componentes do kit (`PageShell`, `PageHeader`, `CascaDaEntrada`, `DocumentoMarkdown`), a página do agente, a Sala, o Consentimento do conector, Chave própria (subtítulo com valores no meio da frase), o h1 da Operação no celular e o h1 só para leitor de tela do Kubo. Todos na escala `text-2xl sm:text-title` em `font-display`.
- **Páginas sem casca no `page.tsx`:** elas entregam um componente que abre com a casca (Equipe IA, Vendas por aba, Visão geral, conector) ou são passagem (callback do Mercado Livre, redirecionamento de Estoque).
- **`white`/`black`:** texto branco sobre o degradê do produto, o fundo escurecido de diálogo e gaveta, e a prévia de e-mail, que é branca de propósito.

### Resultado

- `npx tsc --noEmit` ok; `npm run lint` sem avisos nem erros.
- `npm test`: 256 arquivos e 1.859 testes passando. Os pulados (65 arquivos, 287 testes) são os que pedem banco. O teste de coerência roda sem `skip`, com as 7 regras e a verificação de motivo das exceções, e passa com zero violação.
- `npm run test:e2e` completo: 132 passaram, 0 falharam, 48 pulados (os que valem para um tamanho de tela só).
  - O `13-sem-rolagem-lateral` cobre agora as telas principais, as 4 de entrada e 14 do admin, nos três tamanhos.
  - Depois dos últimos ajustes de Pedidos de compra e Saídas, o `13` e o `06` rodaram de novo: 12 passaram.
- Capturas: 106 arquivos em `docs/design/coerencia-visual/prints/` (fora do git), cada um olhado. Nos temas claro e escuro, em 375, 768 e 1440:
  - entrada e páginas soltas: login, cadastro, esqueci a senha, boas-vindas, planos, assinatura e não encontrada;
  - app: Visão geral, Produtos, Pedidos de compra, Nova saída com o modal aberto, Financeiro e Aprovações da Equipe IA;
  - admin: Visão geral, Contas, Assinaturas e pagamentos e Equipe IA, mais a gaveta aberta em 375 e 768.

  Boas-vindas usou um usuário criado só no banco descartável (`e2e-boas-vindas@skubo.test`, sem termos aceitos).
- **O que as capturas pegaram e foi corrigido:**
  - Pedidos de compra e Saídas rolavam 6 a 8 px de lado em 768: a linha de busca, período e botão ficava em linha já em `md`, com o menu aberto. Agora a linha só fica horizontal a partir de `lg`, e a busca ficou com 36 como o seletor de período (estava com 40);
  - o valor total de Pedidos de compra aparecia como "R$ 0.00" e passou a usar `formatBRL`;
  - nos cartões estreitos do admin, a última coluna da tabela era cortada.
- **Comparação com as referências:**
  - `capturas/login-claro.png`: coluna do formulário de 45% com o painel e a cena à direita;
  - `capturas/admin-claro.png`: menu de 248 com o selo, os grupos e o rodapé, título e frase, linha de `StatCard`, tabela em cartão.

  A estrutura, a hierarquia e as medidas batem. As diferenças vêm de usar os componentes reais: o rodapé do menu do admin tem o tema e o sair como ícones, e o admin abre com o painel comercial que já existia.

### O que ficou de fora, e por quê

- **A regra antiga do `global.css`** (`position: relative; z-index: 10` em todo controle e `pointer-events: none` em quem tem `absolute` no nome da classe) ficou. Tirar muda empilhamento e clique em telas que não foram reconferidas uma a uma. Só entrou a regra pequena dos ícones ao lado de campo.
- **121 `<button` crus** são itens de lista, de menu e de quadro, chips e abas da Sala: não são o botão do kit e todos têm foco visível. Os campos embutidos e os checkboxes nativos também ficaram.
- **`window.confirm`** ainda está em 21 arquivos. Só o de Assinatura virou `ConfirmDialog`. Os de Usuários e do Conector são os que o e2e `08` e o `15` confirmam pelo evento de diálogo do navegador. Trocar todos é mudança de comportamento e fica para um ciclo próprio.
- **Ficaram como estavam:**
  - a cena e a sala da Equipe IA (como o prompt pede);
  - o h1 dentro do cartão da página do agente;
  - o h1 da Sala;
  - o cabeçalho de Chave própria, que tem valores no meio da frase.

  Os três h1 já usam a escala da casca.
- **Textos em maiúsculas de título** ("Pedidos Pendentes", "Registrar Nova Saída") ficaram, porque a regra deste ciclo é não mudar texto de tela. O que saiu foi só o `uppercase` de CSS.
- **768 de largura** não está entre os tamanhos do e2e (1440, 1366 e 390). A rolagem lateral nessa largura foi pega pelas capturas, não pelo teste.
- **Ambiente:** no meio da prova o Postgres descartável (porta 5434) estava desligado. Ele foi parado às 17:54, fora dos scripts desta sessão. Foram recriados os diretórios que o macOS apaga e o banco subiu de novo, sem perda. A primeira rodada do e2e falhou por isso, e a segunda é a que vale.

## Oferta: estoque, lucro e uma equipe de IA

Ramo `ciclo-24-oferta`, em 21/12/2026, a partir de `539aefe`. Sem deploy e sem mexer em variável de produção.

**Objetivo.** A comunicação do produto passa a ser "Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. A partir de R$ X por mês.", com X lido do preço mensal da configuração comercial. Preço, crédito, cobrança e regra de negócio ficam como estavam.

### Como liga

Uma variável nova, `EQUIPE_IA_DEGUSTACAO_GERAL`, desligada por padrão. Quem liga é o Lucas.

| Estado | Quem entra na Equipe IA | Site | App |
|---|---|---|---|
| Desligada (padrão) | só as contas da lista, como hoje | igual a hoje | texto novo só para quem já tem a Equipe IA |
| Ligada | toda conta com assinatura ativa | frase nova, preço, três frentes, equipe incluída | texto novo para todos |

- Ligada, a variável não passa por cima de `EQUIPE_IA`, do interruptor do admin, da assinatura ativa nem da tabela de preço do modelo. Ela só troca a pergunta "a conta está na lista?" por "sim".
- O site (painel da entrada, `/planos`, vitrine, título da aba, manifesto) olha só o ambiente: `EQUIPE_IA` e `EQUIPE_IA_DEGUSTACAO_GERAL` ligadas.
- Dentro do app o texto segue a conta: aparece para quem teria a Equipe IA com o Skubo em dia. Por isso a loja do dono, que já está na lista, vê o texto novo no app antes de a variável ser ligada.
- Login, cadastro e esqueci a senha são páginas estáticas. A variável é lida no build, então ligar pede um deploy novo depois de gravar a variável.
- Admin › Equipe IA › Prontidão ganhou a linha "EQUIPE_IA_DEGUSTACAO_GERAL", para conferir o estado sem abrir a Vercel.

### Decisões

1. **Não existe página inicial pública.** `/` manda quem não entrou para `/login`. A primeira tela pública é o painel ao lado do login e do cadastro, mais `/planos`. Título, subtítulo e os três blocos entraram nos dois. Uma página inicial própria seria tela nova e mudança de rota, fora deste pedido.
2. **No celular o painel da entrada não aparece.** A frase e o preço entram numa linha sob o título do formulário, só abaixo de 1024 de largura.
3. **O preço na tela de entrada.** As três telas estáticas guardam o preço do build. Gravar a configuração comercial no admin (preços ou planos da Equipe IA) agora refaz essas telas (`revalidarPaginasDaOferta`). Isso também conserta um atraso que já existia: os dias de teste do login ficavam com o valor do build.
4. **O passo de boas-vindas é um slide do tour.** O tour de primeiro acesso ganhou o segundo passo, com quem vem na assinatura, os créditos do mês e quanto gasta uma resposta e um pedido ao Kubo. Sem a Equipe IA o tour fica com os seis passos de antes.
5. **Aviso de crédito acabando.** A Sala passa a mostrar, a partir de 80% do ciclo, quanto resta e o atalho "Ver planos". As duas notificações (da Equipe IA e do Skubo IA) dizem o caminho de Planos no texto. O aviso de crédito zerado trocou "Ver pacotes" por "Ver planos", que é o nome da tela.
6. **Manual e perguntas frequentes** são texto fixo e não seguem a variável. Saiu "chegando às lojas aos poucos" e entrou uma frase que vale nos dois estados.
7. **Página pública da Nina.** Dizia "a cada 15 minutos". A rotina roda nos minutos 0 e 30 desde 20/12, então a frase estava errada e era promessa de prazo. Ficou sem intervalo.
8. **Painel da entrada em tela baixa.** A frase nova é mais longa que a antiga. Com a oferta, o título fica em 28 quando a tela tem menos de 800 de altura, e o escritório se ajusta à altura que sobra. Sem a oferta o painel é exatamente o de antes.

### Levantamento

Textos que falavam só de estoque, ou de estoque e lucro sem a equipe:

| Onde | Texto |
|---|---|
| `src/app/layout.tsx` (título e Open Graph) | Skubo: estoque, reposição e lucro para quem vende no Mercado Livre |
| `src/app/layout.tsx` (descrição) | Estoque e reposição para quem vende no Mercado Livre. Controle multi-armazém, kits, pedidos de compra e sincronização com o Mercado Livre. |
| `src/app/layout.tsx` (descrição do Open Graph) | O estoque e o lucro da sua loja, num cubo só. |
| `src/app/manifest.ts` | Estoque, reposição e resultado de quem vende no Mercado Livre. |
| `src/app/(publico)/planos/page.tsx` (descrição) | Estoque, reposição e lucro do Mercado Livre e do Bling num lugar só. Teste grátis, sem cartão. |
| `src/components/entrada/PainelDaEntrada.tsx` | título "O estoque e o lucro da sua loja, num cubo só." e três provas sem a equipe |
| `src/app/(auth)/register/FormularioDeCadastro.tsx` | Comece a controlar seu estoque em minutos. |
| `src/modules/comercial/configuracao.ts` (`textosOferta`) | título, subtítulo e cinco benefícios de `/planos` e `/assinatura`, sem a equipe |
| `src/modules/onboarding/tourSlides.ts` | primeiro passo: "O estoque e o lucro da sua loja, num cubo só" |
| `src/app/(root)/comecar/page.tsx` | "O que você ganha", quatro itens, nenhum da equipe |
| `src/modules/email/automacoes.ts` | boas-vindas e os outros e-mails de ciclo de vida |
| `src/modules/email/modelos/convite-equipe.ts` | O Skubo junta estoque, reposição e lucro do Mercado Livre e do Bling num lugar só. |
| `docs/juridico/termos.md` | O Skubo é um sistema on-line de gestão de estoque, reposição e lucro |
| instruções para o modelo (`ia/prompts/assistente.ts`, `agente/ajuda.ts`, `controle/analiseIa.ts`, `email/gerarComIa.ts`) | "sistema de estoque, reposição e financeiro" |

Textos que tratavam a Equipe IA como lista de espera, ou como coisa à parte:

| Onde | Texto |
|---|---|
| `src/modules/equipeIa/acesso.ts` | A Equipe IA está em teste com lojas convidadas. Sua loja entra na lista em breve. |
| `src/components/equipeIa/vitrine/Vitrine.tsx` | A Equipe IA está sendo liberada aos poucos para as lojas do Skubo. O resto do Skubo você usa desde o primeiro dia. |
| `src/components/equipeIa/vitrine/Vitrine.tsx` | A Equipe IA é contratada à parte da assinatura do Skubo. |
| `src/app/(publico)/planos/page.tsx` | a seção Equipe IA só aparecia com "liberar todas" no admin, e dizia "Contratação dentro do Skubo, além da assinatura." |
| `src/app/(root)/ajuda/manual/page.tsx`, `docs/MANUAL-DO-USUARIO.md` | A Equipe IA está chegando às lojas aos poucos: se o menu não aparece, ela ainda não foi liberada para a sua. |
| `docs/ajuda/perguntas-frequentes.md` | Ela está chegando às lojas aos poucos. Quando for liberada para a sua, o menu ganha a seção Equipe IA. |

Valor escrito à mão em tela tocada:

| Onde | Texto |
|---|---|
| `src/app/(publico)/planos/page.tsx` | "(cada pergunta usa 5)" |
| `src/modules/equipeIa/vitrine.ts` | "A cada 15 minutos confere as perguntas sem resposta" |

### Antes e depois

"Depois" é o que aparece com a oferta ligada. Onde a coluna "Sem a oferta" diz "igual a antes", a tela não muda enquanto a variável estiver desligada. Os valores em itálico são lidos da configuração comercial; os números abaixo são os do padrão de hoje.

| Tela | Antes | Depois | Sem a oferta |
|---|---|---|---|
| Título da aba e Open Graph | Skubo: estoque, reposição e lucro para quem vende no Mercado Livre | Skubo: estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre | igual a antes |
| Descrição do site | Estoque e reposição para quem vende no Mercado Livre. Controle multi-armazém, kits, pedidos de compra e sincronização com o Mercado Livre. | Veja o que vai faltar, quanto sobra em cada venda e conte com uma equipe de IA que espera a sua aprovação. | igual a antes |
| Descrição do Open Graph | O estoque e o lucro da sua loja, num cubo só. | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. | igual a antes |
| Manifesto do app | Estoque, reposição e resultado de quem vende no Mercado Livre. | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. | igual a antes |
| Painel da entrada, título | O estoque e o lucro da sua loja, num cubo só. | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. | igual a antes |
| Painel da entrada, subtítulo | não havia | A partir de *R$ 37,90* por mês. | não aparece |
| Painel da entrada, bloco 1 | Mercado Livre e Bling sincronizados com o estoque local | O que vai faltar, antes da próxima compra chegar | igual a antes |
| Painel da entrada, bloco 2 | Custo médio por entrada e lucro de verdade em cada venda | Quanto sobra em cada venda, com tarifa, frete e imposto | igual a antes |
| Painel da entrada, bloco 3 | Reposição projetada sobre a venda real | *Kubo e Nina* na sua equipe de IA, esperando o seu ok | igual a antes |
| Login, sob o título | Estoque, lucro e equipe de IA para quem vende no Mercado Livre. | no celular: Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. A partir de *R$ 37,90* por mês. Em tela larga a frase fica só no painel. | igual a antes |
| Cadastro, sob o título | *7* dias grátis, sem cartão. Comece a controlar seu estoque em minutos. | *7* dias grátis, sem cartão. A partir de *R$ 37,90* por mês. No celular, uma linha antes com a frase do produto. | igual a antes |
| `/planos`, descrição da página | Estoque, reposição e lucro do Mercado Livre e do Bling num lugar só. Teste grátis, sem cartão. | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. A partir de *R$ 37,90* por mês. Teste grátis, sem cartão. | igual a antes |
| `/planos`, título | o título da configuração ("Escolha o plano da sua loja") | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. O título da configuração desce para cima dos cartões dos planos. | igual a antes |
| `/planos`, sob o título | o subtítulo da configuração | A partir de *R$ 37,90* por mês. E, embaixo, o subtítulo da configuração. | igual a antes |
| `/planos`, três blocos | não havia | "O que vai faltar": A Reposição mostra o que acaba antes da próxima compra chegar, contando o estoque local, o Full e os pedidos em aberto. "Quanto sobra": O lucro de cada venda, já com tarifa, frete, imposto e o custo do produto. "Uma equipe de IA que espera o seu ok": *Kubo e Nina* já vêm na assinatura. O trabalho fica pronto e nada vai para o comprador sem passar por você ou pelo limite que você definiu. | não aparecem |
| `/planos`, cartões Mensal e Anual | só os preços | mais a linha "*Kubo e Nina* incluídos, com *30* créditos por mês" | igual a antes |
| `/planos`, Skubo IA | (cada pergunta usa 5) | (cada pergunta usa *5*), lido de `iaPesoPorRecurso.CHAT` | o mesmo, nos dois estados |
| `/planos`, seção da Equipe IA | título "Equipe IA", só com "liberar todas" no admin. Texto: Agentes que respondem perguntas e organizam o trabalho da loja no Mercado Livre, dentro dos limites que você define. | título "Passo seguinte: os planos da Equipe IA". Texto: *Kubo e Nina* já vêm na assinatura. Os outros *5* agentes entram nos planos da Equipe IA. | igual a antes |
| `/planos`, rodapé da seção | Contratação dentro do Skubo, além da assinatura. | Os planos da Equipe IA são contratados dentro do Skubo e somam à assinatura. | igual a antes |
| Vitrine, sob os botões | não havia | *Kubo e Nina* já vêm na assinatura do Skubo, com *30* créditos por mês. A partir de *R$ 37,90* por mês. Os outros *5* agentes entram nos planos da Equipe IA. | não aparece |
| Vitrine, aviso de liberação | A Equipe IA está sendo liberada aos poucos para as lojas do Skubo. O resto do Skubo você usa desde o primeiro dia. | não aparece | igual a antes |
| Vitrine, planos | A Equipe IA é contratada à parte da assinatura do Skubo. | *Kubo e Nina* já vêm na assinatura do Skubo, com *30* créditos por mês. Os planos abaixo aumentam a equipe e os créditos. | igual a antes |
| Vitrine, página da Nina | A cada 15 minutos confere as perguntas sem resposta e as mensagens de pós-venda. Quando o Mercado Livre avisa uma pergunta nova, começa na hora. | Confere as perguntas sem resposta e as mensagens de pós-venda ao longo do dia. Quando o Mercado Livre avisa uma pergunta nova, ela entra na fila da Nina. | o mesmo, nos dois estados |

Dentro do app, "com a equipe" quer dizer conta que teria a Equipe IA com o Skubo em dia:

| Tela | Antes | Com a equipe | Sem a equipe |
|---|---|---|---|
| Assinatura, cartões Mensal e Anual | só os preços | mais a linha "*Kubo e Nina* incluídos, com *30* créditos por mês" | igual a antes |
| Assinatura, abaixo dos planos | não havia | Os outros *5* agentes entram nos planos da Equipe IA. Ver os planos da Equipe IA (abre `/equipe-ia/planos`; com o teste vencido abre a vitrine). Com a assinatura já ativa, a linha começa com "Sua assinatura traz *Kubo e Nina* incluídos, com *30* créditos por mês." | não aparece |
| Planos da Equipe IA, "Seu plano agora" | Degustação: 30 créditos por mês incluídos no Skubo. | Degustação: *Kubo e Nina* incluídos na assinatura do Skubo, com *30* créditos por mês. | a tela não abre |
| Tour, passo 1 | O estoque e o lucro da sua loja, num cubo só | Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre | igual a antes |
| Tour, passo 2 (novo) | não havia | *Kubo e Nina* já fazem parte da sua assinatura. A equipe de IA deixa o trabalho pronto e espera o seu ok: nada vai para o comprador sem passar por você. São *30* créditos por mês: uma resposta gasta *1* crédito e um pedido ao Kubo gasta *5* créditos. Para começar, abra Equipe IA no menu. | não aparece |
| Configurar minha loja, "O que você ganha" | quatro itens | mais "*Kubo e Nina* incluídos, com *30* créditos por mês.", com link para a Sala | igual a antes |
| Sala, medidor de créditos | "24 de 30 créditos usados" | a partir de 80%: a barra muda de cor e aparece "Restam *6* créditos neste ciclo. Ver planos" | a tela não abre |
| Sala, créditos zerados | botão "Ver pacotes" | botão "Ver planos" | a tela não abre |
| Notificação, 80% dos créditos da equipe | Foram 24 de 30 créditos neste ciclo. Nada é cobrado a mais sem você pedir. | Foram 24 de 30 créditos neste ciclo. Quando acabam, a equipe avisa e para: nada é cobrado a mais. Em Planos dá para aumentar a equipe ou comprar um pacote. | não é criada |
| Notificação, créditos da equipe zerados | As perguntas continuam chegando para você em Aprovações. Nada é cobrado a mais: compre um pacote ou troque de plano para a equipe voltar. | As perguntas continuam chegando para você em Aprovações. Nada é cobrado a mais. Em Planos dá para trocar de plano ou comprar um pacote para a equipe voltar. | não é criada |
| Notificação, créditos do Skubo IA acabando | Garanta mais créditos para não ficar sem resposta. Abre `/ia`. | Em Planos dá para comprar um pacote ou aumentar a equipe antes de acabar. Abre `/equipe-ia/planos`. | igual a antes |
| Notificação, créditos do Skubo IA zerados | Compre um pacote para continuar perguntando. Abre `/ia`. | Em Planos dá para comprar um pacote ou aumentar a equipe para continuar. Abre `/equipe-ia/planos`. | igual a antes |
| Manual, Equipe IA | A Equipe IA está chegando às lojas aos poucos: se o menu não aparece, ela ainda não foi liberada para a sua. | Se o menu não aparece, a Equipe IA ainda não está liberada para a sua loja. | o mesmo, nos dois estados |
| Perguntas frequentes | Ela está chegando às lojas aos poucos. Quando for liberada para a sua, o menu ganha a seção Equipe IA. A assinatura do Skubo precisa estar ativa. | A seção Equipe IA aparece no menu quando ela está liberada para a sua loja. A assinatura do Skubo precisa estar ativa. | o mesmo, nos dois estados |

### De onde vem cada valor

| Valor na tela | Fonte |
|---|---|
| R$ 37,90 | `precoMensalCentavos` da configuração comercial |
| Kubo e Nina | plano com `incluido: true` da oferta da Equipe IA, pelos agentes do plano |
| 30 créditos por mês | `creditosMes` desse plano |
| os outros 5 agentes | sete agentes menos os do plano incluído |
| 1 crédito por resposta, 5 por pedido ao Kubo | `gastoPorTrabalho.resposta` e `.ordem` da oferta |
| 5 créditos por pergunta ao Skubo IA | `iaPesoPorRecurso.CHAT` |
| 7 dias grátis | `diasTeste` |

`comercial/__tests__/comunicacao.test.ts` varre `src` e falha se "37,90" ou "30 créditos" aparecer escrito num arquivo de tela ou de módulo.

### O que a comunicação não promete

Conferido por teste (`comunicacao.test.ts`) em todo texto novo: nada de resultado em vendas ou lucro, de tempo de resposta, de IA mudando preço ou campanha sem a pessoa, de parceria oficial com o Mercado Livre, de outro marketplace, nem dos sete agentes dentro da assinatura. A vitrine e `/planos` dizem quantos agentes ficam para os planos da Equipe IA logo ao lado de quem já vem. Duda e Téo seguem com "Por enquanto só sugere. Quem muda é você." na vitrine.

Duas frases antigas continuam e ficam para o Lucas decidir, porque falam de quando o trabalho começa, não de quando a resposta sai: "O aviso do Mercado Livre chega ao Skubo na hora, de dia ou de madrugada." (vitrine) e "monta o dossiê na hora" (página do Caio).

### Listado e não mexido

- **E-mails de ciclo de vida** (`AUTOMACOES_PADRAO`): os textos vivem na tabela `AutomacaoEmail` e são editados no admin. Mudar o padrão no código não chega a um banco que já tem as linhas, e o texto do banco não segue a variável. Sugestão para o e-mail de boas-vindas, para colar no admin depois de ligar a variável: trocar o último parágrafo por "O Kubo e a Nina já vêm na sua assinatura, com créditos todo mês. Para ligar, abra Equipe IA no menu."
- **Convite para a equipe** (`convite-equipe.ts`): é enviado para quem ainda não tem conta, sem saber se a loja tem a Equipe IA.
- **Termos de uso**: mudar o texto mexe na versão que o cliente aceitou.
- **Instruções para o modelo**: descrevem o sistema para a IA. Mudança ali pede as avaliações (`avaliar:agente`, `avaliar:equipe`).
- **`textosOferta` da configuração comercial**: título, subtítulo e benefícios de `/planos` e `/assinatura` são do admin. Se quiser um benefício da equipe na lista, é em Admin › Preços, e vale nos dois estados.
- **Sala, primeira visita** (`PaineisDaSala.tsx`): "Você ganha 60 créditos de teste por 7 dias." está escrito à mão. Fora do pedido.
- **"A Equipe IA está em teste com lojas convidadas."** (`acesso.ts`): continua sendo a verdade com a variável desligada. Ligada, ninguém vê.

### Prova

Tudo rodou no worktree `estoque-api-1-oferta`, com banco descartável próprio (`skubo_oferta` e `skubo_oferta_teste`, na porta 5434) e servidor na porta 3210, para não cruzar com as outras sessões.

| O quê | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erro |
| `npm run lint` | sem aviso |
| `npm test`, com `TESTE_BANCO_URL` | 326 arquivos e 2.171 testes, todos passando |
| e2e completo, build e servidor com a variável desligada | 142 passaram, 0 falharam, 74 pulados de propósito (testes de um tamanho só, o áudio do Kubo e o bloco da variável ligada). Rodou duas vezes, a segunda sobre o código final |
| e2e completo, build e servidor com a variável ligada | 151 passaram na primeira rodada e 2 falharam, os dois no spec novo e por defeito do próprio teste (ver abaixo). Nenhum teste antigo falhou com a variável ligada |
| `17-oferta-com-equipe` e `13-sem-rolagem-lateral`, variável ligada, sobre o código final | 27 passaram, 0 falharam, 15 pulados de propósito |
| Capturas | 72, em 1440 × 900, 1366 × 680 e 390 × 844, claro e escuro, com a variável ligada: login, cadastro, `/planos`, vitrine, Configurar minha loja, tour, Assinatura (ativa e vencida), planos da Equipe IA e a Sala com 80% dos créditos usados. Ficam fora do git |

**Testes novos.** `acesso.test.ts` (a variável, o site e a conta), `incluido.test.ts` (quem vem e com quantos créditos), `comunicacao.test.ts` (a frase, as frentes, o que não promete, nenhum valor escrito à mão, o passo do tour), `ofertaComEquipe.test.ts`, `avisoDeCreditos.test.ts`, `revalidarOferta.test.ts` (toda rota que grava a configuração refaz as telas de entrada), mais casos em `consumo.test.ts` e `vitrine.test.ts`. O e2e `17-oferta-com-equipe` tem um bloco para cada estado da variável.

**O que a prova pegou e foi corrigido:**

- No painel da entrada em 1366 × 680, o escritório passava por cima do preço e dos blocos, porque o título novo ocupa mais linhas. Entrou a decisão 8.
- Dois testes do spec novo falharam na primeira rodada com a variável ligada. Um lia a configuração antes de o login do admin terminar; o outro quebrava quando o login da conta vencida era redirecionado no meio da navegação. Os dois eram defeito do teste e passaram depois do ajuste.
- O preço trocado no admin não chegava ao login, que é estático. O teste "preço novo no admin chega à tela de entrada sem novo build" cobre a correção.

**O que não foi provado:**

- Nada rodou contra a produção. A variável não foi criada na Vercel.
- O aviso de 80% na Sala foi conferido por teste unitário e por captura com dado posto à mão no banco descartável, não por um e2e.
- As notificações de crédito foram conferidas por teste unitário. Não há e2e que gaste créditos até a faixa de aviso.
- Os e-mails não mudaram, então não há prova deles.

### O que fica com o Lucas

1. **Ligar.** Gravar `EQUIPE_IA_DEGUSTACAO_GERAL=1` na produção e publicar de novo a partir do último commit (as telas de entrada leem a variável no build). Antes disso nada muda para quem não está na lista.
2. **Custo ao ligar.** Toda loja com assinatura ativa passa a poder ligar a Nina. Pela oferta padrão, cada loja que liga recebe o teste de 7 dias com 60 créditos e depois 30 créditos por mês. O teto de custo por loja segue o da oferta, 4,5 centavos por crédito do ciclo: até R$ 4,05 no mês do teste (os 60 do teste mais os 30 incluídos entram na conta do teto) e R$ 1,35 por mês depois. O disjuntor da plataforma continua em R$ 50 por dia e R$ 500 por mês, que são os padrões do código. `EQUIPE_IA_ESCRITA` segue desligada: nada vai ao Mercado Livre.
3. **E-mails.** Trocar no admin o texto de boas-vindas, se quiser que ele fale do Kubo e da Nina (sugestão em "Listado e não mexido").
4. **Uma página inicial própria.** Hoje quem chega em `www.skuboapp.com` cai no login. A frase nova está no painel ao lado. Se quiser uma página de venda antes do login, é um trabalho à parte, com esboço em duas direções primeiro.
5. **As duas frases com "na hora"** da vitrine, que ficaram como estavam.

## Teste com cartão e oferta nova

Ramo `ciclo-24-oferta`, em 21/12/2026, sobre `721ea33`. Duas decisões do Lucas:

- **A.** O teste grátis de 7 dias pede cartão. Nenhum lugar do produto diz "sem cartão".
- **B.** A comunicação é "Estoque, lucro e uma equipe de IA para a sua loja do Mercado Livre. A partir de R$ 37,90 por mês.", com o preço lido da configuração comercial.

Sem deploy e sem mexer em variável de produção.

### Etapa 1: levantamento

**Onde o produto dizia "sem cartão".** Fora daqui ficam "cartão" no sentido de bloco da tela, os cartões da loja no Financeiro, os planos de ciclos antigos e as tabelas desta auditoria.

| Onde aparece | Arquivo | Texto |
|---|---|---|
| Login e cadastro, sob o título | `src/components/entrada/diasDeTeste.ts:13` (`fraseDoTeste`) | *7* dias grátis, sem cartão. |
| `/planos`, descrição da página (com e sem a oferta) | `src/app/(publico)/planos/page.tsx:23` | ... Teste grátis, sem cartão. |
| `/planos` e `/assinatura`, subtítulo (padrão do código) | `src/modules/comercial/configuracao.ts:123` | 7 dias grátis, sem cartão. Depois, escolha como quer continuar. |
| `/planos` e `/assinatura`, subtítulo (gravado no banco) | `prisma/migrations/20261108090200_ciclo16_fase1_comercial/migration.sql:124` | o mesmo texto, na versão 1 da configuração comercial |
| Manual dentro do app | `src/app/(root)/ajuda/manual/page.tsx:361` | Toda loja começa com 7 dias grátis, sem cartão. |
| Manual, origem (também base do Kubo e da Equipe IA) | `docs/MANUAL-DO-USUARIO.md:164` | o mesmo |
| Perguntas frequentes (base do Kubo e da Equipe IA) | `docs/ajuda/perguntas-frequentes.md:156` | Toda loja começa com 7 dias grátis, sem cartão. |
| Termos de uso | `docs/juridico/termos.md:22` | Toda loja nova tem um período de teste grátis, sem cartão. |

**Como o teste funcionava.**

- **Cadastro:** não pede cartão. `criarAssinaturaDaConta` (`conta/situacao.ts`) cria a `Subscription` em `TRIALING`, com o fim do teste em agora mais `diasTeste` da configuração comercial (7). A indicação pode somar `diasTesteExtra`.
- **Provedor:** Mercado Pago, assinatura recorrente (Preapproval). Em `/assinatura`, `POST /api/mercadopago/subscribe` chama `MercadoPagoService.createPreapproval` (`POST /preapproval`, `status: "pending"`, `auto_recurring`) e manda a pessoa para o `init_point`. O cartão é digitado no Mercado Pago; o Skubo guarda só `mpPreapprovalId` e o e-mail do pagador.
- **Primeira cobrança:** quem assina durante o teste ganha `start_date` igual ao fim do teste, e o Mercado Pago cobra nesse dia. Quem assina depois é cobrado na hora. O valor é o da primeira cobrança do plano (`precoDoPlano`, com o desconto do primeiro mês ou o cupom).
- **Dia 8 sem cartão:** `calcularSituacao` dá `VENCIDA`. Com o Mercado Pago configurado, a conta para: as rotas respondem 402 `ASSINATURA_INATIVA` e o layout manda para `/assinatura`. Os dados ficam. Os e-mails "teste acabando" (2 dias antes), "teste terminou" (no dia seguinte) e os de volta (3 e 14 dias depois) saem pelo ciclo de vida.
- **Furo:** ao autorizar durante o teste, o aviso do Mercado Pago marcava a assinatura `ACTIVE` com o período pago indo até o fim do teste mais um mês. Quem cancelava antes da primeira cobrança ficava `CANCELADA`, mas liberada até essa data, e o e-mail de cancelamento confirmava. Quem tinha a primeira cobrança recusada ficava `INADIMPLENTE` com a tolerância contada do fim desse mês. Nos dois casos, um mês sem pagar.
- **Equipe IA:** tem teste próprio (`OFERTA_PADRAO.teste`: 7 dias, 60 créditos) com os sete agentes. Depois dele ficam Kubo e Nina.

**Textos que falavam só de estoque ou tratavam a Equipe IA como lista de espera.** O levantamento da seção "Oferta" acima continua valendo; a maior parte já troca com `EQUIPE_IA_DEGUSTACAO_GERAL`. O que faltava:

| Onde | Texto |
|---|---|
| `src/modules/equipeIa/acesso.ts:30` (tela vazia de `/equipe-ia`) | A Equipe IA está em teste com lojas convidadas. Sua loja entra na lista em breve. |
| `src/components/equipeIa/PaginaDoAgente.tsx:115` | Chega em breve. |
| `src/modules/comercial/comunicacao.ts` | três frentes; faltava a de anúncios e campanhas |
| `src/app/(root)/indique/page.tsx:97` (texto para compartilhar) | Uso o Skubo pra controlar estoque, Full e lucro do Mercado Livre. |
| vitrine e página do Caio | "na hora", promessa de tempo |

O mesmo levantamento foi feito em paralelo por outra sessão (commit `83a6973`), com o mesmo resultado. Dele ficam aqui a leitura da documentação do Mercado Pago e um dado de produção: em 21/12/2026 o Mercado Pago não estava configurado em produção, então ninguém era cobrado nem bloqueado.

**O que a documentação do Mercado Pago diz** (lida em 21/12/2026, referência de `POST /preapproval` e de `PUT /preapproval/{id}`):

- `auto_recurring.start_date` aceita data futura de até 2 anos. Depois que a assinatura é autorizada, essa data não pode mais ser mudada: o `PUT` só aplica `start_date` em assinatura `pending`.
- `pending` é assinatura sem meio de pagamento; `authorized`, com meio de pagamento válido; `cancelled` é irreversível.
- Em assinatura sem plano, o e-mail informado no pagamento precisa ser o mesmo de `payer_email`, senão o pagamento é recusado.
- Ao receber o cartão, o Mercado Pago valida o cartão; conforme o cartão, com uma cobrança de valor mínimo que é devolvida. Este ponto veio de um resumo da página, não do texto literal: confirmar no sandbox.
- Assinaturas não têm credencial de teste própria: o teste usa as credenciais de produção de uma conta vendedora de teste, e uma conta compradora de teste do mesmo país.

### Etapa 2: teste com cartão

**Como liga.** Uma variável nova, `TESTE_COM_CARTAO`, desligada por padrão. Quem liga é o Lucas. Login e cadastro são estáticos e leem a variável no build, então ligar pede um deploy novo depois de gravá-la.

| Estado | Cadastro | Teste | Textos |
|---|---|---|---|
| Desligada (padrão) | como hoje, sem cartão | como hoje | "*7* dias grátis." em todo lugar; nenhum texto diz "sem cartão" |
| Ligada | a conta nasce pedindo cartão | só começa a usar depois de informar o cartão | cadastro e `/planos` dizem que o cartão é pedido, quando e de quanto é a primeira cobrança e como cancelar |

**Desenho.** Mesmo provedor e mesma chamada de hoje (Mercado Pago, Preapproval). Nada de cartão no banco do Skubo e nenhum preço novo.

1. **Cadastro.** Com a variável ligada, a assinatura nasce em `TRIALING` com `testeComCartao = true`. O fim do teste é o de sempre: cadastro mais `diasTeste` da configuração, mais o bônus da indicação.
2. **Cartão na entrada.** Enquanto o cartão não chega, a situação da conta é `TESTE` com `cartaoPendente`, e `podeUsar` é falso quando o Mercado Pago está configurado. O layout já manda quem não pode usar para `/assinatura`, que mostra o passo do cartão: "Falta o cartão para começar o teste", com a data do fim do teste e o valor da primeira cobrança no mensal e no anual, lidos de `/api/planos`. Sem o Mercado Pago configurado, o cartão não trava o app.
3. **Informar o cartão.** O botão "Informar o cartão" usa a rota de sempre (`POST /api/mercadopago/subscribe`): Preapproval com `start_date` igual ao fim do teste e o valor da primeira cobrança. O cartão é digitado no Mercado Pago. O Skubo grava o id da assinatura e, agora, o valor da primeira cobrança (`primeiraCobrancaCentavos`, com o cupom já aplicado).
4. **Cartão autorizado.** O aviso do Mercado Pago marca `ACTIVE` com o período começando **e terminando** no fim do teste, porque nada foi pago ainda. A situação ganha `primeiraCobrancaEm`. Em `/assinatura`: "Cartão confirmado. O teste grátis vai até *data*, e a primeira cobrança, de *valor*, é nesse dia..." com o botão "Cancelar antes da cobrança".
5. **Aviso antes da cobrança.** Dois dias antes, o e-mail "Primeira cobrança chegando" (`primeira-cobranca`, editável no admin como os outros) e uma notificação no app com data, valor e como cancelar. Sai pelo cron `ciclo-de-vida`, que já manda o "teste acabando" e é idempotente por conta e data. Só sai com a variável ligada.
6. **Primeira cobrança.** No fim do teste o Mercado Pago cobra. Aprovada, segue o caminho de hoje (`aoAprovar`: período pago a partir da aprovação, recibo). Recusada, a conta fica `INADIMPLENTE` com a tolerância de 5 dias contada do fim do teste, o e-mail "pagamento falhou" sai e o Mercado Pago tenta de novo.
7. **Cancelar antes.** Em `/assinatura`, um botão e a confirmação: cancela no Mercado Pago, a conta usa até o fim do teste e nada é cobrado. O aviso de cancelamento do Mercado Pago segue a mesma regra.
8. **Transição.** Quem já estava em teste no dia do deploy tem `testeComCartao = false` (o padrão da coluna): termina o teste como começou e só informa o cartão se assinar. Se a variável for desligada depois, ninguém fica esperando cartão. Ninguém é cobrado sem ter autorizado um cartão no Mercado Pago.

**Decisões.**

1. **O furo do mês grátis foi fechado também com a variável desligada.** Autorizar o cartão no teste dava um período pago de um mês depois do fim do teste. Cancelar antes da primeira cobrança, ou ter a primeira cobrança recusada, deixava a loja usar esse mês sem pagar. É perda de receita, não fluxo desenhado. Agora o período só existe depois do pagamento, nos dois estados da variável. As assinaturas que já estão nesse estado em produção são corrigidas na hora do cancelamento (a rota e o aviso do Mercado Pago cortam no fim do teste); a tolerância de quem já foi autorizado antes do deploy continua contando do fim do mês, como antes.
2. **O relógio do teste começa no cadastro**, como hoje, e não quando o cartão chega. O passo do cartão vem logo depois do cadastro e mostra a data exata.
3. **O aviso usa o cron `ciclo-de-vida`.** O pedido falava em cron diário. O `ciclo-de-vida` roda a cada hora, mas cada aviso sai uma vez só por conta e por data de cobrança, e é ele que já manda e-mail e notificação juntos (o "teste acabando" de hoje). Um cron diário separado repetiria esse trabalho.
4. **"Em um passo" é um botão mais a confirmação**, como todo cancelamento do app. Não há pesquisa, oferta para ficar nem contato com o suporte no meio.
5. **O texto do banco.** A versão vigente da configuração comercial dizia "7 dias grátis, sem cartão" no subtítulo de `/planos` e `/assinatura`. A configuração nunca é editada, então uma migração cria a versão seguinte com os mesmos preços e regras e o texto sem a frase, só se a versão vigente tiver "sem cartão". O admin passa a recusar textos da oferta que digam que o teste dispensa cartão.
6. **Manual, perguntas frequentes e termos são texto fixo** e também servem de base para o Kubo e a Equipe IA. A frase nova vale nos dois estados da variável: "Se o cadastro pedir um cartão, a primeira cobrança só acontece no fim do teste...". As perguntas frequentes ganharam "Posso cancelar antes da primeira cobrança?".
7. **Termos de uso.** A cláusula do teste mudou e a versão do documento foi para 2026-12-21. O aceite guardado não é comparado com essa versão, então ninguém é obrigado a aceitar de novo. O documento continua marcado como rascunho para revisão de advogado.
8. **E-mail de renovação anual** passou a exigir uma cobrança já feita. Sem isso, num teste longo (indicação soma dias), a primeira cobrança do anual sairia como "renovação".
9. **Nenhum texto diz "nada é cobrado hoje".** Ao receber o cartão, o Mercado Pago pode validá-lo com um valor pequeno e devolvê-lo em seguida (dito num resumo da documentação, sem confirmação no texto literal). Os textos dizem só o que é certo: a primeira cobrança acontece no fim do teste, e quem cancela antes não paga nada.
10. **Depois de autorizado, ninguém mexe na data da primeira cobrança.** O Mercado Pago não deixa mudar `start_date` de assinatura autorizada. Quem autorizou o cartão está `ACTIVE`, e o crédito de indicação na hora, o bônus de dias do cadastro e a ação "estender teste" do admin só mexem em `TRIALING`. Antes do cartão, estender o teste muda a data que vai para o Mercado Pago, como deve.
11. **Código de indicação depois do cadastro.** A regra é "antes do primeiro pagamento", mas o código bloqueava qualquer assinatura `ACTIVE`. Com o cartão confirmado no teste a conta fica `ACTIVE` sem ter pago, e o cartão de informar o código sumia de `/indique` minutos depois do cadastro. Agora bloqueia só quem já pagou. O e2e `08-crescimento` pegou o caso com a variável ligada.
12. **E2E com o Mercado Pago falso.** O e2e usa o provedor falso do repositório (`MP_PROVEDOR_FALSO=1`), que segue o mesmo caminho do aviso real. O cartão de teste do Mercado Pago exige credenciais de teste e o checkout deles na rede, fora do alcance do e2e. Os passos para a prova no modo de teste estão em "O que fica com o Lucas".

**Antes e depois dos textos.** Valores em itálico vêm da configuração comercial.

| Tela | Antes | Depois, variável desligada | Depois, variável ligada |
|---|---|---|---|
| Login, sob o formulário | *7* dias grátis, sem cartão. | *7* dias grátis. | *7* dias grátis. |
| Cadastro, sob o título | *7* dias grátis, sem cartão. Comece a controlar seu estoque em minutos. | *7* dias grátis. Comece a controlar seu estoque em minutos. | igual à desligada |
| Cadastro, sob "Criar conta" | não havia | não aparece | Depois do cadastro, pedimos um cartão no Mercado Pago. A primeira cobrança, de *R$ 19,70* no plano mensal, só acontece *7* dias depois, e dá para cancelar antes em Assinatura, sem pagar nada. |
| `/planos`, descrição da página | ... Teste grátis, sem cartão. | ... *7* dias grátis. | igual à desligada |
| `/planos`, abaixo dos planos | não havia | não aparece | o mesmo aviso do cadastro |
| `/planos` e `/assinatura`, subtítulo (configuração) | 7 dias grátis, sem cartão. Depois, escolha como quer continuar. | 7 dias grátis. Depois, escolha como quer continuar. | igual |
| `/assinatura`, conta esperando o cartão | não havia | não acontece | Falta o cartão para começar o teste. Escolha o plano e informe o cartão no Mercado Pago. O teste grátis vai até *data*, e a primeira cobrança só acontece nesse dia: *R$ 19,70* no mensal ou *R$ 389,70* no anual. Se não quiser continuar, cancele antes aqui em Assinatura, em um passo, e nada é cobrado. O Skubo não guarda os dados do cartão. Botões: "Informar o cartão". |
| `/assinatura`, cartão confirmado no teste | Assinatura ativa · renova em *data um mês depois do fim do teste* | Cartão confirmado. O teste grátis vai até *data*, e a primeira cobrança, de *valor*, é nesse dia, no cartão que você informou. Se não quiser continuar, cancele antes e nada é cobrado. Botão "Cancelar antes da cobrança". | igual |
| Confirmação do cancelamento antes da cobrança | Cancelar sua assinatura? Você continua usando até o fim do período já pago. | Cancelar antes da primeira cobrança? Nada será cobrado. Você usa o Skubo até *data*, quando o teste termina. | igual |
| E-mail e notificação, 2 dias antes da primeira cobrança | não havia | não sai | Sua primeira cobrança do Skubo é em *data*. ... *valor*, no cartão que você informou no Mercado Pago. Para continuar, não precisa fazer nada. Se não quiser continuar, cancele antes dessa data em Assinatura e nada é cobrado. |
| Manual (app e `MANUAL-DO-USUARIO.md`) | Toda loja começa com 7 dias grátis, sem cartão. | Toda loja começa com 7 dias grátis. Se o cadastro pedir um cartão, a primeira cobrança só acontece no fim do teste, e dá para cancelar antes, em Assinatura, sem pagar nada. | igual |
| Perguntas frequentes | Toda loja começa com 7 dias grátis, sem cartão. | a frase do manual, mais a pergunta "Posso cancelar antes da primeira cobrança?" | igual |
| Termos de uso, cláusula 3 | Toda loja nova tem um período de teste grátis, sem cartão. | Toda loja nova tem um período de teste grátis. Quando o cadastro pede um cartão, a primeira cobrança acontece no fim do teste, na data e no valor mostrados antes de você confirmar, e você pode cancelar antes, em Assinatura, sem pagar nada. | igual |
| Admin do Kubo, suporte | o Kubo usa as 40 perguntas de ... (já eram 70) | o Kubo usa as perguntas de ... | igual |

**Testes novos.** `cobranca/__tests__/testeComCartao.test.ts` (variável, início, transição, período ao autorizar, primeira cobrança pendente, janela do aviso, cancelamento), casos novos em `conta/__tests__/situacao.test.ts` (cartão pendente, transição, sem Mercado Pago, cartão confirmado, cobrança recusada, cancelada antes), `api/mercadopago/cancel/__tests__/route.test.ts` (novo), casos em `subscribe` e `webhook`, `email/__tests__/cicloDeVida.test.ts` (aviso com e sem valor gravado, variável desligada, renovação anual), `comercial/__tests__/textoDoTeste.test.ts` (frases, valores da configuração, admin recusando a frase, varredura de `src`, manual, perguntas frequentes e termos), `comercial/__tests__/migracaoSemCartao.banco.test.ts` (o SQL da migração num Postgres de verdade, dentro de uma transação desfeita) e o e2e `18-teste-com-cartao`.

### Etapa 3: oferta nova no site e no app

A maior parte já estava pronta na seção "Oferta" acima, atrás de `EQUIPE_IA_DEGUSTACAO_GERAL`: a frase da decisão B, o preço lido da configuração, "*Kubo e Nina* incluídos, com *30* créditos por mês" nos cartões do plano, os planos da Equipe IA como passo seguinte, o passo do Kubo e da Nina no tour de boas-vindas e o aviso de crédito acabando com o caminho para Planos. Com a variável desligada, os textos de Kubo e Nina não aparecem para quem não tem a Equipe IA. Esta etapa completou o que faltava.

**Antes e depois.** "Depois" é com a oferta ligada; onde não há coluna própria, o texto vale nos dois estados.

| Tela | Antes | Depois | Sem a oferta |
|---|---|---|---|
| Painel da entrada, provas | três: o que vai faltar, quanto sobra, *Kubo e Nina* | quatro, em duas colunas a partir de 1280: mais "Anúncios e campanhas do Mercado Ads com o lucro na conta" | igual a antes |
| `/planos`, blocos | três, em três colunas | quatro, em duas colunas. O novo: "Anúncios com o lucro na conta": A tela Anúncios mostra quanto cada anúncio pago do Mercado Ads gastou e quanto devolveu de lucro, atualizado todo dia. O Skubo só lê e recomenda: as mudanças você faz no Mercado Livre. | não aparece |
| Descrição do site | Veja o que vai faltar, quanto sobra em cada venda e conte com uma equipe de IA que espera a sua aprovação. | Veja o que vai faltar, quanto sobra em cada venda e o lucro dos seus anúncios, e conte com uma equipe de IA que espera a sua aprovação. | igual a antes |
| Manual, Mercado Ads (app e `MANUAL-DO-USUARIO.md`) | ... e o ROAS de equilíbrio (o mínimo para não ter prejuízo). | ... e o ROAS de equilíbrio (o mínimo para não ter prejuízo), atualizados todo dia. | |
| `/equipe-ia` sem acesso | A Equipe IA está em teste com lojas convidadas. Sua loja entra na lista em breve. | A Equipe IA ainda não está liberada para a sua loja. O resto do Skubo segue funcionando normalmente. | |
| Página do agente fora do ar | Chega em breve. | Ainda não está disponível para a sua loja. | |
| Vitrine, primeiro passo | O aviso do Mercado Livre chega ao Skubo na hora, de dia ou de madrugada. | O Mercado Livre avisa o Skubo de cada pergunta nova, de dia ou de madrugada. | |
| Página pública do Caio | ... Quando o Mercado Livre avisa uma reclamação nova, monta o dossiê na hora. | ... Quando o Mercado Livre avisa uma reclamação nova, ela entra na fila do Caio. | |

**Decisões.**

1. **Anúncios "atualizado todo dia".** O gasto do Mercado Ads entra por dia (`clienteAds.lerGastosDoDia`), pela ingestão do Financeiro que o cron diário `financeiro-diario` dispara. Nenhum texto das telas de entrada, planos, anúncios ou manual dizia "em tempo real". A frente nova e o manual dizem "atualizado todo dia".
2. **A frente dos anúncios não fala da IA.** Quem mexe em campanha é a pessoa: o Skubo lê e recomenda, e o Téo só sugere. O resumo cabe nos 64 caracteres da regra das provas.
3. **Quatro blocos em duas colunas.** A página de planos tem 1024 de largura: quatro colunas deixavam cada bloco estreito, e duas fecham uma grade 2 × 2. O painel da entrada já põe as provas em duas colunas a partir de 1280.
4. **"Na hora" saiu** da vitrine e da página do Caio, as duas frases que a seção anterior deixou para o Lucas: elas prometiam prazo. Ficaram no padrão da Nina ("entra na fila").
5. **A tela sem acesso à Equipe IA** não promete lista nem prazo. Ela só diz que a equipe não está liberada, o que vale com a variável desligada.

**O que a comunicação não promete.** As frentes, a descrição e o tour passam pelo mesmo teste da seção anterior (`comunicacao.test.ts`): nada de resultado em vendas ou lucro, de prazo, de IA mudando preço ou campanha sem a pessoa, de parceria oficial, de outro marketplace, nem dos sete agentes dentro da assinatura. A vitrine fala em sete agentes ao apresentar a Equipe IA e, logo abaixo, diz que Kubo e Nina vêm na assinatura e os outros cinco nos planos.

**Listado e não mexido.**

- **Texto de indicação** (`indique/page.tsx`): "Uso o Skubo pra controlar estoque, Full e lucro do Mercado Livre." Ele vai para quem ainda não tem conta. Com a oferta desligada, essa pessoa não recebe a Equipe IA, então o texto não pode prometê-la. Dá para fazer o texto seguir `equipeNaOfertaPublica()` quando a variável for ligada.
- **E-mails de ciclo de vida**: continuam como na seção anterior (texto no banco, editado no admin). O e-mail novo "Primeira cobrança chegando" entra sozinho no banco pela lista padrão.
- **Instruções para o modelo**: sem mudança, pelo mesmo motivo da seção anterior.

### Prova das Etapas 2 e 3

Tudo rodou no worktree `estoque-api-1-oferta`, com um Postgres 16 próprio (porta 5437, bancos `skubo_cartao` e `skubo_cartao_teste`) e servidor na porta 3211, sem cruzar com as outras sessões. Nada rodou contra a produção e nenhuma variável de produção foi criada ou mudada.

| O quê | Resultado |
|---|---|
| `npx tsc --noEmit` | sem erro |
| `npm run lint` | sem aviso |
| `npm test`, com `TESTE_BANCO_URL` | 330 arquivos e 2.214 testes, todos passando |
| e2e completo, build e servidor com `TESTE_COM_CARTAO` e `EQUIPE_IA_DEGUSTACAO_GERAL` ligadas | 162 passaram, 0 falharam, 66 pulados de propósito |
| e2e completo, build e servidor com as duas desligadas, sobre o código final | 148 passaram, 0 falharam, 80 pulados de propósito (testes de um tamanho só e os blocos das variáveis ligadas) |
| Contraste e layout medidos no navegador, nas três telas e nos dois temas | painel da entrada com as quatro provas sem sobreposição em 1440 × 900 e 1366 × 680; `/planos` com quatro blocos em 2 colunas (1 no celular); contraste mínimo dos textos novos de 4,76 a 15,92; nenhuma tela rola para o lado |
| Capturas | login, cadastro, `/planos`, passo do cartão, cartão confirmado e confirmação do cancelamento, em 1440 × 900, 1366 × 680 e 390 × 844, claro e escuro, com as duas variáveis ligadas. Ficam fora do git |

**O que a prova pegou e foi corrigido:**

- O `08-crescimento` com a variável ligada: o cartão de informar o código de indicação sumia depois do cartão confirmado (decisão 11 da Etapa 2). O spec passou a informar o cartão no Mercado Pago falso quando a variável está ligada.
- O passo do cartão no tema claro tinha um parágrafo com contraste de 4,45. Foi para o texto secundário mais forte (9,68 no claro, 11,66 no escuro).
- "Nada é cobrado hoje" saiu dos textos (decisão 9 da Etapa 2).
- Dois defeitos de teste: o spec novo consultava a assinatura antes de o login terminar, e no celular o aviso do cartão fica no segundo passo do cadastro.
- `07-assistente-ia` precisa de `IA_CONTAS_LIBERADAS=e2e@skubo.test`, como o CLAUDE.md diz. Sem ela, quatro testes falham por ambiente.

**O que não foi provado:**

- O Mercado Pago de verdade. O e2e usa o provedor falso do repositório. Ver abaixo os passos para o modo de teste.
- O e-mail "Primeira cobrança chegando" e a notificação foram conferidos por teste unitário do ciclo de vida, não por um e2e que espere dois dias.
- A primeira cobrança recusada foi conferida por teste unitário da situação da conta e da linha de cobrança, não por e2e.

### O que fica com o Lucas

1. **Ligar o teste com cartão.** O Mercado Pago precisa estar configurado em produção (`MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET`). Pelo levantamento da outra sessão (não conferido aqui), em 21/12/2026 ele não estava; sem ele o cartão não trava ninguém. Depois, gravar `TESTE_COM_CARTAO=1` e publicar de novo: login e cadastro leem a variável no build.
2. **Prova no modo de teste do Mercado Pago, antes de ligar.** Assinatura não tem credencial de teste própria: usar as credenciais de produção de uma conta vendedora de teste e criar a conta do Skubo com o e-mail de uma conta compradora de teste, porque o e-mail do pagamento precisa ser o mesmo de `payer_email`. Cartões de teste: Mastercard 5480 8328 0103 3311 ou Visa 4235 6477 2802 5682, CVV 123, validade 11/30, titular APRO (aprova), OTHE (recusa) ou FUND (recusa por saldo). Conferir três coisas: se o Mercado Pago lança e devolve uma validação no cartão (se lançar, os textos podem dizer isso), se a cobrança cai na data do fim do teste, e se cancelar antes evita a cobrança.
3. **A migração da configuração comercial** roda sozinha no deploy e cria a versão seguinte sem "sem cartão", com os mesmos preços. Ela aparece em Admin › Preços com a observação da migração.
4. **Termos de uso**: a cláusula do teste mudou (versão 2026-12-21). O documento continua marcado como rascunho para o advogado.
5. **O texto de indicação** e os **e-mails do banco**, como em "Listado e não mexido".
6. **Duas sessões no mesmo ramo.** Em 21/12/2026 outra sessão também recebeu este pedido e gravou uma segunda Etapa 1 (`83a6973`). As duas foram juntadas aqui, e a outra sessão parou de mexer no worktree até o Lucas decidir.

## Mercado Pago de verdade, em modo de teste

Em 22/12/2026, com as credenciais de uma conta vendedora de teste que o Lucas criou. As credenciais ficam em `.env.sandbox`, na raiz do worktree, fora do git. Nenhuma variável de produção foi criada ou mudada.

### O que a API real respondeu

Chamadas diretas a `POST /preapproval` com o token de teste, variando um campo por vez:

| Pedido | Resposta |
|---|---|
| igual ao que o app manda, com `back_url` em https e pagador de uma conta de teste | 201, `pending`, com `init_point` em `mercadopago.com.br/subscriptions/checkout` |
| `back_url` com `http://localhost` | 400, "Invalid value for back_url, must be a valid URL" |
| `back_url` do túnel público (https) | 201 |
| sem `payer_email`, ou vazio | 400, "payer_email is required" |
| pagador com e-mail que não é de conta de teste | 400, "Both payer and collector must be real or test users" |
| pagador com e-mail `@testuser.com` que não existe | 400, "User bad request" |
| pagador igual ao vendedor | 400, "Payer and collector cannot be the same user" |

Outros fatos medidos:

- Com `start_date` no futuro, o Mercado Pago preenche sozinho `free_trial` (7 dias) e `next_payment_date` igual ao início. A data futura é o teste grátis do lado deles.
- O e-mail de uma conta de teste é `test_user_<número do usuário>@testuser.com`, onde o número é o que vem depois de `TESTUSER` no nome do usuário.
- Cinco pedidos seguidos em poucos segundos devolvem 429 (`local_rate_limited`).
- A página de pagamento abre em `mercadopago.com.br` e pede o login do comprador. Num navegador sem login ela mostra só uma página de erro.

### O que mudou no código

1. **Endereço de volta.** `POST /api/mercadopago/subscribe` usava o endereço do pedido. Passou a usar o endereço público do app (`linkAbsoluto`, o mesmo das outras cobranças), porque o Mercado Pago recusa `localhost`. Em produção nada muda: o endereço público já é `https://www.skuboapp.com`.
2. **E-mail de quem paga.** A assinatura mandava sempre o e-mail da conta do Skubo. A tela de assinatura ganhou o campo "E-mail da sua conta do Mercado Pago", opcional, que abre por um link e vai gravado em `mpPayerEmail`. Em branco, vale o e-mail do Skubo, como antes.
3. **Recusa do pagador com mensagem.** Quando o Mercado Pago recusa o pagador, a rota responde 400 com o código `EMAIL_PAGADOR` e a frase "O Mercado Pago não aceitou este e-mail como pagador. Informe o e-mail da sua conta do Mercado Pago e tente de novo.", e a tela abre o campo sozinha. Antes era "Erro ao criar assinatura", 500. Outros erros do Mercado Pago continuam 500 (`MercadoPagoRespostaError`, `pagadorRecusado`).
4. **Conferência na volta do checkout.** O Skubo só sabia que o cartão tinha sido autorizado pelo aviso do Mercado Pago. Se o aviso atrasasse, a pessoa voltava e via "Falta o cartão". `GET /api/mercadopago/status` passou a conferir a assinatura no Mercado Pago quando ela existe e ainda não foi confirmada (`cobranca/conferirAssinatura.ts`), e aplica pelo mesmo caminho do aviso. Só confere quem está em teste ou cancelado; quem está ativo ou com pagamento recusado não é tocado.

### Como subir o sandbox na máquina

```
set -a; source .env.sandbox; set +a
ngrok http 3220
NEXT_PUBLIC_APP_URL=https://<endereço do túnel> NEXTAUTH_URL=https://<endereço do túnel> npx next dev -p 3220
```

- O banco é um Postgres local descartável (`skubo_sandbox`). `.env.sandbox` tem `MP_ACCESS_TOKEN`, `TESTE_COM_CARTAO=1` e o resto do que o app pede para subir.
- O app precisa ser aberto pelo endereço do túnel, não por `localhost`: é para esse endereço que o Mercado Pago devolve a pessoa, e a sessão é por endereço.
- O túnel gratuito muda de endereço a cada vez que sobe. O aviso (webhook) cadastrado no painel precisa acompanhar.
- A conta do Skubo pode ter qualquer e-mail. No passo do cartão, informar o e-mail da conta compradora de teste.

### Prova

| O quê | Resultado |
|---|---|
| `npx tsc --noEmit` e `npm run lint` | limpos |
| `npm test`, com `TESTE_BANCO_URL` | 331 arquivos. 2.224 testes passaram e 1 falhou: `resumoDiario.banco.test.ts` monta dados de até 40 minutos atrás e pede o resumo de hoje, então falha nos primeiros 40 minutos do dia (rodou às 00:06 e de novo às 00:25). O defeito já existia e não toca no pagamento |
| e2e completo com o provedor falso, as duas variáveis ligadas | 162 passaram, 0 falharam, 66 pulados de propósito |
| e2e completo com o provedor falso, as duas desligadas | 148 passaram, 0 falharam, 80 pulados de propósito |
| Percurso real no sandbox, em navegador sem tela | cadastro, passo do cartão, recusa do e-mail com a mensagem nova e o campo aberto, assinatura criada no Mercado Pago com o e-mail de uma conta de teste e redirecionamento para a página de pagamento |
| Pagamento real com cartão de teste | pendente: falta uma conta compradora de teste. A conta recebida é a vendedora, dona das credenciais, e o Mercado Pago não deixa a mesma conta pagar a si mesma. O reteste abaixo provou a autorização pela API |

**Testes novos:** `cobranca/__tests__/conferirAssinatura.test.ts` e casos em `api/mercadopago/subscribe/__tests__/route.test.ts` (endereço de volta, e-mail do pagador, recusa com mensagem, outros erros).

### Reteste de 22/12/2026

Tudo de novo, de manhã, com o que dava para provar sem a conta compradora.

**O que o Mercado Pago real respondeu a mais:**

| Pedido | Resposta |
|---|---|
| criar a conta compradora de teste pela API (`POST /users/test`) com o token da vendedora de teste | 403, "the caller.id must be a productive user". Só a conta real cria contas de teste |
| token de cartão com a chave pública e `POST /preapproval` com `card_token_id` e `status: authorized`, cartão Mastercard de teste do painel (final 3311) | 201, `authorized`, com `free_trial` de 7 dias e `next_payment_date` no fim do teste |
| o mesmo, com o Mastercard genérico da documentação | 400, "Unsupported_credit_card_for_recurring_payment" |
| autorizar pela API a assinatura pendente que o app criou (`PUT /preapproval/{id}` com `card_token_id`) | 400, "You cannot authorize a preapproval, only the payer can" |
| cancelar uma assinatura pendente (`PUT /preapproval/{id}` com `status: cancelled`) | 200, `cancelled` |
| muitas chamadas em poucos segundos | 429 |
| assinatura autorizada sem `start_date` (teste já vencido) | `free_trial` vazio, cobrança na hora e `next_payment_date` um mês depois. O pagamento apareceu em menos de um minuto, `approved`, com a referência da conta em `external_reference` |
| autorizar com o titular de teste de saldo insuficiente (`FUND`) | 400, "CC_VAL_433 Credit card validation has failed". A recusa acontece na autorização, não na primeira cobrança |

**O que o reteste achou e o que mudou:**

| Problema | Como apareceu | Antes | Depois |
|---|---|---|---|
| Teste liberado sem cartão | conta no passo do cartão começa o checkout e chama `POST /api/mercadopago/cancel` | 200. A conta virava cancelada com acesso até o fim do teste e as rotas da loja respondiam 200, sem cartão nenhum | 404, "Nenhuma assinatura ativa encontrada". A conta continua no passo do cartão e as rotas da loja respondem 402 |
| Checkout abandonado cancelava a conta | aviso de `cancelled` para o Preapproval de uma conta ainda em teste | conta cancelada, evento de cancelamento e e-mail de "cancelou" para quem nunca assinou | o Preapproval é esquecido (`CHECKOUT_DESCARTADO`) e a conta segue em teste, como estava |
| Assinatura autorizada ignorada em silêncio | quem começa o checkout duas vezes e paga o primeiro link: a conta guarda só o último | o aviso respondia `SEM_ASSINATURA`, sem alerta. O cartão seria cobrado e a conta ficaria travada | recomeçar o checkout cancela no Mercado Pago o pendente anterior, depois de gravar o novo, e antes disso confere se o anterior já não foi autorizado. Se ainda assim chegar uma autorizada que a conta não guarda, vira o alerta `ASSINATURA_SEM_VINCULO` em Admin, Receita |
| Limite de chamadas do Mercado Pago | 429 ao criar a assinatura | 500, "Erro ao criar assinatura" | 503 `MP_OCUPADO`, "O Mercado Pago não respondeu agora. Espere alguns segundos e tente de novo." |
| Teste que falhava perto da meia-noite | `resumoDiario.banco.test.ts` | montava dados de "40 minutos atrás" sobre a hora real | fixa o meio-dia de São Paulo do dia. Reproduzido antes da correção fixando 00:25 |

A regra por trás das duas primeiras linhas: assinatura que nunca foi autorizada não é cancelada, só o checkout é descartado. `fimDoAcessoAoCancelar` deixou de responder "fim do teste" para conta em teste, porque nenhum caminho cancela mais uma conta em teste.

**Prova do reteste, contra o Mercado Pago de teste:**

| O quê | Resultado |
|---|---|
| Percurso pelo túnel, em navegador sem tela | cadastro, passo do cartão, recusa do e-mail com o campo aberto, ida ao checkout do Mercado Pago, volta sem pagar continua no passo do cartão |
| Recomeçar o checkout | a conta passa a guardar o novo; no Mercado Pago o anterior fica `cancelled` e o novo `pending` |
| Volta do checkout com a assinatura autorizada | a tela de assinatura confere no Mercado Pago e mostra "Cartão confirmado", com a primeira cobrança no fim do teste. Conta ativa, rotas da loja 200, próxima cobrança igual à do Mercado Pago |
| Cancelar pela tela, antes da cobrança | 200, "Cancelado antes da cobrança. Nada será cobrado.", acesso até o fim do teste e `cancelled` no Mercado Pago |
| Aviso de autorizada | `ATIVA`, com a primeira cobrança no fim do teste |
| Cliente cancela dentro do Mercado Pago | aviso de cancelada: `CANCELADA`, com acesso até o fim do teste. Repetido: `JA_CANCELADA` |
| Autorizada que a conta não guarda | `ASSINATURA_SEM_VINCULO`, um alerta só, conta sem mudança |
| Cancelar no passo do cartão | 404, conta continua travada, rota da loja 402 |
| Primeira cobrança de verdade, assinando depois do teste | o Mercado Pago cobrou R$ 19,70 no cartão de teste. Aviso de pagamento: `APROVADO`, ciclo 1, período de um mês, pagamento gravado na linha `skubo`, 3 lançamentos no livro (receita, tarifa e imposto) e recibo na fila de e-mail. No Mercado Pago o valor da assinatura passou de 19,70 para 37,90, com a próxima cobrança um mês depois. Aviso repetido: `REPETIDO`, sem contar duas vezes |
| Cancelar depois de pago | aviso de cancelada: `CANCELADA`, com acesso até o fim do período pago |
| Checkout pendente cancelado no Mercado Pago | aviso: `CHECKOUT_DESCARTADO`, conta segue como estava |
| Cobrança recusada | não deu para produzir: o cartão de teste de saldo insuficiente é recusado já na autorização. Segue coberta só pelos testes com o provedor falso |

Nas linhas de assinatura autorizada, a autorização foi feita pela API com o cartão de teste, numa assinatura igual à que o app criou (mesma referência, valor e data), e a conta do banco local foi apontada para ela. O Mercado Pago não deixa autorizar pela API a assinatura que o app criou: só o pagador faz isso, na página de pagamento. Então continua **sem prova** a página de pagamento com o login do comprador, e junto com ela o pagamento com saldo. As assinaturas de teste criadas foram canceladas no fim. O aviso foi entregue à mão ao endereço local, porque o webhook ainda não está cadastrado no painel.

| Checagem | Resultado |
|---|---|
| `npx tsc --noEmit` e `npm run lint` | limpos |
| `npm test`, com `TESTE_BANCO_URL` | 332 arquivos, 2.235 testes, 0 falhas |
| e2e completo com o provedor falso, as duas variáveis ligadas | 162 passaram, 0 falharam, 66 pulados de propósito |
| e2e completo com o provedor falso, as duas desligadas | 148 passaram, 0 falharam, 80 pulados de propósito |

**Testes novos:** `__jornadas__/__tests__/passoDoCartao.jornada.banco.test.ts` (4 casos no banco) e casos em `api/mercadopago/cancel/__tests__/route.test.ts` e `api/mercadopago/subscribe/__tests__/route.test.ts`.

## Ida a produção da oferta (24/12/2026)

Com o sim do Lucas, no mesmo dia do Ciclo 27 e depois dele.

- **Junção:** o ramo `ciclo-24-oferta` (9 commits, de `840f81c` a `160c9ac`) entrou no `master` pelo commit de junção `642e306`, por cima de `e17eb95`. Conflito em dois arquivos: a linha do e2e no `CLAUDE.md` (ficaram as duas frases, `17-oferta-com-equipe` e `19-data-limite`) e `ajuda.banco.test.ts` (a base de ajuda passou a 76 perguntas: 70, mais 5 da data limite, mais 1 da oferta). O esquema do Prisma juntou sozinho.
- **Migrações fora de ordem:** as duas do ramo (`20261221120000_teste_com_cartao` e `20261221120100_oferta_sem_frase_sem_cartao`) têm data anterior à `20261222100000_ciclo27_data_limite`, que já estava aplicada em produção. O `prisma migrate deploy` aplica o que falta sem olhar a ordem. Provado antes do envio com `scripts/migrate-deploy.mjs` num banco local que já tinha as 93 migrações do `master` (aplicou as duas, criou a versão seguinte da configuração comercial sem a frase e com os mesmos preços) e num banco vazio (95 na ordem do nome). A migração do Ciclo 27 não toca `subscriptions` nem `configuracoes_comerciais`.
- **Prova na árvore juntada:** `tsc` e lint limpos; 336 arquivos e 2.333 testes sem falha; build compilado; e2e completo com as duas variáveis desligadas, que é o estado da produção: 173 passaram, 0 falharam, 82 pulados de propósito; com `EQUIPE_IA_DEGUSTACAO_GERAL` e `TESTE_COM_CARTAO` ligadas no build e no servidor: 187 passaram, 0 falharam, 68 pulados de propósito. A primeira rodada dos testes teve uma falha de ambiente: o Postgres descartável, recriado no mesmo dia, estava com o limite padrão de 100 conexões, e o ramo trouxe mais arquivos de teste com banco. Com o limite em 300, tudo passou.
- **Envio:** `git push origin master` sem força, `e17eb95..642e306`.
- **Deploy:** pronto às 07h54, servindo `www.skuboapp.com`. No log do build, `Applying migration` das duas migrações e "All migrations have been successfully applied".
- **Em produção depois do deploy, com as duas variáveis sem valor:** "sem cartão" saiu de `/login`, `/register`, `/planos` e `/termos`, onde aparecia antes; `/login` e `/planos` dizem "7 dias grátis."; a cláusula do teste nos Termos é a da versão 2026-12-21; a vitrine trocou a frase do "na hora"; o resto do texto dessas telas ficou igual. `/api/equipe-ia/incluida` passou de 404 para 401 (existe e pede login). Nenhuma resposta 5xx e nenhum erro novo do lançamento nos minutos seguintes.
- **Variáveis:** nenhuma foi criada ou mudada. `EQUIPE_IA_DEGUSTACAO_GERAL`, `TESTE_COM_CARTAO`, `MP_ACCESS_TOKEN` e `MP_WEBHOOK_SECRET` não existem em produção (conferido só pelo nome). Sem o Mercado Pago configurado nada é cobrado e o passo do cartão não trava ninguém. O que fica com o Lucas segue nas duas listas acima.
- **Falta provar:** a página de checkout do Mercado Pago com login de comprador, como em "Mercado Pago de verdade, em modo de teste", e as telas de dentro do app com a sessão do dono.
- **Achado fora do lançamento:** a chave da Anthropic de produção é recusada pela Anthropic (401, "invalid x-api-key"). Houve 12 recusas em 14/12/2026, na rotina `ia-resumo-semanal`, e uma em 24/12 às 8h, no resumo diário da Equipe IA. Enquanto durar, as chamadas ao modelo com a chave da plataforma falham em produção. Trocar a chave é do Lucas.
