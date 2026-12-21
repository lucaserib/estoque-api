"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ErrorState } from "@/components/ui/error-state";
import { Input } from "@/components/ui/input";
import { SelectNativo } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusPill } from "@/components/ui/status-pill";
import { BarraDeFiltros, CampoDeBusca, CampoDoFiltro, PainelAdmin, ROTULO_SITUACAO, TabelaAdmin } from "@/components/admin/ui";
import { formatBRL, formatDateBR, formatNumberBR } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { LinhaConta } from "@/modules/admin/contas";

const FILTROS = [
  { chave: "situacao", rotulo: "Situação", opcoes: [["", "Todas"], ["TESTE", "Em teste"], ["ATIVA", "Ativa"], ["INADIMPLENTE", "Inadimplente"], ["VENCIDA", "Vencida"], ["CANCELADA", "Cancelada"], ["BLOQUEADA", "Bloqueada"]] },
  { chave: "plano", rotulo: "Plano", opcoes: [["", "Todos"], ["MONTHLY", "Mensal"], ["ANNUAL", "Anual"], ["SEM", "Sem plano"]] },
  { chave: "origem", rotulo: "Origem", opcoes: [["", "Todas"], ["indicacao", "Indicação"], ["INSTAGRAM", "Instagram"], ["YOUTUBE", "YouTube"], ["GOOGLE", "Google"], ["GRUPO_WHATSAPP", "Grupo de WhatsApp"], ["OUTRO", "Outro"]] },
  { chave: "ml", rotulo: "Mercado Livre", opcoes: [["", "Tanto faz"], ["sim", "Conectado"], ["nao", "Sem"]] },
  { chave: "bling", rotulo: "Bling", opcoes: [["", "Tanto faz"], ["sim", "Conectado"], ["nao", "Sem"]] },
  { chave: "saldoIa", rotulo: "Saldo da IA", opcoes: [["", "Tanto faz"], ["com", "Com créditos"], ["sem", "Sem créditos"]] },
  { chave: "testeInterno", rotulo: "Teste interno", opcoes: [["", "Tanto faz"], ["sim", "Só internas"], ["nao", "Sem internas"]] },
] as const;

function Selo({ ativo, rotulo }: { ativo: boolean; rotulo: string }) {
  return (
    <StatusPill tone={ativo ? "success" : "neutral"} className={cn("px-2 py-0.5", !ativo && "line-through")}>
      {rotulo}
    </StatusPill>
  );
}

export default function AdminContasPage() {
  const [contas, setContas] = useState<LinhaConta[] | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [filtros, setFiltros] = useState<Record<string, string>>({ busca: "", de: "", ate: "" });

  const carregar = useCallback(async (atuais: Record<string, string>) => {
    const parametros = new URLSearchParams(Object.entries(atuais).filter(([, v]) => v));
    try {
      const resposta = await fetch(`/api/admin/contas?${parametros.toString()}`);
      if (!resposta.ok) throw new Error();
      setContas((await resposta.json()).contas);
      setFalhou(false);
    } catch {
      setFalhou(true);
    }
  }, []);

  useEffect(() => {
    const espera = setTimeout(() => carregar(filtros), 300);
    return () => clearTimeout(espera);
  }, [filtros, carregar]);

  const mudar = (chave: string, valor: string) => setFiltros((anterior) => ({ ...anterior, [chave]: valor }));

  return (
    <div className="space-y-6">
      <PageHeader title="Contas" subtitle="Cada loja, sua situação, origem e uso. Clique para ver tudo e agir." />

      <PainelAdmin titulo={contas ? `${formatNumberBR(contas.length)} conta(s)` : "Contas"}>
        <BarraDeFiltros>
          <CampoDeBusca valor={filtros.busca} aoMudar={(valor) => mudar("busca", valor)} placeholder="E-mail, nome ou loja" rotulo="Buscar conta" />
          <CampoDoFiltro rotulo="Cadastro de">
            <Input type="date" value={filtros.de} onChange={(e) => mudar("de", e.target.value)} className="sm:w-40" />
          </CampoDoFiltro>
          <CampoDoFiltro rotulo="até">
            <Input type="date" value={filtros.ate} onChange={(e) => mudar("ate", e.target.value)} className="sm:w-40" />
          </CampoDoFiltro>
          {FILTROS.map((filtro) => (
            <CampoDoFiltro key={filtro.chave} rotulo={filtro.rotulo}>
              <SelectNativo value={filtros[filtro.chave] ?? ""} onChange={(e) => mudar(filtro.chave, e.target.value)} className="sm:w-40">
                {filtro.opcoes.map(([valor, rotulo]) => (
                  <option key={valor} value={valor}>
                    {rotulo}
                  </option>
                ))}
              </SelectNativo>
            </CampoDoFiltro>
          ))}
        </BarraDeFiltros>
        {!contas && falhou ? (
          <ErrorState title="Não foi possível carregar as contas." onRetry={() => carregar(filtros)} />
        ) : !contas ? (
          <Skeleton className="h-64 w-full" />
        ) : (
          <TabelaAdmin
            colunas={[
              { titulo: "Conta" },
              { titulo: "Situação" },
              { titulo: "Plano" },
              { titulo: "Integrações" },
              { titulo: "IA", alinhar: "direita" },
              { titulo: "Origem" },
              { titulo: "Cadastro", alinhar: "direita" },
            ]}
            linhas={contas.map((c) => [
              <Link key="conta" href={`/admin/contas/${c.contaId}`} className="block min-w-[200px] hover:underline">
                <span className="block font-medium text-foreground">{c.loja ?? c.nome ?? "Sem nome"}</span>
                <span className="block text-xs text-muted-foreground">
                  {c.email}
                  {c.membros > 0 && ` · +${c.membros} na equipe`}
                  {c.testeInterno && " · teste interno"}
                </span>
              </Link>,
              <StatusPill key="s" tone={ROTULO_SITUACAO[c.situacao]?.tom ?? "neutral"}>
                {ROTULO_SITUACAO[c.situacao]?.texto ?? c.situacao}
              </StatusPill>,
              c.plano ? `${c.plano === "ANNUAL" ? "Anual" : "Mensal"}${c.precoContratadoCentavos ? ` · ${formatBRL(c.precoContratadoCentavos)}` : ""}` : "-",
              <span key="i" className="flex gap-1">
                <Selo ativo={c.ml} rotulo="ML" />
                <Selo ativo={c.bling} rotulo="Bling" />
              </span>,
              c.iaLiberadaManual ? "Ilimitada" : formatNumberBR(c.saldoIa),
              c.indicada ? "Indicação" : c.origem ?? "-",
              formatDateBR(c.criadaEm),
            ])}
            vazio="Nenhuma conta com esses filtros."
          />
        )}
      </PainelAdmin>
    </div>
  );
}
