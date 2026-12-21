import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { CheckCircle2, Gift, Sparkles } from "lucide-react";
import { obterConfiguracaoComercial, pacotesAtivos } from "@/modules/comercial/configuracao";
import { formatBRL } from "@/lib/format";
import { consultarConvite } from "@/modules/indicacao/convite";
import { equipeIaLigadaNoServidor } from "@/modules/equipeIa/config";
import { obterConfiguracaoPlataforma } from "@/modules/equipeIa/configuracao";
import { destinoDoCadastro } from "./destino";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Planos · Skubo",
  description: "Estoque, reposição e lucro do Mercado Livre e do Bling num lugar só. Teste grátis, sem cartão.",
};

export default async function PlanosPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const [configuracao, parametros] = await Promise.all([obterConfiguracaoComercial(), searchParams]);
  const convite = typeof parametros.ref === "string" ? await consultarConvite(parametros.ref) : null;
  const destino = destinoDoCadastro(parametros);
  const textos = configuracao.textosOferta;
  const primeiroMes = configuracao.precoPrimeiroMesCentavos;
  const pacotes = pacotesAtivos(configuracao);
  const equipeAberta = equipeIaLigadaNoServidor() && (await obterConfiguracaoPlataforma().then((p) => p.ligada && p.liberarTodas).catch(() => false));
  const planosDaEquipe = configuracao.equipeIa.planos.filter((p) => p.ativo && !p.incluido);

  return (
    <div className="space-y-10">
      <div className="mx-auto max-w-2xl text-center">
        <h1 className="text-balance font-display text-title font-semibold sm:text-display">{textos.titulo}</h1>
        <p className="mt-3 text-muted-foreground">{textos.subtitulo}</p>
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
          <Link
            href={destino}
            className={cn(buttonVariants({ size: "lg" }), "mt-6")}
          >
            {textos.chamadaTeste}
          </Link>
        </section>
      </div>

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
            Pergunte o que quiser sobre estoque, vendas e lucro da sua loja. {configuracao.iaPerguntasTeste} créditos grátis no teste (cada pergunta usa 5); depois,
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
            Equipe IA
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Agentes que respondem perguntas e organizam o trabalho da loja no Mercado Livre, dentro dos limites que você define. {configuracao.equipeIa.textos.subtitulo}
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
            Teste grátis de {configuracao.equipeIa.teste.dias} dias com {configuracao.equipeIa.teste.creditos} créditos. Contratação dentro do Skubo, além da assinatura.
          </p>
          <Link href="/planos/equipe-ia" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "mt-4")}>
            Conhecer a equipe
          </Link>
        </section>
      )}
    </div>
  );
}
