"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/ui/page-header";
import { DialogoAcaoAdmin, PainelAdmin, TabelaAdmin, chamarAdmin } from "@/components/admin/ui";
import { Numero, dataHora, reais, useAdminJson } from "@/components/admin/equipeIa/comum";

interface Linha {
  linha: string;
  nome: string;
  receitaCentavos: number;
  estornoCentavos: number;
  taxaCentavos: number;
  impostoCentavos: number;
  custoIaCentavos: number;
  descontoIndicacaoCentavos: number;
  margemCentavos: number;
}

interface Divergencia {
  id: string;
  tipo: string;
  mpPaymentId: string;
  contaId: string | null;
  linha: string | null;
  noMp: { status: string; valorCentavos: number } | null;
  noSkubo: { status: string; valorCentavos: number } | null;
  createdAt: string;
}

interface Alerta {
  id: string;
  tipo: string;
  mpPaymentId: string | null;
  referencia: string | null;
  contaId: string | null;
  createdAt: string;
}

interface DadosReceita {
  competencia: string;
  linhas: Linha[];
  skubo: { mrrCentavos: number; pagantes: number };
  equipe: { mrrCentavos: number; ativas: number; canceladasNoMes: number };
  divergencias: Divergencia[];
  alertas: Alerta[];
  nfseLigada: boolean;
}

const NOME_DA_DIVERGENCIA: Record<string, string> = {
  FALTA_NO_SKUBO: "Aprovado no Mercado Pago, faltava no Skubo",
  FALTA_NO_MP: "No Skubo, o Mercado Pago não conhece",
  SITUACAO_DIFERENTE: "Situação diferente",
  VALOR_DIFERENTE: "Valor diferente",
};

function retrato(valor: { status: string; valorCentavos: number } | null): string {
  return valor ? `${reais(valor.valorCentavos)}, ${valor.status}` : "-";
}

export function ReceitaAdmin() {
  const [competencia, setCompetencia] = useState("");
  const { dados, erro, recarregar } = useAdminJson<DadosReceita>(`/api/admin/receita${competencia ? `?competencia=${competencia}` : ""}`);
  const [acao, setAcao] = useState<{ tipo: "reprocessar" | "conferida" | "alerta"; id: string } | null>(null);

  if (erro) return <p className="text-sm text-destructive-text">{erro}</p>;
  if (!dados) return <Skeleton className="h-96 rounded-card" />;

  const total = dados.linhas.reduce((t, l) => ({ receita: t.receita + l.receitaCentavos, margem: t.margem + l.margemCentavos }), { receita: 0, margem: 0 });

  return (
    <div className="space-y-5">
      <PageHeader title="Receita" subtitle="Cada linha de receita com o que entrou, o que saiu e o que sobrou, mais a conferência diária com o Mercado Pago." />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-xs text-muted-foreground">Mês</span>
          <input type="month" value={competencia || dados.competencia} onChange={(e) => setCompetencia(e.target.value)} className="mt-1 h-10 rounded-lg border border-input bg-background px-3 text-sm" />
        </label>
        {!dados.nfseLigada && <p className="text-xs text-muted-foreground">Nota fiscal de serviço desligada (sem NFSE_PROVEDOR).</p>}
      </div>

      <PainelAdmin titulo="Resumo">
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Numero rotulo="Receita no mês" valor={reais(total.receita)} />
          <Numero rotulo="Sobra no mês" valor={reais(total.margem)} tom={total.margem < 0 ? "ruim" : "neutro"} />
          <Numero rotulo="MRR do Skubo" valor={reais(dados.skubo.mrrCentavos)} detalhe={`${dados.skubo.pagantes} pagantes`} />
          <Numero rotulo="MRR da Equipe IA" valor={reais(dados.equipe.mrrCentavos)} detalhe={`${dados.equipe.ativas} ativas, ${dados.equipe.canceladasNoMes} canceladas no mês`} />
        </div>
      </PainelAdmin>

      <PainelAdmin titulo="Por linha">
        <TabelaAdmin
          colunas={[{ titulo: "Linha" }, { titulo: "Receita", alinhar: "direita" }, { titulo: "Estornos", alinhar: "direita" }, { titulo: "Taxa MP", alinhar: "direita" }, { titulo: "Imposto", alinhar: "direita" }, { titulo: "Custo de IA", alinhar: "direita" }, { titulo: "Sobra", alinhar: "direita" }, { titulo: "Indicação", alinhar: "direita" }]}
          linhas={dados.linhas.map((l) => [l.nome, reais(l.receitaCentavos), reais(l.estornoCentavos), reais(l.taxaCentavos), reais(l.impostoCentavos), reais(l.custoIaCentavos), <strong key="s">{reais(l.margemCentavos)}</strong>, reais(l.descontoIndicacaoCentavos)])}
        />
        <p className="mt-2 text-xs text-muted-foreground">A indicação já está descontada na receita (é o que a loja pagou). A coluna mostra quanto ela custou, sem descontar de novo.</p>
      </PainelAdmin>

      <PainelAdmin titulo={`Divergências abertas (${dados.divergencias.length})`}>
        <TabelaAdmin
          vazio="Nenhuma divergência aberta."
          colunas={[{ titulo: "Quando" }, { titulo: "O quê" }, { titulo: "Pagamento" }, { titulo: "No Mercado Pago" }, { titulo: "No Skubo" }, { titulo: "" }]}
          linhas={dados.divergencias.map((d) => [
            dataHora(d.createdAt),
            NOME_DA_DIVERGENCIA[d.tipo] ?? d.tipo,
            d.mpPaymentId,
            retrato(d.noMp),
            retrato(d.noSkubo),
            <div key="a" className="flex gap-2">
              <button type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setAcao({ tipo: "reprocessar", id: d.id })}>
                Reprocessar
              </button>
              <button type="button" className="text-sm font-medium text-muted-foreground hover:underline" onClick={() => setAcao({ tipo: "conferida", id: d.id })}>
                Marcar conferida
              </button>
            </div>,
          ])}
        />
      </PainelAdmin>

      <PainelAdmin titulo={`Alertas de cobrança (${dados.alertas.length})`}>
        <TabelaAdmin
          vazio="Nenhum alerta aberto."
          colunas={[{ titulo: "Quando" }, { titulo: "Tipo" }, { titulo: "Pagamento" }, { titulo: "Referência" }, { titulo: "" }]}
          linhas={dados.alertas.map((a) => [
            dataHora(a.createdAt),
            a.tipo,
            a.mpPaymentId ?? "-",
            <span key="r" className="break-all text-xs">{a.referencia ?? "-"}</span>,
            <button key="b" type="button" className="text-sm font-medium text-primary hover:underline" onClick={() => setAcao({ tipo: "alerta", id: a.id })}>
              Resolver
            </button>,
          ])}
        />
      </PainelAdmin>

      <DialogoAcaoAdmin
        aberto={acao !== null}
        aoFechar={() => setAcao(null)}
        titulo={acao?.tipo === "reprocessar" ? "Reprocessar o pagamento" : acao?.tipo === "conferida" ? "Marcar a divergência como conferida" : "Resolver o alerta"}
        descricao={acao?.tipo === "reprocessar" ? "Busca o pagamento no Mercado Pago e passa de novo pela cobrança. Nada é cobrado da loja." : "Fica registrado na auditoria com o motivo."}
        aoConfirmar={async (motivo) => {
          if (!acao) return;
          if (acao.tipo === "alerta") await chamarAdmin(`/api/admin/receita/alertas/${acao.id}`, "POST", { motivo });
          else await chamarAdmin(`/api/admin/receita/divergencias/${acao.id}`, "POST", { acao: acao.tipo, motivo });
          await recarregar();
          return "Feito.";
        }}
      />
    </div>
  );
}
