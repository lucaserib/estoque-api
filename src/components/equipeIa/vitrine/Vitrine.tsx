"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useTheme } from "next-themes";
import { BellOff, Ban, CircleDollarSign, Undo2 } from "lucide-react";
import { formatBRL } from "@/lib/format";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ESPERANDO_DE_EXEMPLO, LOJAS_DE_DEMONSTRACAO, type DadosDaVitrine } from "@/modules/equipeIa/vitrine";
import { Cena } from "../cena/Cena";
import { useMovimentoDaCena } from "../cena/useMovimentoDaCena";
import { useCicloDaVitrine } from "./useCicloDaVitrine";
import { EquipeDoPlano } from "../EquipeDoPlano";

const PASSOS = [
  { titulo: "O comprador pergunta no anúncio", texto: "O Mercado Livre avisa o Skubo de cada pergunta nova, de dia ou de madrugada." },
  { titulo: "A Nina escreve com a ficha real", texto: "Ficha técnica, estoque, prazo e as respostas que você já aprovou. O que não está na ficha, ela não inventa." },
  { titulo: "O código confere antes de você ver", texto: "Contato por fora, link, desconto e prazo sem fonte não passam. A resposta volta para ser refeita ou vai para você." },
  { titulo: "Você aprova pelo celular", texto: "Depois de 20 respostas aprovadas, com 9 em cada 10 sem mudança, você pode deixar a Nina responder sozinha dentro do limite." },
];

const GARANTIAS = [
  { icone: CircleDollarSign, texto: "Os créditos acabaram, a equipe avisa e para. Nada é cobrado a mais." },
  { icone: Ban, texto: "Reembolso, devolução, desconto e pedido ao fornecedor continuam só com você." },
  { icone: Undo2, texto: "A descrição que a Lia troca no anúncio pode ser desfeita por 24 horas." },
  { icone: BellOff, texto: "No horário de silêncio ninguém chama você. Só reclamação com prazo curto fura o silêncio." },
];

export function Vitrine({ vitrine, destino }: { vitrine: DadosDaVitrine; destino: string }) {
  const [lojaId, setLojaId] = useState(LOJAS_DE_DEMONSTRACAO[0].id);
  const { resolvedTheme } = useTheme();
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const eventos = useCicloDaVitrine();
  const esperando = useMemo(() => ESPERANDO_DE_EXEMPLO.map((p) => ({ agente: p.agente, titulo: p.titulo, expiraEm: p.horasAtePrazo === null ? null : new Date(p.horasAtePrazo * 3_600_000).toISOString() })), []);
  const emMovimento = useMemo(() => vitrine.agentes.map((a) => ({ id: a.id, estado: a.estado })), [vitrine.agentes]);
  const movimento = useMovimentoDaCena({ agentes: emMovimento, esperando, eventos });
  const prazoDoCaio = ESPERANDO_DE_EXEMPLO.find((p) => p.agente === "caio")?.horasAtePrazo;
  const loja = LOJAS_DE_DEMONSTRACAO.find((l) => l.id === lojaId) ?? LOJAS_DE_DEMONSTRACAO[0];

  return (
    <div className="space-y-16 sm:space-y-20">
      <section aria-labelledby="titulo-vitrine" className="space-y-8">
        <div className="max-w-[62ch]">
          <h1 id="titulo-vitrine" className="text-balance font-display text-title font-semibold text-foreground sm:text-display">
            Uma equipe de IA com o uniforme da sua loja
          </h1>
          <p className="mt-4 text-base leading-relaxed text-muted-foreground sm:text-lg">
            Sete agentes trabalham no seu Mercado Livre: respondem perguntas, preparam a resposta da reclamação e revisam preço, Mercado Ads, anúncio e estoque. Nada sai para o comprador sem passar por você ou pelo limite que você definiu.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href={destino} className={buttonVariants({ size: "lg" })}>
              Começar grátis
            </Link>
            <a href="#planos" className={buttonVariants({ variant: "outline", size: "lg" })}>
              Ver os planos
            </a>
          </div>
          {vitrine.incluida && (
            <p className="mt-4 max-w-[56ch] text-sm text-fg2" data-testid="incluida-na-vitrine">
              {vitrine.incluida.nomes} já {vitrine.incluida.plural ? "vêm" : "vem"} na assinatura do Skubo, com {vitrine.incluida.creditos}. {vitrine.incluida.preco}
              {vitrine.incluida.passoSeguinte ? ` ${vitrine.incluida.passoSeguinte}` : ""}
            </p>
          )}
          {!vitrine.aberta && (
            <p className="mt-4 text-sm text-muted-foreground">A Equipe IA está sendo liberada aos poucos para as lojas do Skubo. O resto do Skubo você usa desde o primeiro dia.</p>
          )}
        </div>

        <figure className="overflow-hidden rounded-card border border-border/80 bg-card shadow-card">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-border/70 px-4 py-3 sm:px-5">
            <p className="text-sm font-semibold text-foreground">Veja com a cara da sua loja</p>
            <div role="group" aria-label="Loja de exemplo" className="flex flex-wrap gap-2">
              {LOJAS_DE_DEMONSTRACAO.map((l) => {
                const ativa = l.id === loja.id;
                return (
                  <button
                    key={l.id}
                    type="button"
                    aria-pressed={ativa}
                    onClick={() => setLojaId(l.id)}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-2 rounded-full border py-1 pl-1 pr-3 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
                      ativa ? "border-transparent font-semibold text-white" : "border-border text-foreground hover:bg-muted"
                    )}
                    style={ativa ? { background: l.cor } : undefined}
                  >
                    <Image src={l.logoUrl} alt="" width={28} height={28} unoptimized className="h-7 w-7 rounded-full bg-white" />
                    {l.nome}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="px-2 pb-2 pt-3 sm:px-4">
            <Cena
              agentes={vitrine.agentes.map((a) => ({ id: a.id, nome: a.nome, papel: a.papel, cor: a.cor, corEscura: a.corEscura, estado: a.estado, detalhe: a.detalhe, abertas: ESPERANDO_DE_EXEMPLO.filter((p) => p.agente === a.id).length }))}
              tema={resolvedTheme === "dark" ? "escuro" : "claro"}
              ambiente="LOJA"
              corLoja={loja.cor}
              loja={{ nome: loja.nome, logoUrl: loja.logoUrl }}
              selecionado={selecionado}
              aoEscolher={(id) => setSelecionado((atual) => (atual === id ? null : id))}
              lugares={movimento.lugares}
              baloes={movimento.baloes}
              simulacaoNaSaida={movimento.simulacaoNaSaida}
              prazoDoCaio={prazoDoCaio ? `${prazoDoCaio} h` : null}
            />
          </div>
          <figcaption className="border-t border-border/70 px-4 py-3 text-xs text-muted-foreground sm:px-5">
            Demonstração com uma loja de exemplo, {loja.segmento.toLowerCase()}. Na sua conta entram a sua logo e a sua cor, e o escritório mostra o que cada agente está fazendo agora.
          </figcaption>
        </figure>
      </section>

      <section aria-labelledby="titulo-quem" className="space-y-6">
        <div className="max-w-[62ch]">
          <h2 id="titulo-quem" className="font-display text-2xl font-semibold text-foreground sm:text-title">
            Quem trabalha na sua loja
          </h2>
          <p className="mt-2 text-muted-foreground">Cada agente tem um trabalho, um limite e uma lista do que nunca faz. A lista está no código, não no pedido feito ao modelo.</p>
        </div>
        <ul className="divide-y divide-divider border-y border-divider">
          {vitrine.agentes.map((a) => (
            <li key={a.id} className="grid gap-x-8 gap-y-2 py-5 md:grid-cols-[minmax(0,200px)_minmax(0,1fr)_minmax(0,1fr)]">
              <div className="flex items-center gap-3">
                <span aria-hidden className="grid h-11 w-11 shrink-0 place-items-center rounded-lg font-display text-lg font-bold text-white" style={{ background: a.cor }}>
                  {a.nome.slice(0, 1)}
                </span>
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold leading-tight text-foreground">{a.id === "kubo" ? a.nome : <Link href={`/planos/equipe-ia/${a.id}`} className="hover:underline">{a.nome}</Link>}</p>
                  <p className="text-sm text-muted-foreground">{a.papel}</p>
                </div>
              </div>
              <p className="text-base leading-relaxed text-foreground">
                {a.faz}
                {a.soSugere && <span className="mt-1 block text-sm text-muted-foreground">Por enquanto só sugere. Quem muda é você.</span>}
              </p>
              <p className="text-base leading-relaxed text-muted-foreground">
                <span className="font-semibold text-foreground">Nunca: </span>
                {a.nunca.charAt(0).toLowerCase() + a.nunca.slice(1)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="titulo-caminho" className="space-y-6">
        <h2 id="titulo-caminho" className="max-w-[62ch] font-display text-2xl font-semibold text-foreground sm:text-title">
          Como uma pergunta vira resposta
        </h2>
        <ol className="grid gap-6 md:grid-cols-4 md:gap-5">
          {PASSOS.map((passo, i) => (
            <li key={passo.titulo} className="relative border-l-2 border-primary/30 pl-4 md:border-l-0 md:border-t-2 md:pl-0 md:pt-4">
              <span className="font-display text-sm font-bold text-primary">{i + 1}</span>
              <p className="mt-1 font-semibold text-foreground">{passo.titulo}</p>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{passo.texto}</p>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="titulo-garantias" className="rounded-card bg-primary-soft p-6 sm:p-8">
        <h2 id="titulo-garantias" className="font-display text-2xl font-semibold tracking-[-0.02em] text-foreground">
          O que continua com você
        </h2>
        <ul className="mt-5 grid gap-4 sm:grid-cols-2">
          {GARANTIAS.map(({ icone: Icone, texto }) => (
            <li key={texto} className="flex gap-3 text-base leading-relaxed text-foreground">
              <Icone aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
              {texto}
            </li>
          ))}
        </ul>
      </section>

      <section id="planos" aria-labelledby="titulo-planos" className="scroll-mt-6 space-y-6">
        <div className="max-w-[62ch]">
          <h2 id="titulo-planos" className="font-display text-2xl font-semibold text-foreground sm:text-title">
            Escolha o tamanho da equipe
          </h2>
          <p className="mt-2 text-muted-foreground">
            O plano define quem entra na equipe e quanto trabalho cabe no mês. O teste dura {vitrine.teste.dias} dias, com a equipe inteira e {vitrine.teste.creditos} créditos.{" "}
            {vitrine.incluida
              ? `${vitrine.incluida.nomes} já ${vitrine.incluida.plural ? "vêm" : "vem"} na assinatura do Skubo, com ${vitrine.incluida.creditos}. Os planos abaixo aumentam a equipe e os créditos.`
              : "A Equipe IA é contratada à parte da assinatura do Skubo."}
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {vitrine.planos.map((plano, i) => (
            <article key={plano.id} className={cn("flex flex-col rounded-card border bg-card p-5", i === 1 ? "border-2 border-primary" : "border-border/80")}>
              <h3 className="font-display text-lg font-semibold text-foreground">{plano.nome}</h3>
              <p className="text-sm text-muted-foreground">{plano.descricao}</p>
              <p className="mt-4 font-display text-3xl font-semibold tabular-nums text-foreground">{formatBRL(plano.precoCentavos)}</p>
              <p className="text-xs text-muted-foreground">por mês, além do Skubo</p>
              <p className="mt-3 text-sm text-foreground">
                {plano.creditosMes.toLocaleString("pt-BR")} créditos por mês, {plano.contasMl === 1 ? "1 conta" : `até ${plano.contasMl} contas`} do Mercado Livre
              </p>
              <div className="flex-1">
                <EquipeDoPlano plano={plano} anterior={i > 0 ? vitrine.planos[i - 1] : null} />
              </div>
            </article>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-4 border-t border-divider pt-6">
          <Link href={destino} className={buttonVariants({ size: "lg" })}>
            Começar grátis
          </Link>
          <p className="text-sm text-muted-foreground">Crie a conta do Skubo, conecte o Mercado Livre e ligue a equipe na tela Equipe IA.</p>
        </div>
      </section>
    </div>
  );
}
