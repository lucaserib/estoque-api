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
