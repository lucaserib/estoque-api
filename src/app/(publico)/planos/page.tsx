import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CheckCircle2, CircleDollarSign, Gift, Megaphone, PackageSearch, Sparkles, Users } from "lucide-react";
import { obterConfiguracaoComercial, pacotesAtivos } from "@/modules/comercial/configuracao";
import type { IdDaFrente } from "@/modules/comercial/comunicacao";
import { obterOfertaComEquipe, ofertaComEquipe } from "@/modules/comercial/ofertaComEquipe";
import { formatBRL } from "@/lib/format";
import { consultarConvite } from "@/modules/indicacao/convite";
import { degustacaoGeralLigada, equipeIaLigadaNoServidor, equipeNaOfertaPublica } from "@/modules/equipeIa/config";
import { obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { destinoDoCadastro } from "./destino";
import { avisoDoCartaoNaEntrada, cobrancaDoTeste, fraseDoTeste } from "@/modules/comercial/textoDoTeste";
import { testeComCartaoLigado } from "@/modules/cobranca/testeComCartao";

export const dynamic = "force-dynamic";

const ICONE_DA_FRENTE: Record<IdDaFrente, typeof Users> = { falta: PackageSearch, sobra: CircleDollarSign, anuncios: Megaphone, equipe: Users };

export async function generateMetadata(): Promise<Metadata> {
  const [oferta, configuracao] = await Promise.all([obterOfertaComEquipe(), obterConfiguracaoComercial()]);
  const teste = fraseDoTeste(configuracao.diasTeste);
  return {
    title: "Planos · Skubo",
    description: oferta ? `${oferta.frase} ${oferta.preco} ${teste}` : `Estoque, reposição e lucro do Mercado Livre e do Bling num lugar só. ${teste}`,
  };
}

export default async function PlanosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [configuracao, parametros] = await Promise.all([obterConfiguracaoComercial(), searchParams]);
  const convite = typeof parametros.ref === "string" ? await consultarConvite(parametros.ref) : null;
  const destino = destinoDoCadastro(parametros);
  const textos = configuracao.textosOferta;
  const primeiroMes = configuracao.precoPrimeiroMesCentavos;
  const pacotes = pacotesAtivos(configuracao);
  const equipeAberta = equipeIaLigadaNoServidor() && (await obterConfiguracaoPlataforma().then((p) => p.ligada && (p.liberarTodas || degustacaoGeralLigada())).catch(() => false));
  const planosDaEquipe = configuracao.equipeIa.planos.filter((p) => p.ativo && !p.incluido);
  const oferta = ofertaComEquipe(configuracao, equipeNaOfertaPublica());
  const avisoDoCartao = testeComCartaoLigado() ? avisoDoCartaoNaEntrada(cobrancaDoTeste(configuracao)) : null;
  const equipeIncluida = oferta && (
    <p className="mt-4 flex items-start gap-2 text-sm text-fg2" data-testid="equipe-incluida">
      <Users aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      {oferta.incluida}
    </p>
  );

  return (
    <div className="space-y-10">
      <div className={cn("mx-auto text-center", oferta ? "max-w-3xl" : "max-w-2xl")}>
        <h1 className="text-balance font-display text-title font-semibold sm:text-display">{oferta ? oferta.frase : textos.titulo}</h1>
        {oferta && (
          <p className="mt-4 text-lg font-medium text-foreground" data-testid="preco-da-oferta">
            {oferta.preco}
          </p>
        )}
        <p className={cn("text-muted-foreground", oferta ? "mt-1" : "mt-3")}>{textos.subtitulo}</p>
        {convite?.valido && (
          <p className="mx-auto mt-5 flex max-w-xl items-start justify-center gap-2 rounded-card border border-primary/25 bg-primary-soft px-4 py-3 text-left text-sm" data-testid="banner-convite">
            <Gift className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <span>
              {convite.convidadoPor ? <strong>{convite.convidadoPor}</strong> : "Uma loja parceira"} convidou você.
              {convite.bonusPerguntasIa > 0 ? ` Criando a conta, você ganha ${convite.bonusPerguntasIa} créditos extras de IA.` : ""}
            </span>
          </p>
        )}
      </div>

      {oferta && (
        <ul className="grid gap-4 sm:grid-cols-2" aria-label="O que o Skubo faz pela loja">
          {oferta.frentes.map((frente) => {
            const Icone = ICONE_DA_FRENTE[frente.id];
            return (
              <li key={frente.id} className="rounded-card border border-border bg-card p-5 shadow-card" data-testid={`frente-${frente.id}`}>
                <span aria-hidden className="grid h-10 w-10 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Icone className="h-5 w-5" />
                </span>
                <h2 className="mt-4 font-display text-lg font-semibold text-foreground">{frente.titulo}</h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{frente.texto}</p>
              </li>
            );
          })}
        </ul>
      )}

      <section className="space-y-5" aria-label="Planos do Skubo">
        {oferta && <h2 className="text-center font-display text-2xl font-semibold text-foreground">{textos.titulo}</h2>}
        <div className="mx-auto grid max-w-3xl gap-4 sm:grid-cols-2">
          <section className="flex flex-col rounded-card border border-border bg-card p-6 shadow-card" aria-labelledby="plano-mensal">
            <h2 id="plano-mensal" className="text-lg font-semibold">Mensal</h2>
            {textos.chamadaMensal && primeiroMes !== null && <p className="mt-1 text-sm text-primary">{textos.chamadaMensal}</p>}
            <p className="mt-4 font-display text-title font-semibold tabular-nums">
              {formatBRL(primeiroMes ?? configuracao.precoMensalCentavos)}
              <span className="text-sm font-normal text-muted-foreground">{primeiroMes !== null ? " no 1º mês" : " /mês"}</span>
            </p>
            {primeiroMes !== null && (
              <p className="text-sm text-muted-foreground">Depois {formatBRL(configuracao.precoMensalCentavos)}/mês</p>
            )}
            {equipeIncluida}
            <Link
              href={destino}
              className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-6")}
            >
              {textos.chamadaTeste}
            </Link>
          </section>

          <section className="flex flex-col rounded-card border-2 border-primary bg-card p-6 shadow-card" aria-labelledby="plano-anual">
            <div className="flex items-center justify-between gap-2">
              <h2 id="plano-anual" className="text-lg font-semibold">Anual</h2>
              {textos.seloAnual && (
                <span className="rounded-full bg-primary/[0.12] px-2.5 py-1 text-xs font-medium text-primary">{textos.seloAnual}</span>
              )}
            </div>
            <p className="mt-4 font-display text-title font-semibold tabular-nums">
              {formatBRL(configuracao.precoAnualCentavos)}
              <span className="text-sm font-normal text-muted-foreground"> /ano</span>
            </p>
            <p className="text-sm text-muted-foreground">Equivale a {formatBRL(Math.round(configuracao.precoAnualCentavos / 12))}/mês</p>
            {equipeIncluida}
            <Link
              href={destino}
              className={cn(buttonVariants({ size: "lg" }), "mt-6")}
            >
              {textos.chamadaTeste}
            </Link>
          </section>
        </div>
        {avisoDoCartao && (
          <p className="mx-auto max-w-2xl text-center text-sm leading-relaxed text-muted-foreground" data-testid="aviso-cartao">
            {avisoDoCartao}
          </p>
        )}
      </section>

      {textos.beneficios.length > 0 && (
        <ul className="mx-auto grid max-w-3xl gap-2 text-sm text-fg2 sm:grid-cols-2">
          {textos.beneficios.map((beneficio) => (
            <li key={beneficio} className="flex items-start gap-2">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-text" />
              {beneficio}
            </li>
          ))}
        </ul>
      )}

      {pacotes.length > 0 && (
        <section className="mx-auto max-w-3xl rounded-card border border-border bg-card p-6 shadow-card" aria-labelledby="skubo-ia">
          <h2 id="skubo-ia" className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="h-5 w-5 text-primary" />
            Skubo IA
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Pergunte o que quiser sobre estoque, vendas e lucro da sua loja. {configuracao.iaPerguntasTeste} créditos grátis no teste (cada pergunta usa {configuracao.iaPesoPorRecurso.CHAT}); depois,
            pacotes avulsos, sem mensalidade.
          </p>
          <ul className="mt-4 flex flex-wrap gap-3">
            {pacotes.map((pacote) => (
              <li key={pacote.id} className="rounded-lg border border-border px-4 py-3 text-sm">
                <span className="font-semibold">{pacote.nome}</span> · {formatBRL(pacote.precoCentavos)}
              </li>
            ))}
          </ul>
        </section>
      )}

      {equipeAberta && planosDaEquipe.length > 0 && (
        <section className="mx-auto max-w-3xl rounded-card border border-border bg-card p-6 shadow-card" aria-labelledby="equipe-ia">
          <h2 id="equipe-ia" className="text-lg font-semibold">
            {oferta ? "Passo seguinte: os planos da Equipe IA" : "Equipe IA"}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {oferta
              ? `${oferta.nomes} já ${oferta.plural ? "vêm" : "vem"} na assinatura.${oferta.passoSeguinte ? ` ${oferta.passoSeguinte}` : ""}`
              : "Agentes que respondem perguntas e organizam o trabalho da loja no Mercado Livre, dentro dos limites que você define."}{" "}
            {configuracao.equipeIa.textos.subtitulo}
          </p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-3">
            {planosDaEquipe.map((plano) => (
              <li key={plano.id} className="rounded-lg border border-border px-4 py-3 text-sm">
                <span className="font-semibold">{plano.nome}</span> · {formatBRL(plano.precoCentavos)} por mês
                <span className="block text-muted-foreground">{plano.creditosMes.toLocaleString("pt-BR")} créditos por mês</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted-foreground">
            Teste grátis de {configuracao.equipeIa.teste.dias} dias com {configuracao.equipeIa.teste.creditos} créditos.{" "}
            {oferta ? "Os planos da Equipe IA são contratados dentro do Skubo e somam à assinatura." : "Contratação dentro do Skubo, além da assinatura."}
          </p>
          <Link href="/planos/equipe-ia" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-4")}>
            Conhecer a equipe
          </Link>
        </section>
      )}
    </div>
  );
}
