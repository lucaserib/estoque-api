"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import type { VisaoGeralEquipe, GrupoConversao } from "@/modules/admin/equipeIa/visaoGeral";
import { Numero, SeletorPeriodo, porcento, reais, useAdminJson } from "./comum";

function Conversao({ titulo, grupo }: { titulo: string; grupo: GrupoConversao }) {
  return (
    <div className="rounded-xl border border-border/80 p-4">
      <p className="text-sm font-semibold text-foreground">{titulo}</p>
      <p className="text-xs text-muted-foreground">{grupo.contas.toLocaleString("pt-BR")} conta(s)</p>
      <dl className="mt-3 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">Assinam o Skubo</dt>
          <dd className="text-lg font-semibold tabular-nums">{porcento(grupo.conversao, 1)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Cancelaram</dt>
          <dd className="text-lg font-semibold tabular-nums">{porcento(grupo.cancelamento, 1)}</dd>
        </div>
      </dl>
    </div>
  );
}

export function VisaoGeral() {
  const [periodo, setPeriodo] = useState("mes");
  const { dados, erro, recarregar } = useAdminJson<VisaoGeralEquipe>(`/api/admin/equipe-ia/visao-geral?periodo=${periodo}`);
  const [confirmando, setConfirmando] = useState(false);

  if (erro) return <p className="text-sm text-destructive-text">{erro}</p>;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;

  const { dinheiro } = dados;
  const fracaoDaReceita = (valor: number) => (dinheiro.receitaCentavos > 0 ? valor / dinheiro.receitaCentavos : null);
  const primeiroDoFunil = dados.funil[0]?.contas ?? 0;
  const ligada = dados.plataforma.ligada;

  return (
    <div className="space-y-5">
      {dados.alertas.length > 0 && (
        <div role="alert" className="space-y-2 rounded-card border border-destructive/30 bg-destructive/5 p-4">
          {dados.alertas.map((alerta) => (
            <p key={alerta.tipo} className="flex items-start gap-2 text-sm text-destructive-text">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {alerta.texto} <span className="text-xs opacity-80">Desde {new Date(alerta.desde).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" })}.</span>
              </span>
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <SeletorPeriodo valor={periodo} aoMudar={setPeriodo} />
          <p className="mt-1 text-xs text-muted-foreground">
            {dados.periodo.rotulo}. Teto da plataforma: hoje {dados.disjuntor.diaPercentual}%, no mês {dados.disjuntor.mesPercentual}%.
            {dados.disjuntor.desligado && " A plataforma está no modo só código."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusPill tone={ligada ? "success" : "critical"}>{ligada ? "Ligada" : "Desligada em todas as lojas"}</StatusPill>
          <Button variant={ligada ? "outline" : "default"} onClick={() => setConfirmando(true)}>
            <Power className="mr-2 h-4 w-4" /> {ligada ? "Desligar em todas as lojas" : "Ligar de novo"}
          </Button>
        </div>
      </div>

      <section aria-label="Números do período" className="grid grid-cols-2 gap-5 rounded-card border border-border/80 bg-card p-5 shadow-card md:grid-cols-3 xl:grid-cols-5">
        <Numero rotulo="Receita da equipe" valor={reais(dinheiro.receitaCentavos)} detalhe={`${dinheiro.lojasPagando} loja(s) pagando`} />
        <Numero
          rotulo="Custo de IA"
          valor={reais(dinheiro.custoIaCentavos)}
          detalhe={`${dinheiro.receitaCentavos > 0 ? `${porcento(fracaoDaReceita(dinheiro.custoIaCentavos))} da receita` : "sem receita no período"}${dinheiro.custoTestesAdminCentavos > 0 ? `, mais ${reais(dinheiro.custoTestesAdminCentavos)} em testes do admin` : ""}`}
        />
        <Numero
          rotulo="Sobra depois de IA, taxas e imposto"
          valor={reais(dinheiro.sobraCentavos)}
          detalhe={dinheiro.receitaCentavos > 0 ? `${porcento(fracaoDaReceita(dinheiro.sobraCentavos))} da receita` : "sem receita no período"}
          tom={dinheiro.sobraCentavos < 0 ? "ruim" : "neutro"}
        />
        <Numero rotulo="Lojas perto do teto" valor={String(dados.pertoDoTeto.length)} detalhe="acima de 80% do custo máximo" tom={dados.pertoDoTeto.length > 0 ? "alerta" : "neutro"} />
        <Numero
          rotulo="Falhas ao executar"
          valor={String(dados.falhas.execucoesFalhas)}
          detalhe={`${dados.falhas.reenviadas} reenviada(s), ${dados.falhas.devolvidas} devolvida(s) à loja, ${dados.falhas.trabalhosFalhos} trabalho(s) com erro`}
          tom={dados.falhas.execucoesFalhas > 0 ? "alerta" : "neutro"}
        />
      </section>

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <PainelAdmin titulo="Por plano">
          <TabelaAdmin
            colunas={[{ titulo: "Plano" }, { titulo: "Lojas", alinhar: "direita" }, { titulo: "Receita", alinhar: "direita" }, { titulo: "Custo de IA", alinhar: "direita" }, { titulo: "Sobra", alinhar: "direita" }]}
            linhas={dados.porPlano.map((linha) => [
              linha.nome,
              String(linha.lojas),
              reais(linha.receitaCentavos),
              reais(linha.custoIaCentavos),
              <span key="s" className={linha.sobraCentavos < 0 ? "text-destructive-text" : undefined}>
                {reais(linha.sobraCentavos)}
              </span>,
            ])}
            vazio="Nenhuma receita nem custo da equipe neste período."
          />
          <p className="mt-3 text-xs text-muted-foreground">Receita pelo plano do pagamento; custo pelo plano que a loja tem hoje. Sobra desconta a taxa do Mercado Pago e o imposto dos Planos e gastos.</p>
        </PainelAdmin>

        <PainelAdmin titulo="Funil da equipe (desde o início)">
          <ol className="space-y-3">
            {dados.funil.map((etapa) => {
              const fracao = primeiroDoFunil > 0 ? etapa.contas / primeiroDoFunil : 0;
              return (
                <li key={etapa.etapa}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="text-foreground">{etapa.etapa}</span>
                    <span className="tabular-nums text-muted-foreground">
                      {etapa.contas.toLocaleString("pt-BR")} <span className="text-xs">({porcento(primeiroDoFunil > 0 ? fracao : null)})</span>
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-muted" aria-hidden>
                    <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.max(2, fracao * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        </PainelAdmin>
      </div>

      <div className="grid gap-5 xl:grid-cols-2">
        <PainelAdmin titulo="Conversão e cancelamento do Skubo">
          <div className="grid gap-3 sm:grid-cols-2">
            <Conversao titulo="Usam a equipe" grupo={dados.conversao.usam} />
            <Conversao titulo="Não usam" grupo={dados.conversao.naoUsam} />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Usa a equipe quem ligou algum agente ou aceitou os termos. Assinam = assinatura do Skubo ativa; cancelaram = canceladas entre as que pagaram.</p>
        </PainelAdmin>

        <PainelAdmin titulo="Lojas perto do teto">
          <TabelaAdmin
            colunas={[{ titulo: "Loja" }, { titulo: "Uso", alinhar: "direita" }, { titulo: "Gasto", alinhar: "direita" }, { titulo: "Teto", alinhar: "direita" }]}
            linhas={dados.pertoDoTeto.map((loja) => [
              <Link key="l" href={`/admin/equipe-ia/contas/${loja.contaId}`} className="font-medium hover:underline">
                {loja.loja}
              </Link>,
              <StatusPill key="p" tone={loja.percentual >= 100 ? "critical" : "warning"}>
                {loja.percentual}%
              </StatusPill>,
              reais(loja.gastoCentavos),
              reais(loja.tetoCentavos),
            ])}
            vazio="Nenhuma loja acima de 80% do teto."
          />
        </PainelAdmin>
      </div>

      <DialogoAcaoAdmin
        aberto={confirmando}
        aoFechar={() => setConfirmando(false)}
        titulo={ligada ? "Desligar a Equipe IA em todas as lojas?" : "Ligar a Equipe IA de novo?"}
        descricao={
          ligada
            ? "Nenhum agente trabalha enquanto estiver desligada. As perguntas continuam chegando para as pessoas pelo Mercado Livre."
            : "Os agentes voltam a trabalhar nas lojas liberadas, cada uma no nível que escolheu."
        }
        rotuloConfirmar={ligada ? "Desligar" : "Ligar"}
        perigoso={ligada}
        aoConfirmar={async (motivo) => {
          await chamarAdmin("/api/admin/equipe-ia/plataforma", "PATCH", { ligada: !ligada, motivo });
          await recarregar();
          return ligada ? "Equipe IA desligada em todas as lojas." : "Equipe IA ligada.";
        }}
      />
    </div>
  );
}
