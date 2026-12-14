"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/ui/page-header";
import { SectionCard } from "@/components/ui/section-card";
import { StatCardGrid, type StatCardItem } from "@/components/ui/stat-card";
import { StatusPill } from "@/components/ui/status-pill";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DataTable, DataTableBody, DataTableCell, DataTableHead, DataTableHeader, DataTableRow } from "@/components/ui/data-table";
import { OrigemDoValor } from "@/components/ui/OrigemDoValor";
import { formatBRL } from "@/lib/format";
import { podeEditar, podeVer } from "@/lib/permissoes";
import type { MemoriaCalculo } from "@/modules/financeiro/dominio/memoria";
import { PedirAEquipe } from "@/components/kubo/PedirAEquipe";

type TipoRecomendacao = "PAUSAR_ATE_REPOR" | "PREJUIZO" | "ALVO_ACEITA_PREJUIZO" | "SEM_MARGEM" | "BOM_CANDIDATO" | "OK" | "SEM_DADOS";

interface Linha {
  mlItemId: string;
  titulo: string;
  produtoId: string | null;
  permalink: string | null;
  gasto: number;
  valorDireto: number;
  valorIndireto: number;
  faturamento: number;
  roas: number | null;
  acos: number | null;
  tacos: number | null;
  margemAntesAdsPercentual: number | null;
  roasAlvo: number | null;
  lucroPorVendaDepoisDeAds: number | null;
  coberturaDias: number | null;
  recomendacao: { tipo: TipoRecomendacao; mensagem: string; roasEquilibrio: number | null };
  memoriaRoasEquilibrio: MemoriaCalculo | null;
}

interface Resposta {
  periodo: { rotulo: string };
  resumo: { gasto: number; vendasPorAds: number; roas: number | null; acos: number | null; tacos: number | null; lucroDepoisDeAds: number };
  anuncios: Linha[];
  campanhas: Array<{ idExterno: string; nome: string; status: string; strategy: string | null; roasAlvo: number | null; orcamento: number | null; orcamentoAutomatico: boolean; gasto: number; roas: number | null }>;
  regras: { lucroMinimoPercentual: number; diasAvaliacao: number; coberturaMinimaDias: number; coberturaCandidatoDias: number; margemBoaPercentual: number };
  erroLeitura: string | null;
  ultimaLeituraEm: string | null;
}

const TOM: Record<TipoRecomendacao, "critical" | "warning" | "success" | "info" | "neutral"> = {
  PAUSAR_ATE_REPOR: "warning",
  PREJUIZO: "critical",
  ALVO_ACEITA_PREJUIZO: "warning",
  SEM_MARGEM: "critical",
  BOM_CANDIDATO: "info",
  OK: "success",
  SEM_DADOS: "neutral",
};

function roas(valor: number | null): string {
  return valor == null ? "-" : valor.toFixed(2).replace(".", ",");
}

function pct(valor: number | null): string {
  return valor == null ? "-" : `${(valor * 100).toFixed(1).replace(".", ",")}%`;
}

export default function AnunciosPage() {
  const { data: session } = useSession();
  const papel = session?.user?.role;
  const podeVerCusto = papel ? podeVer(papel, "VER_CUSTO") : false;
  const editavel = papel ? podeEditar(papel, "FINANCEIRO_EDITAR") : false;
  const [periodo, setPeriodo] = useState("mes-atual");
  const [dados, setDados] = useState<Resposta | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [regras, setRegras] = useState<Record<string, string>>({});

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const r = await fetch(`/api/anuncios/desempenho?periodo=${periodo}`, { cache: "no-store" });
      const corpo = await r.json().catch(() => null);
      if (!r.ok) {
        toast.error(corpo?.error ?? "Não foi possível carregar os anúncios.");
        return;
      }
      setDados(corpo);
      setRegras({
        lucroMinimoPercentual: String(corpo.regras.lucroMinimoPercentual * 100),
        diasAvaliacao: String(corpo.regras.diasAvaliacao),
        coberturaMinimaDias: String(corpo.regras.coberturaMinimaDias),
        coberturaCandidatoDias: String(corpo.regras.coberturaCandidatoDias),
        margemBoaPercentual: String(corpo.regras.margemBoaPercentual * 100),
      });
    } finally {
      setCarregando(false);
    }
  }, [periodo]);

  useEffect(() => {
    if (podeVerCusto) carregar();
  }, [podeVerCusto, carregar]);

  const salvarRegras = async () => {
    const corpo = {
      lucroMinimoPercentual: Number(regras.lucroMinimoPercentual?.replace(",", ".")) / 100,
      diasAvaliacao: Number(regras.diasAvaliacao),
      coberturaMinimaDias: Number(regras.coberturaMinimaDias),
      coberturaCandidatoDias: Number(regras.coberturaCandidatoDias),
      margemBoaPercentual: Number(regras.margemBoaPercentual?.replace(",", ".")) / 100,
    };
    const r = await fetch("/api/anuncios/regras", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    if (!r.ok) {
      toast.error("Não foi possível salvar as regras.");
      return;
    }
    toast.success("Regras salvas.");
    carregar();
  };

  if (!podeVerCusto) {
    return (
      <SectionCard>
        <p className="py-6 text-center text-sm text-muted-foreground">A tela de anúncios mostra margem e custo, por isso só aparece para quem pode ver custos.</p>
      </SectionCard>
    );
  }

  const resumo: StatCardItem[] = dados
    ? [
        { label: "Gasto com Mercado Ads", value: formatBRL(dados.resumo.gasto) },
        { label: "Vendas por anúncio", value: formatBRL(dados.resumo.vendasPorAds), note: `ROAS ${roas(dados.resumo.roas)}` },
        { label: "ACOS / TACOS", value: `${pct(dados.resumo.acos)} / ${pct(dados.resumo.tacos)}`, note: "TACOS é o gasto sobre todo o faturamento" },
        {
          label: "Lucro depois de ads",
          value: formatBRL(dados.resumo.lucroDepoisDeAds),
          status: dados.resumo.lucroDepoisDeAds < 0 ? "destructive" : "success",
          note: "Margem de contribuição do período",
        },
      ]
    : [];

  return (
    <div className="mx-auto w-full max-w-[1400px] space-y-6">
      <PageHeader
        eyebrow="Anúncios"
        title="Mercado Ads"
        subtitle="Quanto cada anúncio pago devolve de lucro. O Skubo só lê o Mercado Ads e recomenda; as mudanças você faz lá."
        actions={
          <>
            <PedirAEquipe contexto="Sobre o Mercado Ads" />
            <Select value={periodo} onValueChange={setPeriodo}>
            <SelectTrigger className="h-9 w-[170px]" aria-label="Período">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="mes-atual">Mês atual</SelectItem>
              <SelectItem value="mes-anterior">Mês anterior</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
            </SelectContent>
            </Select>
          </>
        }
      />

      {dados?.erroLeitura && (
        <div className="rounded-xl border border-warning/30 bg-warning/[0.06] px-4 py-3 text-sm text-foreground">
          A última leitura do Mercado Ads falhou: {dados.erroLeitura} Os números abaixo podem estar incompletos até a próxima leitura.
        </div>
      )}

      {carregando && !dados ? (
        <Skeleton className="h-[120px] rounded-md" />
      ) : (
        dados && <StatCardGrid items={resumo} />
      )}

      <SectionCard
        title="Por anúncio"
        description="ROAS de equilíbrio é o mínimo para não ter prejuízo: 1 ÷ margem antes de ads. Clique nele para ver a conta."
      >
        {!dados ? (
          <Skeleton className="h-40 rounded-md" />
        ) : dados.anuncios.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Nenhum anúncio ativo nem gasto com Mercado Ads no período.</p>
        ) : (
          <div className="-mx-4 overflow-x-auto px-4">
            <DataTable>
              <DataTableHeader>
                <DataTableRow>
                  <DataTableHead>Anúncio</DataTableHead>
                  <DataTableHead className="text-right">Gasto</DataTableHead>
                  <DataTableHead className="text-right">Vendas diretas / indiretas</DataTableHead>
                  <DataTableHead className="text-right">ROAS</DataTableHead>
                  <DataTableHead className="text-right">ACOS / TACOS</DataTableHead>
                  <DataTableHead className="text-right">Margem antes de ads</DataTableHead>
                  <DataTableHead className="text-right">ROAS de equilíbrio</DataTableHead>
                  <DataTableHead className="text-right">ROAS alvo</DataTableHead>
                  <DataTableHead className="text-right">Lucro por venda</DataTableHead>
                  <DataTableHead className="text-right">Estoque</DataTableHead>
                  <DataTableHead>Recomendação</DataTableHead>
                </DataTableRow>
              </DataTableHeader>
              <DataTableBody>
                {dados.anuncios.map((a) => (
                  <DataTableRow key={a.mlItemId}>
                    <DataTableCell>
                      <div className="max-w-[240px]">
                        {a.produtoId ? (
                          <Link href={`/produtos/${a.produtoId}`} className="block truncate text-sm text-primary hover:underline">
                            {a.titulo}
                          </Link>
                        ) : (
                          <span className="block truncate text-sm">{a.titulo}</span>
                        )}
                        <span className="text-xs text-muted-foreground">{a.mlItemId}</span>
                      </div>
                    </DataTableCell>
                    <DataTableCell numeric>{formatBRL(a.gasto)}</DataTableCell>
                    <DataTableCell numeric>
                      {formatBRL(a.valorDireto)} / {formatBRL(a.valorIndireto)}
                    </DataTableCell>
                    <DataTableCell numeric>{roas(a.roas)}</DataTableCell>
                    <DataTableCell numeric>
                      {pct(a.acos)} / {pct(a.tacos)}
                    </DataTableCell>
                    <DataTableCell numeric>{pct(a.margemAntesAdsPercentual)}</DataTableCell>
                    <DataTableCell numeric>
                      <OrigemDoValor memoria={a.memoriaRoasEquilibrio}>{roas(a.recomendacao.roasEquilibrio)}</OrigemDoValor>
                    </DataTableCell>
                    <DataTableCell numeric>{roas(a.roasAlvo)}</DataTableCell>
                    <DataTableCell numeric>
                      <span className={(a.lucroPorVendaDepoisDeAds ?? 0) < 0 ? "text-destructive-text" : undefined}>
                        {a.lucroPorVendaDepoisDeAds == null ? "-" : formatBRL(a.lucroPorVendaDepoisDeAds)}
                      </span>
                    </DataTableCell>
                    <DataTableCell numeric>{a.coberturaDias == null ? "-" : `${Math.round(a.coberturaDias)} dias`}</DataTableCell>
                    <DataTableCell>
                      <div className="flex max-w-[320px] flex-col gap-1">
                        <StatusPill tone={TOM[a.recomendacao.tipo]} className="w-fit">
                          {a.recomendacao.mensagem}
                        </StatusPill>
                        {a.permalink && a.gasto > 0 && (
                          <a
                            href="https://ads.mercadolivre.com.br/"
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            Abrir no Mercado Ads <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    </DataTableCell>
                  </DataTableRow>
                ))}
              </DataTableBody>
            </DataTable>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-6 lg:grid-cols-2">
        <SectionCard title="Campanhas">
          {!dados || dados.campanhas.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma campanha lida ainda.</p>
          ) : (
            <ul className="divide-y divide-divider">
              {dados.campanhas.map((c) => (
                <li key={c.idExterno} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                  <div>
                    <p className="font-medium text-foreground">{c.nome}</p>
                    <p className="text-xs text-muted-foreground">
                      {c.status} · {c.strategy ?? "estratégia não informada"} · alvo {roas(c.roasAlvo)}
                      {c.orcamento != null ? ` · orçamento ${formatBRL(c.orcamento)}${c.orcamentoAutomatico ? " (automático)" : ""}` : ""}
                    </p>
                  </div>
                  <p className="tabular-nums text-foreground">
                    {formatBRL(c.gasto)} · ROAS {roas(c.roas)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard title="Regras das recomendações" description="Valem só para esta loja.">
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ["lucroMinimoPercentual", "Lucro mínimo por venda (% do preço)"],
              ["diasAvaliacao", "Dias para avaliar o ROAS"],
              ["coberturaMinimaDias", "Pausar com estoque para menos de (dias)"],
              ["coberturaCandidatoDias", "Candidato com estoque para (dias)"],
              ["margemBoaPercentual", "Margem boa para anunciar (%)"],
            ].map(([chave, rotulo]) => (
              <div key={chave}>
                <Label className="text-xs">{rotulo}</Label>
                <Input
                  inputMode="decimal"
                  disabled={!editavel}
                  value={regras[chave] ?? ""}
                  onChange={(e) => setRegras({ ...regras, [chave]: e.target.value })}
                />
              </div>
            ))}
          </div>
          {editavel && (
            <Button className="mt-4" size="sm" onClick={salvarRegras}>
              Salvar regras
            </Button>
          )}
        </SectionCard>
      </div>
    </div>
  );
}
