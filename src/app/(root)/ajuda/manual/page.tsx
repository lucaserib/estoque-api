import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";

const SECOES = [
  {
    titulo: "Primeiros passos",
    conteudo: (
      <>
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>
            Conecte o <strong>Mercado Livre</strong> e o <strong>Bling</strong> em{" "}
            <Link href="/integracoes" className="text-primary hover:underline">
              Integrações
            </Link>
            .
          </li>
          <li>
            Logo depois de conectar o Bling, o Skubo já traz produtos, custos e estoque. Se faltar alguma
            permissão no app do Bling, a tela de Integrações mostra qual marcar.
          </li>
          <li>
            Em{" "}
            <Link href="/mercado-livre/produtos" className="text-primary hover:underline">
              Anúncios e vínculos
            </Link>
            , vincule cada anúncio ao produto certo do seu catálogo. Um anúncio sem vínculo não entra no
            cálculo de custo, margem ou reposição.
          </li>
          <li>Preencha o custo dos produtos que ainda não têm. Sem custo não tem margem.</li>
        </ol>
        <p className="mt-3 text-sm text-muted-foreground">
          O passo a passo{" "}
          <Link href="/comecar" className="text-primary hover:underline">
            Configurar minha loja
          </Link>{" "}
          guia por essas etapas na ordem, com uma barra de progresso.
        </p>
      </>
    ),
  },
  {
    titulo: "Configurar com o Kubo",
    conteudo: (
      <div className="space-y-3">
        <p>
          O <strong>Kubo</strong> é o ajudante que deixa a loja pronta, uma pergunta por vez. Ele fica no botão redondo no
          canto de baixo, à esquerda, com o número de pendências. Na primeira vez ele abre sozinho alguns segundos depois de
          você entrar. Para desligar isso, use{" "}
          <Link href="/perfil" className="text-primary hover:underline">
            Perfil
          </Link>{" "}
          → Deixar o Kubo abrir sozinho.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Configurar:</strong> o Kubo pergunta o que falta na ordem do que mais pesa no lucro, começando pelo custo
            dos produtos que mais vendem, depois fornecedor, prazo, impostos e o resto. Responda pelos botões ou escrevendo do
            seu jeito (&quot;uns 18 reais&quot;, &quot;compro da Casa das Embalagens, chega em 10 dias&quot;).
          </li>
          <li>
            <strong>Vou salvar:</strong> antes de gravar, o Kubo mostra um cartão com o valor de hoje e o novo. Nada muda
            sem você tocar em <strong>Confirmar</strong>. Se já existia um valor, ele pergunta se é para manter ou trocar.
          </li>
          <li>
            <strong>Corrigir e desfazer:</strong> <strong>Corrigir</strong> abre um formulário com o que ele entendeu.
            Depois de salvar, a mensagem tem <strong>Desfazer</strong> por 24 horas. Se o dado mudou de novo por outra tela,
            ele avisa e não desfaz.
          </li>
          <li>
            <strong>Pular por agora</strong> esconde a pergunta por 7 dias. <strong>Não sei</strong> também vale como
            resposta.
          </li>
          <li>
            <strong>Nota de compra:</strong> em <strong>Tenho a nota de compra (XML)</strong>, mande o XML da NF-e do
            fornecedor. O Kubo lê custo, embalagem, código e fornecedor, casa os itens com os seus produtos e mostra tudo
            num cartão só. Item sem par vira pergunta depois.
          </li>
          <li>
            <strong>Ajuda:</strong> dúvida de uso (&quot;como conecto o Bling?&quot;) vai para a aba Ajuda, que responde
            com o manual e mostra de onde tirou a resposta. Se não souber, ele oferece passar para a equipe, e a resposta
            chega na conversa, nas notificações e por e-mail. O botão <strong>Voltar para a pergunta</strong> leva de volta
            para onde você estava.
          </li>
          <li>
            <strong>Perguntar sobre a loja</strong> é o Skubo IA, que analisa os números e usa os créditos de IA da loja.
            Configurar e tirar dúvidas com o Kubo não gasta créditos.
          </li>
          <li>
            Na Central de controle, em Produtos e na Reposição, os botões <strong>Resolver com o Kubo</strong> abrem direto
            na pergunta daquela pendência.
          </li>
        </ul>
        <p>O Kubo grava só dentro do Skubo, nunca no Bling ou no Mercado Livre.</p>
      </div>
    ),
  },
  {
    titulo: "Central de controle",
    conteudo: (
      <p>
        A{" "}
        <Link href="/controle" className="text-primary hover:underline">
          Central de controle
        </Link>{" "}
        dá uma nota de 0 a 100 para a saúde da loja e lista, por ordem de urgência, o que está distorcendo
        os números ou travando vendas: produto que vende e está sem estoque, sem custo, margem negativa,
        anúncio sem vínculo, vendas sem custo no DRE, imposto não configurado, despesas do mês não lançadas,
        integração desconectada. Cada item tem o botão que leva direto para resolver e, com o Skubo IA, o
        botão <strong>Perguntar sobre isto</strong>. No plano com IA, a análise lê tudo isso e devolve as
        prioridades do mês, e toda segunda chega o resumo da semana.
      </p>
    ),
  },
  {
    titulo: "Tarefas e ideias (Operação)",
    conteudo: (
      <div className="space-y-3">
        <p>
          A área{" "}
          <Link href="/operacao" className="text-primary hover:underline">
            Operação
          </Link>{" "}
          (no celular, <strong>Tarefas</strong> no menu de baixo) é onde a equipe combina quem faz o quê e até quando. É também
          onde as ideias não se perdem.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Meu dia:</strong> o que está com você: atrasadas, para hoje, próximos 7 dias e sem prazo. Toque no
            círculo para concluir (dá para desfazer).
          </li>
          <li>
            <strong>Anotar rápido:</strong> escreva do jeito que fala, por exemplo &quot;Cobrar fornecedor amanhã @ana
            #compras !alta&quot;. O Skubo entende a pessoa (@), a etiqueta (#), a prioridade (!urgente, !alta, !baixa) e o
            prazo (hoje, amanhã, sexta, 15/12, às 14h) e mostra o que entendeu antes de criar.
          </li>
          <li>
            <strong>Quadros:</strong> A fazer → Fazendo → Aguardando → Feito. Arraste os cartões (no celular, segure o
            cartão ou use o menu … → Mover para). Colocar em &quot;Feito&quot; conclui. O administrador cria quadros,
            colunas, limite por coluna e etiquetas.
          </li>
          <li>
            <strong>Detalhe da tarefa:</strong> responsável, prazo, prioridade, etiquetas, repetição, descrição, checklist,
            comentários (use @ para chamar alguém) e histórico.
          </li>
          <li>
            <strong>Rotinas:</strong> tarefas que se repetem; ao concluir, a próxima já aparece. Em Meu dia, &quot;Ver
            rotinas sugeridas&quot; traz as mais comuns de quem vende no Mercado Livre.
          </li>
          <li>
            <strong>Lista e Calendário:</strong> todas as tarefas com filtros; no calendário do computador, arraste para
            outro dia para mudar o prazo; no celular, ele vira uma agenda.
          </li>
          <li>
            <strong>Ideias e notas:</strong> mural da equipe para ideias (todos podem apoiar) e notas. &quot;Só eu
            vejo&quot; deixa a nota privada, nem o administrador vê. &quot;Virar tarefa&quot; transforma a ideia em
            tarefa.
          </li>
          <li>
            <strong>Direto das outras telas:</strong> &quot;Criar tarefa&quot; na Central de controle, na Reposição, na
            Saúde dos anúncios, na ficha do produto e no pedido de compra, já preenchida, com o link de volta e sem
            duplicar.
          </li>
          <li>
            <strong>Avisos:</strong> notificação quando passarem uma tarefa para você, te mencionarem ou comentarem numa
            tarefa sua; por e-mail também, e um resumo diário às 8h (desligue em{" "}
            <Link href="/perfil" className="text-primary hover:underline">
              Perfil
            </Link>{" "}
            → Tarefas).
          </li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Kubo, a conversa com a sua loja (Skubo IA)",
    conteudo: (
      <div className="space-y-3">
        <p>
          Um analista de e-commerce que conversa com os números da sua loja. Abra pelo Kubo no canto da
          tela, pelo atalho <strong>Ctrl + J</strong> (Cmd + J no Mac) ou em{" "}
          <Link href="/ia" className="text-primary hover:underline">
            Kubo
          </Link>
          . Você não precisa escolher a aba: pergunta de número vai para Perguntar sobre a loja, pedido para a equipe vai
          para a aba Equipe e dúvida de uso vai para a Ajuda, e o Kubo avisa para onde mandou. Nas telas de Reposição,
          Produtos, Financeiro e Mercado Ads, o botão <strong>Pedir à equipe</strong> abre o pedido já com o assunto da
          tela.
        </p>
        <p>
          <strong>O que perguntar:</strong> estoque, reposição, Full, anúncios, vendas, margem, faturamento com frete,
          cadastro e a Central de controle. Por exemplo: &quot;O que preciso comprar esta semana?&quot;, &quot;Por que minha
          margem caiu este mês?&quot;, &quot;Quais anúncios estão perdendo venda?&quot;, &quot;Compare este mês com o mês
          passado.&quot; Ele mostra o que está consultando e diz em qual tela você confere cada número.
        </p>
        <p>
          <strong>Dentro das telas:</strong> &quot;Por que essa sugestão?&quot; na Reposição, &quot;Resumo do produto&quot; na ficha
          do produto, &quot;Explicar variação&quot; na Visão geral e no Financeiro, &quot;Plano de ação&quot; na Saúde dos anúncios
          e &quot;Perguntar sobre isto&quot; na Central de controle. Toda segunda, o resumo da semana chega na Central (dá para
          desligar o aviso em Perfil).
        </p>
        <p>
          <strong>Cuidados:</strong> a IA só lê os dados, nunca altera nada, e pode errar. Confira na tela indicada.
          Quem não pode ver custo e margem não recebe esses números nem pela IA.
        </p>
        <p>
          <strong>Privacidade:</strong> cada pessoa vê só as próprias conversas, guardadas por 90 dias; dá para apagar
          qualquer uma no histórico, e o dono da conta apaga todas em Ajustes → Skubo IA. Para responder, os números da
          loja são enviados à Anthropic, a empresa do modelo de IA, sem dados pessoais de compradores; pelos termos
          comerciais da Anthropic, esses dados não são usados para treinar modelos.
        </p>
        <p>
          <strong>Quanto custa:</strong> a IA funciona com créditos, sem mensalidade. Veja Créditos de IA logo abaixo.
        </p>
      </div>
    ),
  },
  {
    titulo: "Créditos de IA",
    conteudo: (
      <div className="space-y-3">
        <p>
          Cada loja tem um saldo de créditos, mostrado no topo do assistente e em{" "}
          <Link href="/ajustes#ia" className="text-primary hover:underline">
            Ajustes → Skubo IA
          </Link>
          .
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Grátis para começar:</strong> toda loja nova ganha créditos para testar (válidos por 14 dias). Quem
            entrou pelo link de indicação de outra loja ganha créditos extras.
          </li>
          <li>
            <strong>O que gasta:</strong> cada pergunta no assistente gasta 5 créditos, e cada análise da Central de
            controle também. As explicações dentro das telas são grátis até um limite por dia, e o resumo semanal é grátis para
            quem assina o Skubo. Se a resposta falhar, os créditos voltam para o saldo.
          </li>
          <li>
            <strong>Comprar mais:</strong> no assistente, em Ajustes → Skubo IA ou em{" "}
            <Link href="/assinatura" className="text-primary hover:underline">
              Assinatura
            </Link>
            . Escolha um pacote e pague por Pix ou cartão no Mercado Pago (abre em outra aba); os créditos entram
            sozinhos quando o pagamento é aprovado. Pacote não é mensalidade: não renova sozinho.
          </li>
          <li>
            <strong>Validade:</strong> créditos comprados valem 1 ano, e o saldo usa primeiro os que vencem antes.
            Quando sobrarem 15 ou menos, o assistente avisa e você recebe um e-mail.
          </li>
          <li>O saldo é da loja, não da pessoa: toda a equipe que usa a IA gasta do mesmo saldo.</li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Equipe IA",
    conteudo: (
      <div className="space-y-3">
        <p>
          Agentes que trabalham na sua loja dentro dos limites que você define, numa tela que mostra o trabalho acontecendo. Nesta versão estão o{" "}
          <strong>Kubo</strong>, que recebe os seus pedidos e divide o trabalho, e a <strong>Nina</strong>, que responde as perguntas dos compradores e as
          mensagens de pós-venda do Mercado Livre. Abra pela{" "}
          <Link href="/equipe-ia" className="text-primary hover:underline">
            Sala de comando
          </Link>
          . Se o menu não aparece, a Equipe IA ainda não está liberada para a sua loja.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>
            <strong>Primeiros passos:</strong> com o Mercado Livre conectado, aceite os termos e toque em Ligar a Nina. Ela liga no nível Sugere, busca as
            perguntas sem resposta dos últimos 7 dias e a loja ganha créditos de teste por 7 dias.
          </li>
          <li>
            <strong>Como a Nina responde:</strong> lê a ficha do anúncio, as respostas que você já deu e as regras da loja, escreve e confere os fatos antes de
            mostrar. Pergunta repetida sai pela regra da loja, sem gastar crédito. Desconto, reclamação, Procon, saúde e contato por fora vão sempre para você.
          </li>
          <li>
            <strong>Níveis:</strong> Observa só mostra o que faria; Sugere (o padrão) deixa pronto e espera o seu ok; Faz com limite responde sozinha dentro do
            limite e só aparece depois de 20 aprovações com 90% sem mudança.
          </li>
          <li>
            <strong>Aprovações:</strong> em{" "}
            <Link href="/equipe-ia/aprovacoes" className="text-primary hover:underline">
              Aprovações
            </Link>{" "}
            você aprova, edita, recusa com motivo ou pergunta à Nina por que ela respondeu assim. Resposta publicada no Mercado Livre não tem desfazer. Pedido
            que só você pode fazer chega ali com os botões Feito e Dispensar.
          </li>
          <li>
            <strong>A sala:</strong> o dia da loja mostra um ponto por trabalho feito e um anel para o que espera você, por agente e por hora. Toque num
            agente para ligar, mudar o nível ou abrir a página dele, com 30 dias de trabalho, limites, regras e decisões.
          </li>
          <li>
            <strong>Pedir ao Kubo:</strong> na barra no alto da sala, escreva ou fale, por exemplo &quot;Nina, responde as perguntas em aberto de hoje&quot;. Às
            8h ele deixa o resumo de ontem na sala.
          </li>
          <li>
            <strong>Personalizar e pausar:</strong> nomes, tom, silêncio, regras e modelos de texto. A logo de Ajustes aparece no dia da loja na hora.
            Pausar para a equipe inteira, e as perguntas vão direto para você.
          </li>
          <li>
            <strong>Créditos e planos:</strong> em{" "}
            <Link href="/equipe-ia/planos" className="text-primary hover:underline">
              Planos e conexão
            </Link>
            : resposta e explicação gastam 1 crédito, pedido ao Kubo gasta 5, resumo do dia e contas por código não gastam. Todo Skubo traz créditos todo mês
            para conhecer a equipe; os planos mensais trazem mais. Quando os créditos acabam, a equipe avisa e para, e nada é cobrado a mais.
          </li>
          <li>
            <strong>Quem vê o quê:</strong> vendas aprova respostas; quem não vê custo não vê custo nem margem na sala. Só o administrador liga agentes, muda
            níveis, personaliza e assina planos.
          </li>
          <li>
            <strong>Privacidade:</strong> a pergunta e a ficha do anúncio vão para a Anthropic sem nome, telefone nem e-mail do comprador; o texto das perguntas
            fica guardado por 90 dias; o áudio não fica guardado.
          </li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Faturamento com frete",
    conteudo: (
      <p>
        O cartão <strong>Quanto foi faturado de verdade</strong> (Visão geral e Financeiro) mostra o
        faturamento de três jeitos: só produtos (igual ao Mercado Livre), com frete (produtos + frete pago
        pelo comprador, que é o total da nota fiscal de venda) e em nota fiscal (soma das notas de saída autorizadas no
        Bling). &quot;Ver por dia&quot; abre a tabela diária e &quot;Trazer notas do Bling&quot; atualiza as notas
        na hora. Elas também são atualizadas sozinhas todo dia.
      </p>
    ),
  },
  {
    titulo: "Equipe",
    conteudo: (
      <p>
        Em{" "}
        <Link href="/usuarios" className="text-primary hover:underline">
          Usuários
        </Link>
        , convide quem trabalha com você e escolha o papel (compras, estoque, vendas ou só leitura). O
        convite chega por e-mail e você também pode copiar o link ou mandar pelo WhatsApp. Ele vale 7 dias:
        use <strong>Renovar</strong> se vencer ou <strong>Reenviar</strong> se o e-mail não chegou. A pessoa
        cria a senha ou entra com o Google usando o e-mail convidado, e você recebe um aviso quando ela
        aceita. Para tirar alguém da equipe, use o botão de remover na linha da pessoa. Ela perde o acesso
        na hora e recebe um e-mail. Quem quiser sair por conta própria usa{" "}
        <Link href="/perfil" className="text-primary hover:underline">
          Perfil
        </Link>{" "}
        → Sair desta equipe.
      </p>
    ),
  },
  {
    titulo: "Assinatura e teste grátis",
    conteudo: (
      <div className="space-y-3">
        <p>
          Toda loja começa com <strong>7 dias grátis</strong>. Se o cadastro pedir um cartão, a primeira
          cobrança só acontece no fim do teste, e dá para cancelar antes, em Assinatura, sem pagar nada. Em{" "}
          <Link href="/assinatura" className="text-primary hover:underline">
            Assinatura
          </Link>{" "}
          você vê quantos dias faltam e escolhe o plano, mensal (o primeiro mês pode ter desconto) ou anual,
          pago pelo Mercado Pago. Os preços estão sempre em{" "}
          <Link href="/planos" className="text-primary hover:underline">
            Planos
          </Link>
          .
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Assinar durante o teste não faz perder os dias que faltam: a primeira cobrança só acontece no fim do teste.</li>
          <li>Tem cupom? Digite no campo de cupom antes de assinar.</li>
          <li>Cancelar é a qualquer momento, em Assinatura; o acesso continua até o fim do período já pago.</li>
          <li>Pagamento recusado: o Mercado Pago tenta de novo e o Skubo continua funcionando por 5 dias. Troque o cartão em Assinatura.</li>
          <li>
            Com o teste ou a assinatura vencidos, quem é administrador vai para a tela de planos e quem é da equipe pode
            clicar em <strong>Avisar o responsável</strong>. Nenhum dado é apagado: assinando de novo, tudo volta.
          </li>
          <li>Só o administrador da conta assina, troca de plano ou cancela.</li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Indique e ganhe",
    conteudo: (
      <div className="space-y-3">
        <p>
          Em{" "}
          <Link href="/indique" className="text-primary hover:underline">
            Indique e ganhe
          </Link>{" "}
          estão o seu link e o seu código (SKU-…). Mande para outros vendedores pelo WhatsApp ou copie.
        </p>
        <ul className="list-disc space-y-1.5 pl-5">
          <li>Quem entra pelo seu link (ou digita o código no cadastro) ganha créditos extras de IA.</li>
          <li>
            Quando a loja indicada paga a assinatura e passa a carência, você ganha <strong>dias grátis de Skubo</strong>.
            As regras atuais aparecem na própria tela e no regulamento.
          </li>
          <li>
            Os dias entram sozinhos: no teste, o teste fica mais longo; no mensal, viram desconto na próxima cobrança (ou
            ela é pulada quando os dias cobrem o mês); no anual, o período é estendido.
          </li>
          <li>Indicar a própria loja, outra loja sua ou usar o mesmo pagamento não vale.</li>
          <li>Para receber o link, confirme o seu e-mail primeiro (o banner no topo reenvia a confirmação).</li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Sua conta e seus dados",
    conteudo: (
      <ul className="list-disc space-y-1.5 pl-5">
        <li>
          <strong>Esqueci a senha:</strong> na tela de entrada, Esqueci minha senha. O link vale 1 hora e, depois da troca,
          os outros aparelhos saem da conta.
        </li>
        <li>
          <strong>Confirmar o e-mail:</strong> o link chega no cadastro; se não chegou, use Reenviar link no banner do topo.
        </li>
        <li>
          <strong>E-mails que você recebe:</strong> em Perfil → Comunicações você escolhe receber ou não novidades e dicas.
          Avisos de segurança, cobrança e recibos sempre chegam.
        </li>
        <li>
          <strong>Seus dados (LGPD):</strong> em Perfil → Privacidade e seus dados você baixa uma cópia dos seus dados ou
          pede a exclusão da conta. Detalhes na{" "}
          <Link href="/privacidade" className="text-primary hover:underline">
            Política de Privacidade
          </Link>
          .
        </li>
      </ul>
    ),
  },
  {
    titulo: "Saúde dos anúncios",
    conteudo: (
      <p>
        <Link href="/mercado-livre" className="text-primary hover:underline">
          Mercado Livre
        </Link>{" "}
        mostra o que precisa de atenção nos seus anúncios ativos, agrupado por tipo de problema: preço
        abaixo do custo, sem estoque, estoque Full baixo, pausado, sem vínculo, sem tarifa ou frete
        sincronizados. Cada grupo tem um botão que leva direto pra resolver.
      </p>
    ),
  },
  {
    titulo: "Vendas e lucro",
    conteudo: (
      <p>
        <Link href="/financeiro/vendas" className="text-primary hover:underline">
          Vendas
        </Link>{" "}
        tem duas abas: <strong>Por venda</strong> (cada pedido, com o lucro calculado) e{" "}
        <strong>Por produto</strong> (ranking de quem mais dá margem). O frete de cada venda vem dos custos
        do envio no Mercado Livre e é separado em três partes: o que o comprador pagou, o que você pagou e o
        que o Mercado Livre subsidiou. Só a sua parte entra como custo.
      </p>
    ),
  },
  {
    titulo: "De onde veio este número",
    conteudo: (
      <p>
        Os números com sublinhado pontilhado abrem a conta ao clicar: cada parcela, de onde ela veio e um
        selo. <strong>Confirmado</strong> é dado do Mercado Livre, do Mercado Pago ou seu;{" "}
        <strong>estimado</strong> é uma regra ou média enquanto o dado real não chega;{" "}
        <strong>faltando</strong> quer dizer que falta cadastrar algo, como o custo. Aparece no lucro de cada
        venda, na margem de cada anúncio, na margem por produto, no faturamento com frete, no custo por unidade
        e no ROAS de equilíbrio.
      </p>
    ),
  },
  {
    titulo: "Impostos",
    conteudo: (
      <p>
        <Link href="/financeiro/impostos" className="text-primary hover:underline">
          Impostos
        </Link>{" "}
        guarda o perfil fiscal da loja (regime, anexo do Simples, UF, se a nota leva o frete, a opção do
        IBS/CBS para 2027) e a alíquota de cada mês. No Simples a alíquota muda todo mês: lance a que o
        contador passar (ou peça para o Kubo). O imposto de cada venda usa a alíquota do mês em que ela foi
        feita, sobre o produto e o frete do comprador quando a nota leva o frete. O Skubo mostra ao lado uma
        alíquota calculada pelo seu faturamento dos últimos 12 meses e avisa se ela ficar longe da do
        contador ou se a loja mudou de faixa. Dá para lançar o DAS pago e comparar com o estimado.
      </p>
    ),
  },
  {
    titulo: "Mercado Ads",
    conteudo: (
      <p>
        <Link href="/anuncios" className="text-primary hover:underline">
          Mercado Ads
        </Link>{" "}
        mostra quanto cada anúncio pago devolve de lucro: gasto, vendas diretas e indiretas, ROAS, ACOS,
        TACOS, a margem antes do anúncio e o <strong>ROAS de equilíbrio</strong> (o mínimo para não ter
        prejuízo), atualizados todo dia. Cada anúncio ganha uma recomendação: subir o ROAS alvo, tirar da campanha, pausar até
        repor o estoque ou anunciar um produto com boa margem. O Skubo só lê o Mercado Ads; as mudanças você
        faz lá. As regras (lucro mínimo, dias avaliados, estoque mínimo) ficam no fim da tela.
      </p>
    ),
  },
  {
    titulo: "Produto vivo, parado ou fora de linha",
    conteudo: (
      <p>
        Cada produto tem um estado: <strong>novo</strong> (cadastrado há menos de 30 dias),{" "}
        <strong>ativo</strong>, <strong>parado</strong> (sem venda há 90 dias, prazo que dá para mudar),{" "}
        <strong>sem anúncio</strong> (nenhum anúncio ativo) ou <strong>fora de linha</strong> (marcado por
        você em Produtos, no botão da linha). Reposição, pendências, Kubo e a nota da Central só olham novo e
        ativo; o Financeiro continua mostrando tudo. Produto inativo no Bling que ainda vende continua vivo,
        com o aviso &quot;inativo no Bling&quot;.
      </p>
    ),
  },
  {
    titulo: "DRE (Financeiro)",
    conteudo: (
      <p>
        <Link href="/financeiro/dre" className="text-primary hover:underline">
          A DRE
        </Link>{" "}
        mostra o resultado do período em cascata: receita → custo da mercadoria → tarifas e frete →
        despesas fixas rateadas → resultado final. Cada linha tem uma explicação de onde o número vem.
      </p>
    ),
  },
  {
    titulo: "Reposição",
    conteudo: (
      <p>
        <Link href="/reposicao" className="text-primary hover:underline">
          Reposição
        </Link>{" "}
        sugere quanto comprar de cada produto, com base na venda real dos últimos dias (incluindo saída
        manual e venda de kit explodida nos componentes) e no estoque disponível (local + Full + pedidos
        de compra já em aberto). &quot;Gerar pedidos&quot; monta rascunhos de pedido de compra agrupados
        pelo fornecedor principal de cada produto.
      </p>
    ),
  },
  {
    titulo: "Data limite: agir até",
    conteudo: (
      <div className="space-y-3">
        <p>
          Cada produto que vende ganha uma data limite na Reposição, com a ação e a consequência:
          &quot;agendar envio até quinta, 07/01, senão zera no Full a partir de sábado, 16/01&quot; ou
          &quot;comprar até quarta, 23/12, senão fica sem estoque a partir de sexta, 01/01&quot;. A lista vem em
          ordem de data e o filtro separa atrasado, agir hoje, esta semana e em dia. No detalhe do produto,
          a linha do tempo mostra hoje, agendar até, despachar até, disponível até e o dia em que acaba.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>A venda por dia é separada: o que sai pelo Full e o que sai do galpão.</li>
          <li>
            A data do envio sai dos prazos da loja, em{" "}
            <Link href="/ajustes" className="text-primary hover:underline">
              Ajustes
            </Link>
            : dias para conseguir agenda, transporte, recebimento, folga e os dias em que você despacha.
          </li>
          <li>
            A quantidade do envio é o que falta para o Full ter 30 dias de venda no dia da chegada, sem
            tirar do galpão o que ele mesmo vende até a próxima compra nem o estoque de segurança.
          </li>
          <li>Quando o galpão não tem o que mandar, o produto ganha também a data de compra, que vem antes.</li>
          <li>
            Com menos de 5 unidades vendidas em 30 dias a data aparece como aproximada e nunca vira urgente.
            Sem venda não há data limite.
          </li>
          <li>
            &quot;Em transferência entre armazéns do ML&quot; é estoque seu que o Mercado Livre está mudando de
            centro. Não é a sua carga a caminho.
          </li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Quadro Reposição e envios",
    conteudo: (
      <div className="space-y-3">
        <p>
          Com o Beto ligado na Equipe IA, ele mantém um quadro em{" "}
          <Link href="/operacao/quadros" className="text-primary hover:underline">
            Operação
          </Link>{" "}
          com quatro colunas: Para fazer, Marcado, A caminho e Chegou. Cada envio ao Full é um cartão só,
          com a data limite no prazo, os produtos como lista e o que também vale incluir na mesma viagem.
          Todo dia às 7h ele refaz a conta: se a data mudou, atualiza o prazo e deixa um comentário dizendo
          por quê.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            O Skubo não cria o envio nem agenda no Mercado Livre: isso é feito por você no painel do Mercado
            Livre. Depois, mova o cartão para Marcado (ele pergunta para que dia ficou) ou use
            &quot;Agendei&quot; na página do envio. Quando a carga sair, mova para A caminho ou use
            &quot;Despachei&quot;.
          </li>
          <li>
            Se a data marcada faz a carga chegar depois que o produto zera, o Beto avisa na hora, com os dias
            sem estoque e o que dá para fazer.
          </li>
          <li>
            O Beto percebe quando o estoque sobe no Full e leva o cartão para Chegou, dizendo o que chegou,
            o que faltou e quantos dias levou. Depois de 3 envios fechados, ele passa a usar os prazos reais
            da sua loja.
          </li>
          <li>
            O cartão de compra fica no mesmo quadro: vai para Marcado quando o pedido de compra é feito e para
            Chegou quando é recebido.
          </li>
        </ul>
      </div>
    ),
  },
  {
    titulo: "Ajustes",
    conteudo: (
      <p>
        Uma tela só (
        <Link href="/ajustes" className="text-primary hover:underline">
          Ajustes
        </Link>
        ) pra conta, loja e marca, impostos e faturamento, prazo padrão de reposição, prazos do envio ao
        Full (agenda, transporte, recebimento, folga, cobertura alvo, dias de despacho e modo de envio),
        status das integrações, link pro Financeiro e aparência (tema claro/escuro).
      </p>
    ),
  },
  {
    titulo: "Celular",
    conteudo: (
      <p>
        O app funciona instalado na tela de início do celular (PWA). Guia completo em{" "}
        <Link href="/ajuda/celular" className="text-primary hover:underline">
          Instalar no celular
        </Link>
        . Uma vez instalado, a navegação de baixo e o botão &quot;+&quot; flutuante facilitam o uso com
        uma mão.
      </p>
    ),
  },
];

export default function ManualDoUsuarioPage() {
  return (
    <div className="mx-auto w-full max-w-2xl space-y-6">
      <PageHeader title="Manual do usuário" subtitle="Guia rápido das telas principais" />

      {SECOES.map((secao) => (
        <SectionCard key={secao.titulo} title={secao.titulo}>
          <div className="text-sm leading-relaxed text-foreground">{secao.conteudo}</div>
        </SectionCard>
      ))}

      <p className="text-sm text-muted-foreground">
        Dúvida ou problema que este manual não resolveu: fale com quem administra sua conta do Skubo.
      </p>
    </div>
  );
}
