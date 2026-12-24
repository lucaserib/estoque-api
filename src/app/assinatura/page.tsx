"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession, signOut } from "next-auth/react";
import { BellRing, CheckCircle2, CreditCard, Loader2, LogOut, Mail, TicketPercent, Users } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CascaSolta } from "@/components/publico/CascaSolta";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatBRL, formatDateBR } from "@/lib/format";
import { CartaoCreditosIa } from "@/components/ia/CartaoCreditosIa";
import { CartaoPedirIndicacao } from "@/components/indicacao/CartaoPedirIndicacao";
import { CobrancasDaConta } from "@/components/cobranca/CobrancasDaConta";

type StatusConta = "TESTE" | "ATIVA" | "INADIMPLENTE" | "VENCIDA" | "CANCELADA" | "BLOQUEADA";

interface StatusAssinatura {
  plan: "MONTHLY" | "ANNUAL" | null;
  active: boolean;
  paymentsConfigured: boolean;
  podeGerenciar: boolean;
  nomeLoja: string | null;
  primeiraCobrancaCentavos: number | null;
  equipe?: { incluida: string; passoSeguinte: string | null } | null;
  situacao: {
    status: StatusConta;
    podeUsar: boolean;
    testeTerminaEm: string | null;
    diasRestantesTeste: number | null;
    periodoTerminaEm: string | null;
    donoNome: string | null;
    cartaoPendente: boolean;
    primeiraCobrancaEm: string | null;
  };
}

interface Planos {
  diasTeste: number;
  precos: { mensalCentavos: number; primeiroMesCentavos: number | null; anualCentavos: number };
  textos: { titulo: string; subtitulo: string; beneficios: string[]; seloAnual: string; chamadaMensal: string };
}

type Plano = "MONTHLY" | "ANNUAL";

function AvisoDoCartao({ testeTerminaEm, planos }: { testeTerminaEm: string; planos: Planos | null }) {
  const data = formatDateBR(testeTerminaEm);
  const mensal = planos ? formatBRL(planos.precos.primeiroMesCentavos ?? planos.precos.mensalCentavos) : null;
  const anual = planos ? formatBRL(planos.precos.anualCentavos) : null;
  return (
    <Card className="border-info bg-info/5" data-testid="passo-do-cartao">
      <CardContent className="space-y-2 p-4 text-sm">
        <p className="flex items-center gap-2 font-semibold text-foreground">
          <CreditCard aria-hidden className="h-4 w-4 text-info" />
          Falta o cartão para começar o teste
        </p>
        <p>
          Escolha o plano e informe o cartão no Mercado Pago. O teste grátis vai até {data}, e a primeira cobrança só acontece
          nesse dia{mensal && anual ? `: ${mensal} no mensal ou ${anual} no anual` : ""}.
        </p>
        <p className="text-fg2">Se não quiser continuar, cancele antes aqui em Assinatura, em um passo, e nada é cobrado. O Skubo não guarda os dados do cartão.</p>
      </CardContent>
    </Card>
  );
}

function AvisoDaPrimeiraCobranca({
  status,
  onCancelar,
  cancelando,
}: {
  status: StatusAssinatura;
  onCancelar: () => void;
  cancelando: boolean;
}) {
  const data = formatDateBR(status.situacao.primeiraCobrancaEm!);
  const valor = status.primeiraCobrancaCentavos ? `, de ${formatBRL(status.primeiraCobrancaCentavos)},` : "";
  return (
    <Card className="border-success bg-success/5" data-testid="primeira-cobranca">
      <CardContent className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
        <span>
          Cartão confirmado. O teste grátis vai até {data}, e a primeira cobrança{valor} é nesse dia, no cartão que você informou. Se não
          quiser continuar, cancele antes e nada é cobrado.
        </span>
        {status.podeGerenciar && (
          <Button variant="outline" size="sm" onClick={onCancelar} disabled={cancelando} className="shrink-0">
            {cancelando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancelar antes da cobrança"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function AvisoDaSituacao({
  status,
  planos,
  onCancelar,
  cancelando,
}: {
  status: StatusAssinatura;
  planos: Planos | null;
  onCancelar: () => void;
  cancelando: boolean;
}) {
  const { situacao } = status;
  if (situacao.cartaoPendente && situacao.testeTerminaEm) return <AvisoDoCartao testeTerminaEm={situacao.testeTerminaEm} planos={planos} />;
  if (situacao.status === "ATIVA" && situacao.primeiraCobrancaEm) return <AvisoDaPrimeiraCobranca status={status} onCancelar={onCancelar} cancelando={cancelando} />;
  if (situacao.status === "TESTE" && situacao.testeTerminaEm) {
    return (
      <Card className="border-info bg-info/5">
        <CardContent className="p-4 text-sm">
          Seu teste grátis termina em {formatDateBR(situacao.testeTerminaEm)}
          {situacao.diasRestantesTeste !== null && ` (${situacao.diasRestantesTeste} ${situacao.diasRestantesTeste === 1 ? "dia" : "dias"})`}.
          Se assinar agora, a primeira cobrança só acontece no fim do teste.
        </CardContent>
      </Card>
    );
  }
  if (situacao.status === "ATIVA") {
    return (
      <Card className="border-success bg-success/5">
        <CardContent className="flex flex-col gap-3 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span>
            Assinatura ativa
            {situacao.periodoTerminaEm && ` · renova em ${formatDateBR(situacao.periodoTerminaEm)}`}
          </span>
          {status.podeGerenciar && (
            <Button variant="outline" size="sm" onClick={onCancelar} disabled={cancelando}>
              {cancelando ? <Loader2 className="h-4 w-4 animate-spin" /> : "Cancelar assinatura"}
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }
  if (situacao.status === "INADIMPLENTE") {
    return (
      <Card className="border-destructive bg-destructive/5">
        <CardContent className="p-4 text-sm">
          Não conseguimos confirmar o último pagamento. Atualize o cartão no Mercado Pago ou escolha um plano abaixo para
          continuar.
        </CardContent>
      </Card>
    );
  }
  if (situacao.status === "CANCELADA") {
    return (
      <Card className="border-warning bg-warning/5">
        <CardContent className="p-4 text-sm">
          Assinatura cancelada
          {situacao.podeUsar && situacao.periodoTerminaEm
            ? `. Você usa até ${formatDateBR(situacao.periodoTerminaEm)}.`
            : ". Escolha um plano para voltar."}
        </CardContent>
      </Card>
    );
  }
  if (situacao.status === "BLOQUEADA") {
    return (
      <Card className="border-destructive bg-destructive/5">
        <CardContent className="p-4 text-sm">O acesso desta conta está bloqueado. Fale com o suporte.</CardContent>
      </Card>
    );
  }
  return (
    <Card className="border-warning bg-warning/5">
      <CardContent className="p-4 text-sm">Seu teste grátis terminou. Escolha um plano para continuar usando o Skubo.</CardContent>
    </Card>
  );
}

function EquipeIncluida({ frase }: { frase: string }) {
  return (
    <p className="flex items-start gap-2 text-sm text-fg2" data-testid="equipe-incluida">
      <Users aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
      {frase}
    </p>
  );
}

function PassoSeguinteDaEquipe({ equipe, podeUsar, comFrase }: { equipe: NonNullable<StatusAssinatura["equipe"]>; podeUsar: boolean; comFrase: boolean }) {
  return (
    <p className="text-sm text-muted-foreground" data-testid="passo-seguinte-equipe">
      {comFrase && `Sua assinatura traz ${equipe.incluida}. `}
      {equipe.passoSeguinte && `${equipe.passoSeguinte} `}
      <Link href={podeUsar ? "/equipe-ia/planos" : "/planos/equipe-ia#planos"} className="rounded-md font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        Ver os planos da Equipe IA
      </Link>
    </p>
  );
}

function VisaoDoMembro({ status }: { status: StatusAssinatura }) {
  const [enviando, setEnviando] = useState(false);
  const loja = status.nomeLoja ? `da loja ${status.nomeLoja}` : "da loja";
  const responsavel = status.situacao.donoNome ?? "o administrador da conta";

  const avisar = async () => {
    setEnviando(true);
    try {
      const resposta = await fetch("/api/assinatura/avisar-responsavel", { method: "POST" });
      const corpo = await resposta.json().catch(() => null);
      if (resposta.ok) toast.success("Avisamos o responsável pela assinatura.");
      else toast.error(corpo?.error ?? "Não foi possível avisar agora.");
    } finally {
      setEnviando(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-6">
        <p className="text-base font-medium">
          A assinatura {loja} {status.situacao.status === "BLOQUEADA" ? "está bloqueada" : "venceu"}.
        </p>
        <p className="text-sm text-muted-foreground">Só {responsavel} pode renovar. Quer que a gente avise?</p>
        <Button onClick={avisar} disabled={enviando} className="w-full gap-2 sm:w-auto">
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
          Avisar o responsável
        </Button>
      </CardContent>
    </Card>
  );
}

export default function AssinaturaPage() {
  const { status: sessionStatus } = useSession();
  const [status, setStatus] = useState<StatusAssinatura | null>(null);
  const [planos, setPlanos] = useState<Planos | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [redirecionando, setRedirecionando] = useState<Plano | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [cupom, setCupom] = useState("");
  const [mostrarCupom, setMostrarCupom] = useState(false);
  const [emailMercadoPago, setEmailMercadoPago] = useState("");
  const [mostrarEmailMercadoPago, setMostrarEmailMercadoPago] = useState(false);
  const [confirmandoCancelamento, setConfirmandoCancelamento] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const [respostaStatus, respostaPlanos] = await Promise.all([fetch("/api/mercadopago/status"), fetch("/api/planos")]);
      if (respostaStatus.ok) setStatus(await respostaStatus.json());
      if (respostaPlanos.ok) setPlanos(await respostaPlanos.json());
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (sessionStatus === "authenticated") carregar();
  }, [sessionStatus, carregar]);

  const cancelar = () => setConfirmandoCancelamento(true);

  const executarCancelamento = async () => {
    setCancelando(true);
    try {
      const resposta = await fetch("/api/mercadopago/cancel", { method: "POST" });
      if (!resposta.ok) throw new Error();
      const corpo = await resposta.json().catch(() => null);
      toast.success(corpo?.semCobranca ? "Cancelado antes da cobrança. Nada será cobrado." : "Assinatura cancelada.");
      await carregar();
    } catch {
      toast.error("Não foi possível cancelar agora.");
    } finally {
      setCancelando(false);
    }
  };

  const assinar = async (plano: Plano) => {
    setRedirecionando(plano);
    try {
      const resposta = await fetch("/api/mercadopago/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: plano, cupom: cupom.trim() || null, emailPagador: emailMercadoPago.trim() || null }),
      });
      const corpo = await resposta.json().catch(() => null);
      if (corpo?.code === "EMAIL_PAGADOR") setMostrarEmailMercadoPago(true);
      if (!resposta.ok || !corpo?.checkoutUrl) throw new Error(corpo?.error ?? "Erro ao iniciar a assinatura");
      window.location.href = corpo.checkoutUrl;
    } catch (error) {
      setRedirecionando(null);
      toast.error(error instanceof Error ? error.message : "Erro ao iniciar a assinatura");
    }
  };

  if (carregando || sessionStatus === "loading") {
    return (
      <CascaSolta largura="max-w-3xl" alinhar="topo">
        <div className="space-y-6" aria-busy="true">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-24 w-full rounded-card" />
          <div className="grid gap-4 sm:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-card" />
            <Skeleton className="h-56 w-full rounded-card" />
          </div>
        </div>
      </CascaSolta>
    );
  }

  const podeAssinar = Boolean(status?.podeGerenciar && status.paymentsConfigured && status.situacao.status !== "BLOQUEADA");
  const assinaturaAtiva = status?.situacao.status === "ATIVA";
  const primeiroMes = planos?.precos.primeiroMesCentavos ?? null;
  const esperandoCartao = Boolean(status?.situacao.cartaoPendente);
  const cancelaAntesDaCobranca = status?.situacao.primeiraCobrancaEm ? formatDateBR(status.situacao.primeiraCobrancaEm) : null;

  return (
    <CascaSolta
      largura="max-w-3xl"
      alinhar="topo"
      acao={
        <Button variant="ghost" onClick={() => signOut({ callbackUrl: "/login" })}>
          <LogOut aria-hidden />
          Sair
        </Button>
      }
    >
      <ConfirmDialog
        open={confirmandoCancelamento}
        onOpenChange={setConfirmandoCancelamento}
        title={cancelaAntesDaCobranca ? "Cancelar antes da primeira cobrança?" : "Cancelar sua assinatura?"}
        description={
          cancelaAntesDaCobranca
            ? `Nada será cobrado. Você usa o Skubo até ${cancelaAntesDaCobranca}, quando o teste termina.`
            : "Você continua usando até o fim do período já pago."
        }
        confirmLabel={cancelaAntesDaCobranca ? "Cancelar antes da cobrança" : "Cancelar assinatura"}
        cancelLabel="Voltar"
        onConfirm={executarCancelamento}
      />
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold sm:text-title">{planos?.textos.titulo ?? "Assinatura"}</h1>
          <p className="text-muted-foreground">{planos?.textos.subtitulo ?? "Escolha um plano para continuar usando o Skubo."}</p>
        </div>

        {status && !status.podeGerenciar && !status.situacao.podeUsar ? (
          <VisaoDoMembro status={status} />
        ) : (
          <>
            {status && <AvisoDaSituacao status={status} planos={planos} onCancelar={cancelar} cancelando={cancelando} />}
            {assinaturaAtiva && <CartaoPedirIndicacao forcar />}

            {status && !status.paymentsConfigured && (
              <Card className="border-warning bg-warning/5">
                <CardContent className="p-4 text-sm">
                  Os pagamentos ainda não estão ativos. Enquanto isso, o Skubo segue liberado para a sua loja.
                </CardContent>
              </Card>
            )}

            {status && !status.podeGerenciar && (
              <p className="text-sm text-muted-foreground">Só quem administra a conta pode assinar ou cancelar.</p>
            )}

            {planos && !assinaturaAtiva && (
              <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between text-lg">
                        Mensal
                        {status?.plan === "MONTHLY" && status.active && <Badge>Atual</Badge>}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="font-display text-title font-semibold tabular-nums">
                          {formatBRL(primeiroMes ?? planos.precos.mensalCentavos)}
                          <span className="text-sm font-normal text-muted-foreground">
                            {primeiroMes !== null ? " no primeiro mês" : " /mês"}
                          </span>
                        </p>
                        {primeiroMes !== null && (
                          <p className="text-sm text-muted-foreground">Depois {formatBRL(planos.precos.mensalCentavos)}/mês</p>
                        )}
                      </div>
                      {status?.equipe && <EquipeIncluida frase={status.equipe.incluida} />}
                      <Button
                        className="w-full"
                        disabled={!podeAssinar || redirecionando !== null}
                        onClick={() => assinar("MONTHLY")}
                        aria-label={esperandoCartao ? "Informar o cartão para o plano mensal" : undefined}
                      >
                        {redirecionando === "MONTHLY" ? <Loader2 className="h-4 w-4 animate-spin" /> : esperandoCartao ? "Informar o cartão" : "Assinar mensal"}
                      </Button>
                    </CardContent>
                  </Card>

                  <Card className="border-primary">
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between gap-2 text-lg">
                        Anual
                        {planos.textos.seloAnual && <Badge>{planos.textos.seloAnual}</Badge>}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <div>
                        <p className="font-display text-title font-semibold tabular-nums">
                          {formatBRL(planos.precos.anualCentavos)}
                          <span className="text-sm font-normal text-muted-foreground"> /ano</span>
                        </p>
                        <p className="flex items-center gap-1 text-sm text-success-text">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Equivale a {formatBRL(Math.round(planos.precos.anualCentavos / 12))}/mês
                        </p>
                      </div>
                      {status?.equipe && <EquipeIncluida frase={status.equipe.incluida} />}
                      <Button
                        className="w-full"
                        disabled={!podeAssinar || redirecionando !== null}
                        onClick={() => assinar("ANNUAL")}
                        aria-label={esperandoCartao ? "Informar o cartão para o plano anual" : undefined}
                      >
                        {redirecionando === "ANNUAL" ? <Loader2 className="h-4 w-4 animate-spin" /> : esperandoCartao ? "Informar o cartão" : "Assinar anual"}
                      </Button>
                    </CardContent>
                  </Card>
                </div>

                {podeAssinar && (
                  <div className="space-y-2">
                    {mostrarCupom ? (
                      <div className="flex max-w-sm gap-2">
                        <Input
                          value={cupom}
                          onChange={(evento) => setCupom(evento.target.value.toUpperCase())}
                          placeholder="CÓDIGO DO CUPOM"
                          aria-label="Código do cupom"
                          maxLength={40}
                        />
                      </div>
                    ) : (
                      <Button type="button" variant="link" size="sm" onClick={() => setMostrarCupom(true)} className="h-auto px-0">
                        <TicketPercent aria-hidden />
                        Tenho um cupom
                      </Button>
                    )}
                    {mostrarCupom && <p className="text-xs text-muted-foreground">O desconto vale para a primeira cobrança.</p>}
                  </div>
                )}

                {podeAssinar && (
                  <div className="space-y-1.5">
                    {mostrarEmailMercadoPago ? (
                      <div className="max-w-sm space-y-1.5">
                        <Label htmlFor="email-mercado-pago">E-mail da sua conta do Mercado Pago</Label>
                        <Input
                          id="email-mercado-pago"
                          type="email"
                          inputMode="email"
                          autoComplete="email"
                          value={emailMercadoPago}
                          onChange={(evento) => setEmailMercadoPago(evento.target.value)}
                          maxLength={200}
                        />
                        <p className="text-xs text-muted-foreground">
                          O pagamento precisa ser feito com a conta do Mercado Pago deste e-mail. Em branco, vale o e-mail da sua conta do Skubo.
                        </p>
                      </div>
                    ) : (
                      <Button type="button" variant="link" size="sm" onClick={() => setMostrarEmailMercadoPago(true)} className="h-auto px-0">
                        <Mail aria-hidden />
                        Minha conta do Mercado Pago usa outro e-mail
                      </Button>
                    )}
                  </div>
                )}

                {planos.textos.beneficios.length > 0 && (
                  <ul className="grid gap-2 text-sm text-fg2 sm:grid-cols-2">
                    {planos.textos.beneficios.map((beneficio) => (
                      <li key={beneficio} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success-text" />
                        {beneficio}
                      </li>
                    ))}
                  </ul>
                )}
              </>
            )}

            {status?.equipe && <PassoSeguinteDaEquipe equipe={status.equipe} podeUsar={status.situacao.podeUsar} comFrase={assinaturaAtiva || !planos} />}

            <CartaoCreditosIa />
            {status?.podeGerenciar && <CobrancasDaConta />}
          </>
        )}
      </div>
    </CascaSolta>
  );
}
